-- =============================================================================
-- KC ORDER DESK — Reference Seed Data (Roles, Hold Reasons, Rules, Schedules)
-- =============================================================================

INSERT INTO public.roles (id, display_name, description, permissions) VALUES
('managing_director', 'Managing Director', 'Executive oversight: business performance, staff productivity, analytics, and automated reports (read-only operational access).', '{"read_all": true, "mutate_orders": false, "manage_settings": false, "export_reports": true}'::jsonb),
('team_lead', 'Team Lead', 'Full operational and administrative authority: order assignment, staff management, integrations, schedules, and reports.', '{"read_all": true, "mutate_orders": true, "manage_settings": true, "manage_team": true, "export_reports": true}'::jsonb),
('staff', 'Ecommerce Staff', 'Order fulfillment specialist: view and process assigned orders, log internal status and hold reasons, track personal daily targets.', '{"read_all": false, "mutate_assigned_only": true, "manage_settings": false}'::jsonb)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.pending_reasons (code, label, description, requires_notes, sort_order) VALUES
('stock_unavailable', 'Stock unavailable', 'Item out of stock in warehouse or awaiting restock batch.', false, 1),
('customer_confirmation_pending', 'Customer confirmation pending', 'Awaiting customer confirmation on address, COD, or substitution.', false, 2),
('customization_pending', 'Customization pending', 'Order requires tailoring, engraving, gift wrap, or custom spec.', false, 3),
('payment_pending', 'Payment pending', 'Payment capture or verification still pending in gateway/COD check.', false, 4),
('courier_issue', 'Courier issue', 'AWB generation failed, pincode embargo, or pickup exception.', false, 5),
('other_reason', 'Other reason', 'Specify operational blocker in internal notes.', true, 6)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.notification_templates (template_key, meta_template_name, language_code, category, variable_mapping, body_preview, is_approved) VALUES
('morning_management_report', 'kc_morning_management_v1', 'en', 'UTILITY', '["date_ist", "new_orders", "prev_pending", "total_workload"]'::jsonb, 'KC ORDER DESK — MORNING REPORT ({{1}})\nNew Orders: {{2}}\nPrevious Pending: {{3}}\nTotal Daily Workload: {{4}}', true),
('staff_allocation_report', 'kc_staff_allocation_v1', 'en', 'UTILITY', '["staff_name", "assigned_count", "daily_target", "dashboard_url"]'::jsonb, 'KC ORDER DESK — ALLOCATION ({{1}})\nAssigned Today: {{2}} / Target {{3}}\nOpen Workbench: {{4}}', true),
('staff_pending_reminder', 'kc_staff_reminder_v1', 'en', 'UTILITY', '["staff_name", "remaining_count", "overdue_count", "slot_label"]'::jsonb, 'KC ORDER DESK — {{4}}\nHi {{1}}, Remaining: {{2}} orders ({{3}} overdue). Please update statuses.', true),
('midday_management_report', 'kc_midday_performance_v1', 'en', 'UTILITY', '["fulfilled_count", "remaining_count", "completion_pct", "staff_summary"]'::jsonb, 'KC ORDER DESK — MIDDAY REPORT\nFulfilled: {{1}} | Remaining: {{2}} ({{3}}%)\n{{4}}', true),
('daily_closing_report', 'kc_daily_closing_v1', 'en', 'UTILITY', '["total_assigned", "fulfilled", "remaining", "completion_pct", "staff_breakdown", "pending_reasons"]'::jsonb, 'KC ORDER DESK — DAILY CLOSING REPORT\nTotal assigned: {{1}}\nFulfilled: {{2}}\nRemaining: {{3}}\nCompletion: {{4}}%\n\nStaff Performance:\n{{5}}\n\nPending Reasons:\n{{6}}', true),
('escalation_alert', 'kc_escalation_alert_v1', 'en', 'UTILITY', '["severity", "order_number", "hours_pending", "owner_name"]'::jsonb, 'KC ESCALATION [{{1}}] Order {{2}} pending {{3}}h (Assigned: {{4}}).', true)
ON CONFLICT (template_key) DO NOTHING;

INSERT INTO public.notification_schedules (schedule_key, label, ist_time, cron_expression, report_type, target_audience, is_enabled) VALUES
('morning_mgmt', 'Morning Report (MD & Team Lead)', '09:00:00', '30 3 * * 1-6', 'morning_management_report', 'management', true),
('morning_staff_alloc', 'Individual Allocation Report (Staff)', '09:05:00', '35 3 * * 1-6', 'staff_allocation_report', 'staff', true),
('midmorning_reminder', 'Pending Order Reminder (Staff)', '11:30:00', '0 6 * * 1-6', 'staff_pending_reminder', 'staff', true),
('midday_mgmt', 'Midday Performance Report (MD & Team Lead)', '14:00:00', '30 8 * * 1-6', 'midday_management_report', 'management', true),
('afternoon_reminder', 'Remaining Order Reminder (Staff)', '16:30:00', '0 11 * * 1-6', 'staff_pending_reminder', 'staff', true),
('closing_mgmt', 'Final Daily Closing Report (MD & Team Lead)', '18:30:00', '0 13 * * 1-6', 'daily_closing_report', 'management', true)
ON CONFLICT (schedule_key) DO NOTHING;

INSERT INTO public.escalation_rules (rule_key, label, trigger_type, threshold_hours, cooldown_hours, notify_roles, exclude_on_hold, is_enabled) VALUES
('esc_24h', 'Order Pending 24 Hours', 'pending_24h', 24, 12, ARRAY['staff']::public.app_role[], false, true),
('esc_48h', 'Order Pending 48 Hours', 'pending_48h', 48, 12, ARRAY['team_lead']::public.app_role[], false, true),
('esc_72h', 'Order Pending 72 Hours', 'pending_72h', 72, 24, ARRAY['team_lead', 'managing_director']::public.app_role[], false, true),
('esc_stale_staff', 'Staff Not Updating Assigned Orders', 'stale_staff_update', 6, 6, ARRAY['team_lead']::public.app_role[], true, true),
('esc_target_missed', 'Daily Target Not Achieved at Closing', 'target_missed', 0, 24, ARRAY['team_lead', 'managing_director']::public.app_role[], false, true),
('esc_daily_completed', 'All Daily Orders Completed Achievement', 'daily_completed', 0, 24, ARRAY['team_lead', 'managing_director']::public.app_role[], false, false)
ON CONFLICT (rule_key) DO NOTHING;

INSERT INTO public.application_settings (key, value, description) VALUES
('company_profile', '{"company_name": "K. Chinnadurai & Co.", "desk_name": "KC Order Desk", "timezone": "Asia/Kolkata", "currency": "INR"}'::jsonb, 'Organization and timezone defaults'),
('working_calendar', '{"working_days": [1, 2, 3, 4, 5, 6], "start_ist": "09:00", "end_ist": "18:30", "holidays": ["2026-01-26", "2026-08-15", "2026-10-02"]}'::jsonb, 'Operational working days, shift hours, and holidays in IST'),
('allocation_config', '{"auto_allocate_enabled": true, "strategy": "balanced_oldest_first", "carry_forward_enabled": true, "preserve_incomplete_assignments": true, "max_batch_size": 200}'::jsonb, 'Automatic staff order allocation configuration'),
('whatsapp_config', '{"dry_run": true, "api_version": "v21.0", "max_retries": 4}'::jsonb, 'WhatsApp Cloud API non-secret operational settings')
ON CONFLICT (key) DO NOTHING;
