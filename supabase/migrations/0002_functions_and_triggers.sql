-- =============================================================================
-- KC ORDER DESK — 0002 Functions, Triggers & Transactional Allocation
-- =============================================================================

CREATE OR REPLACE FUNCTION public.ist_business_date(ts timestamptz DEFAULT now())
RETURNS date
LANGUAGE sql
STABLE
AS $$
  SELECT (ts AT TIME ZONE 'Asia/Kolkata')::date;
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Updated_at triggers
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_staff_members_updated_at BEFORE UPDATE ON public.staff_members FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_shopify_stores_updated_at BEFORE UPDATE ON public.shopify_stores FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_daily_targets_updated_at BEFORE UPDATE ON public.daily_targets FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_notification_recipients_updated_at BEFORE UPDATE ON public.notification_recipients FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_notification_templates_updated_at BEFORE UPDATE ON public.notification_templates FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_notification_schedules_updated_at BEFORE UPDATE ON public.notification_schedules FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_notification_queue_updated_at BEFORE UPDATE ON public.notification_queue FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_escalation_rules_updated_at BEFORE UPDATE ON public.escalation_rules FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_application_settings_updated_at BEFORE UPDATE ON public.application_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Role helper functions (SECURITY DEFINER for clean RLS evaluation)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role_id FROM public.profiles WHERE id = auth.uid() AND is_active = true;
$$;

CREATE OR REPLACE FUNCTION public.is_team_lead()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() = 'team_lead', false);
$$;

CREATE OR REPLACE FUNCTION public.is_management()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() IN ('managing_director', 'team_lead'), false);
$$;

