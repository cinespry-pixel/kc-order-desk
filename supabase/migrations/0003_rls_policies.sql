-- =============================================================================
-- KC ORDER DESK — 0003 Strict Row Level Security Policies
-- =============================================================================

ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shopify_stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pending_reasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.internal_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.escalation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.escalation_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.application_settings ENABLE ROW LEVEL SECURITY;

-- ROLES & PENDING REASONS (authenticated read)
CREATE POLICY roles_read ON public.roles FOR SELECT TO authenticated USING (true);
CREATE POLICY pending_reasons_read ON public.pending_reasons FOR SELECT TO authenticated USING (true);
CREATE POLICY pending_reasons_manage ON public.pending_reasons FOR ALL TO authenticated
  USING (public.is_team_lead()) WITH CHECK (public.is_team_lead());

-- PROFILES
CREATE POLICY profiles_read ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_management());
CREATE POLICY profiles_update_self ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid() AND role_id = (SELECT p.role_id FROM public.profiles p WHERE p.id = auth.uid()));
CREATE POLICY profiles_manage_lead ON public.profiles FOR ALL TO authenticated
  USING (public.is_team_lead()) WITH CHECK (public.is_team_lead());

-- STAFF MEMBERS
CREATE POLICY staff_members_read ON public.staff_members FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_management());
CREATE POLICY staff_members_manage ON public.staff_members FOR ALL TO authenticated
  USING (public.is_team_lead()) WITH CHECK (public.is_team_lead());

-- SHOPIFY STORES
CREATE POLICY shopify_stores_read ON public.shopify_stores FOR SELECT TO authenticated
  USING (public.is_management());
CREATE POLICY shopify_stores_manage ON public.shopify_stores FOR ALL TO authenticated
  USING (public.is_team_lead()) WITH CHECK (public.is_team_lead());

-- ORDERS (Staff can ONLY view assigned orders; MD & Team Lead view all; only Team Lead or assigned Staff via RPC can mutate)
CREATE POLICY orders_select_management ON public.orders FOR SELECT TO authenticated
  USING (public.is_management() OR assigned_staff_id = auth.uid());
CREATE POLICY orders_manage_lead ON public.orders FOR ALL TO authenticated
  USING (public.is_team_lead()) WITH CHECK (public.is_team_lead());
CREATE POLICY orders_update_staff ON public.orders FOR UPDATE TO authenticated
  USING (assigned_staff_id = auth.uid() AND public.current_user_role() = 'staff')
  WITH CHECK (assigned_staff_id = auth.uid() AND public.current_user_role() = 'staff');

-- ORDER ITEMS
CREATE POLICY order_items_select ON public.order_items FOR SELECT TO authenticated
  USING (
    public.is_management() OR EXISTS (
      SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.assigned_staff_id = auth.uid()
    )
  );
CREATE POLICY order_items_manage ON public.order_items FOR ALL TO authenticated
  USING (public.is_team_lead()) WITH CHECK (public.is_team_lead());

-- ORDER ASSIGNMENTS
CREATE POLICY order_assignments_select ON public.order_assignments FOR SELECT TO authenticated
  USING (public.is_management() OR staff_id = auth.uid());
CREATE POLICY order_assignments_manage ON public.order_assignments FOR ALL TO authenticated
  USING (public.is_team_lead()) WITH CHECK (public.is_team_lead());

-- ORDER STATUS HISTORY
CREATE POLICY order_status_history_select ON public.order_status_history FOR SELECT TO authenticated
  USING (
    public.is_management() OR EXISTS (
      SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.assigned_staff_id = auth.uid()
    )
  );
CREATE POLICY order_status_history_insert ON public.order_status_history FOR INSERT TO authenticated
  WITH CHECK (
    public.is_team_lead() OR (
      public.current_user_role() = 'staff' AND EXISTS (
        SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.assigned_staff_id = auth.uid()
      )
    )
  );

-- INTERNAL NOTES
CREATE POLICY internal_notes_select ON public.internal_notes FOR SELECT TO authenticated
  USING (
    public.is_management() OR EXISTS (
      SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.assigned_staff_id = auth.uid()
    )
  );
CREATE POLICY internal_notes_insert ON public.internal_notes FOR INSERT TO authenticated
  WITH CHECK (
    author_id = auth.uid() AND (
      public.is_team_lead() OR EXISTS (
        SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.assigned_staff_id = auth.uid()
      )
    )
  );

-- DAILY TARGETS
CREATE POLICY daily_targets_select ON public.daily_targets FOR SELECT TO authenticated
  USING (public.is_management() OR staff_id = auth.uid());
CREATE POLICY daily_targets_manage ON public.daily_targets FOR ALL TO authenticated
  USING (public.is_team_lead()) WITH CHECK (public.is_team_lead());

-- NOTIFICATIONS, SCHEDULES, ESCALATIONS, LOGS, SETTINGS
CREATE POLICY notification_recipients_select ON public.notification_recipients FOR SELECT TO authenticated
  USING (public.is_management() OR profile_id = auth.uid());
CREATE POLICY notification_recipients_manage ON public.notification_recipients FOR ALL TO authenticated
  USING (public.is_team_lead()) WITH CHECK (public.is_team_lead());

CREATE POLICY notification_templates_select ON public.notification_templates FOR SELECT TO authenticated
  USING (public.is_management());
CREATE POLICY notification_templates_manage ON public.notification_templates FOR ALL TO authenticated
  USING (public.is_team_lead()) WITH CHECK (public.is_team_lead());

CREATE POLICY notification_schedules_select ON public.notification_schedules FOR SELECT TO authenticated
  USING (public.is_management());
CREATE POLICY notification_schedules_manage ON public.notification_schedules FOR ALL TO authenticated
  USING (public.is_team_lead()) WITH CHECK (public.is_team_lead());

CREATE POLICY notification_queue_select ON public.notification_queue FOR SELECT TO authenticated
  USING (
    public.is_management() OR EXISTS (
      SELECT 1 FROM public.notification_recipients r WHERE r.id = recipient_id AND r.profile_id = auth.uid()
    )
  );
CREATE POLICY notification_queue_manage ON public.notification_queue FOR ALL TO authenticated
  USING (public.is_team_lead()) WITH CHECK (public.is_team_lead());

CREATE POLICY notification_logs_select ON public.notification_logs FOR SELECT TO authenticated
  USING (
    public.is_management() OR EXISTS (
      SELECT 1 FROM public.notification_recipients r WHERE r.id = recipient_id AND r.profile_id = auth.uid()
    )
  );

CREATE POLICY escalation_rules_select ON public.escalation_rules FOR SELECT TO authenticated
  USING (public.is_management());
CREATE POLICY escalation_rules_manage ON public.escalation_rules FOR ALL TO authenticated
  USING (public.is_team_lead()) WITH CHECK (public.is_team_lead());

CREATE POLICY escalation_history_select ON public.escalation_history FOR SELECT TO authenticated
  USING (public.is_management() OR staff_id = auth.uid());

CREATE POLICY webhook_events_select ON public.webhook_events FOR SELECT TO authenticated
  USING (public.is_management());
CREATE POLICY sync_logs_select ON public.sync_logs FOR SELECT TO authenticated
  USING (public.is_management());
CREATE POLICY audit_logs_select ON public.audit_logs FOR SELECT TO authenticated
  USING (public.is_management());

CREATE POLICY application_settings_select ON public.application_settings FOR SELECT TO authenticated
  USING (public.is_management());
CREATE POLICY application_settings_manage ON public.application_settings FOR ALL TO authenticated
  USING (public.is_team_lead()) WITH CHECK (public.is_team_lead());
