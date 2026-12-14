-- KC Workspace 3.0 — Enterprise Marketing Channel Studio Persistence
-- Safe additive migration preserving all existing operational, AI, and marketing tables.

CREATE TABLE IF NOT EXISTS marketing_whatsapp_bot_configs (
  id TEXT PRIMARY KEY DEFAULT 'default',
  bot_name TEXT NOT NULL DEFAULT 'KC Silk Concierge',
  personality TEXT NOT NULL DEFAULT 'warm_expert',
  language_mode TEXT NOT NULL DEFAULT 'auto_detect',
  greeting TEXT NOT NULL DEFAULT 'Vanakkam! Welcome to K. Chinnadurai & Co. Ask about Kanchipuram sarees, sizes, family combos, shipping, or track your order.',
  business_instructions TEXT NOT NULL DEFAULT 'Answer truthfully from approved K. Chinnadurai & Co. knowledge and synced Shopify products only. Never invent stock, prices, or delivery dates.',
  knowledge_collections TEXT[] NOT NULL DEFAULT ARRAY['company_profile', 'product_knowledge', 'shipping_policies', 'return_refund_policies'],
  working_hours_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  working_hours_start TEXT NOT NULL DEFAULT '09:00',
  working_hours_end TEXT NOT NULL DEFAULT '21:00',
  response_length TEXT NOT NULL DEFAULT 'balanced',
  handover_conditions TEXT[] NOT NULL DEFAULT ARRAY['angry_sentiment', 'refund_dispute', 'bulk_order_above_25k', 'explicit_human_request'],
  allowed_actions TEXT[] NOT NULL DEFAULT ARRAY['recommend_products', 'check_availability', 'track_order_verified', 'collect_bulk_lead', 'escalate_complaint'],
  restricted_topics TEXT[] NOT NULL DEFAULT ARRAY['internal_staff_names', 'staff_attendance', 'internal_revenue_totals', 'api_credentials'],
  fallback_message TEXT NOT NULL DEFAULT 'Let me connect you to our K. Chinnadurai & Co. specialist team right away so we can help accurately.',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by UUID NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS marketing_opportunity_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'high',
  verified_signal TEXT NOT NULL,
  ai_recommendation TEXT NOT NULL,
  is_ai_prediction BOOLEAN NOT NULL DEFAULT TRUE,
  estimated_potential_inr NUMERIC(12,2) NOT NULL DEFAULT 0,
  target_route TEXT NOT NULL DEFAULT '/marketing/campaigns',
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE marketing_whatsapp_bot_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketing_opportunity_snapshots ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'marketing_whatsapp_bot_configs' AND policyname = 'mkt_wa_bot_auth_read'
  ) THEN
    CREATE POLICY mkt_wa_bot_auth_read ON marketing_whatsapp_bot_configs
      FOR SELECT TO authenticated USING (TRUE);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'marketing_opportunity_snapshots' AND policyname = 'mkt_opps_auth_read'
  ) THEN
    CREATE POLICY mkt_opps_auth_read ON marketing_opportunity_snapshots
      FOR SELECT TO authenticated USING (TRUE);
  END IF;
END $$;