-- -----------------------------------------------------------------------------
-- Transactional Auto-Allocation Engine
-- Balances workload across available staff, oldest-order-first, SKIP LOCKED.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.allocate_orders_transactional(
  p_actor_id uuid DEFAULT NULL,
  p_business_date date DEFAULT public.ist_business_date(now()),
  p_max_batch integer DEFAULT 200
)
RETURNS TABLE(assigned_order_id uuid, assigned_staff_id uuid, order_number text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order RECORD;
  v_staff RECORD;
  v_assigned_count integer := 0;
BEGIN
  -- Lock eligible unassigned orders in oldest-first order
  FOR v_order IN
    SELECT o.id, o.shopify_order_number
    FROM public.orders o
    WHERE o.internal_status = 'unassigned'
      AND o.assigned_staff_id IS NULL
      AND o.is_cancelled = false
      AND o.shopify_fulfillment_status IN ('unfulfilled', 'partial')
    ORDER BY o.shopify_created_at ASC
    LIMIT GREATEST(1, LEAST(p_max_batch, 500))
    FOR UPDATE SKIP LOCKED
  LOOP
    -- Pick available staff with lowest workload-to-target ratio
    SELECT
      sm.id AS staff_id,
      COALESCE(dt.target_orders, sm.daily_target) AS eff_target,
      (
        SELECT count(*)
        FROM public.orders ao
        WHERE ao.assigned_staff_id = sm.id
          AND ao.internal_status <> 'completed'
          AND ao.is_cancelled = false
          AND ao.shopify_fulfillment_status <> 'fulfilled'
      ) AS current_open
    INTO v_staff
    FROM public.staff_members sm
    JOIN public.profiles p ON p.id = sm.id
    LEFT JOIN public.daily_targets dt
      ON dt.staff_id = sm.id AND dt.business_date = p_business_date
    WHERE p.is_active = true
      AND p.role_id = 'staff'
      AND sm.is_available = true
      AND sm.auto_allocate_enabled = true
      AND (
        SELECT count(*)
        FROM public.orders ao2
        WHERE ao2.assigned_staff_id = sm.id
          AND ao2.internal_status <> 'completed'
          AND ao2.is_cancelled = false
          AND ao2.shopify_fulfillment_status <> 'fulfilled'
      ) < sm.max_concurrent_orders
    ORDER BY
      (
        (
          SELECT count(*)
          FROM public.orders ao3
          WHERE ao3.assigned_staff_id = sm.id
            AND ao3.internal_status <> 'completed'
            AND ao3.is_cancelled = false
            AND ao3.shopify_fulfillment_status <> 'fulfilled'
        )::numeric / GREATEST(COALESCE(dt.target_orders, sm.daily_target), 1)::numeric
      ) ASC,
      current_open ASC,
      sm.staff_code ASC
    LIMIT 1;

    EXIT WHEN v_staff.staff_id IS NULL;

    -- Deactivate any stale active assignment if somehow present
    UPDATE public.order_assignments
    SET is_active = false, released_at = now()
    WHERE order_id = v_order.id AND is_active = true;

    INSERT INTO public.order_assignments (
      order_id, staff_id, assigned_by, assignment_type, business_date, is_active
    ) VALUES (
      v_order.id, v_staff.staff_id, p_actor_id, 'auto', p_business_date, true
    );

    UPDATE public.orders
    SET
      assigned_staff_id = v_staff.staff_id,
      assigned_at = now(),
      internal_status = 'assigned',
      last_status_updated_at = now(),
      version = version + 1
    WHERE id = v_order.id;

    INSERT INTO public.order_status_history (
      order_id, changed_by, previous_status, new_status, notes
    ) VALUES (
      v_order.id, p_actor_id, 'unassigned', 'assigned', 'Auto-allocated by workload balancer'
    );

    v_assigned_count := v_assigned_count + 1;
    assigned_order_id := v_order.id;
    assigned_staff_id := v_staff.staff_id;
    order_number := v_order.shopify_order_number;
    RETURN NEXT;
  END LOOP;

  IF v_assigned_count > 0 THEN
    INSERT INTO public.audit_logs (actor_id, action, entity_type, metadata)
    VALUES (
      p_actor_id,
      'auto_allocate_orders',
      'orders',
      jsonb_build_object('assigned_count', v_assigned_count, 'business_date', p_business_date)
    );
  END IF;
END;
$$;

-- -----------------------------------------------------------------------------
-- Carry Forward Unfinished Orders (preserves existing staff assignments)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.carry_forward_unfinished_orders(
  p_today date DEFAULT public.ist_business_date(now())
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer := 0;
BEGIN
  WITH updated AS (
    UPDATE public.orders
    SET carried_forward_count = carried_forward_count + 1
    WHERE business_date < p_today
      AND internal_status <> 'completed'
      AND is_cancelled = false
      AND shopify_fulfillment_status <> 'fulfilled'
    RETURNING id
  )
  SELECT count(*) INTO v_count FROM updated;

  INSERT INTO public.audit_logs (action, entity_type, metadata)
  VALUES (
    'carry_forward_unfinished_orders',
    'orders',
    jsonb_build_object('carried_forward_count', v_count, 'business_date', p_today)
  );

  RETURN v_count;
END;
$$;

-- -----------------------------------------------------------------------------
-- Transactional Order Status Update
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_order_status_tx(
  p_order_id uuid,
  p_actor_id uuid,
  p_new_status public.internal_order_status,
  p_hold_reason_code text DEFAULT NULL,
  p_hold_reason_notes text DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
  v_role public.app_role;
  v_updated public.orders;
BEGIN
  SELECT role_id INTO v_role FROM public.profiles WHERE id = p_actor_id AND is_active = true;
  IF v_role IS NULL OR v_role = 'managing_director' THEN
    RAISE EXCEPTION 'Unauthorized: role % cannot mutate order status', COALESCE(v_role::text, 'none');
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order % not found', p_order_id;
  END IF;

  IF p_new_status = 'on_hold' AND (p_hold_reason_code IS NULL OR trim(p_hold_reason_code) = '') THEN
    RAISE EXCEPTION 'Hold reason code is mandatory when placing an order on hold';
  END IF;

  UPDATE public.orders
  SET
    internal_status = p_new_status,
    assigned_staff_id = CASE
      WHEN v_role = 'staff' AND assigned_staff_id IS NULL THEN p_actor_id
      ELSE assigned_staff_id
    END,
    assigned_at = CASE
      WHEN v_role = 'staff' AND assigned_staff_id IS NULL THEN now()
      ELSE assigned_at
    END,
    hold_reason_code = CASE WHEN p_new_status = 'on_hold' THEN p_hold_reason_code ELSE NULL END,
    hold_reason_notes = CASE WHEN p_new_status = 'on_hold' THEN p_hold_reason_notes ELSE NULL END,
    completed_at = CASE WHEN p_new_status = 'completed' THEN COALESCE(completed_at, now()) ELSE NULL END,
    last_status_updated_at = now(),
    version = version + 1
  WHERE id = p_order_id
  RETURNING * INTO v_updated;

  INSERT INTO public.order_status_history (
    order_id, changed_by, previous_status, new_status, hold_reason_code, notes
  ) VALUES (
    p_order_id, p_actor_id, v_order.internal_status, p_new_status,
    CASE WHEN p_new_status = 'on_hold' THEN p_hold_reason_code ELSE NULL END,
    p_notes
  );

  RETURN v_updated;
END;
$$;
