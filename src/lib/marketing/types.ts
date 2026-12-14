export type MarketingChannel = "whatsapp" | "instagram" | "email" | "sms" | "voice";
export type MarketingLanguage = "en" | "ta" | "hi" | "tanglish";
export type LifecycleStage = "lead" | "new_customer" | "repeat" | "vip" | "at_risk" | "inactive";

export interface MarketingContact {
  id: string;
  shopify_customer_id: string | null;
  full_name: string;
  email: string | null;
  phone_e164: string | null;
  instagram_handle: string | null;
  branch: string;
  preferred_language: MarketingLanguage;
  preferred_channel: MarketingChannel;
  tags: string[];
  custom_fields: Record<string, string>;
  lifecycle_stage: LifecycleStage;
  lead_score: number;
  total_orders: number;
  total_spent: number;
  last_order_at: string | null;
  whatsapp_opt_in: boolean;
  email_opt_in: boolean;
  sms_opt_in: boolean;
  voice_opt_in: boolean;
  suppressed: boolean;
  consent_history: Array<{
    channel: MarketingChannel;
    opted_in: boolean;
    source: string;
    at: string;
  }>;
  created_at: string;
  updated_at: string;
}

export interface MarketingSegment {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  filter_rules: {
    min_orders?: number;
    max_orders?: number;
    min_spent?: number;
    lifecycle?: LifecycleStage[];
    tags?: string[];
    require_opt_in?: MarketingChannel;
    inactive_days?: number;
    branch?: string;
  };
  is_system: boolean;
  member_count?: number;
}

export interface MarketingConversation {
  id: string;
  contact_id: string;
  contact?: MarketingContact | null;
  channel: MarketingChannel;
  external_thread_id: string | null;
  branch: string;
  status: "open" | "pending" | "resolved" | "archived";
  mode: "ai" | "human";
  assigned_to: string | null;
  assigned_to_name?: string | null;
  priority: "low" | "normal" | "high" | "urgent";
  labels: string[];
  intent: string | null;
  sla_due_at: string | null;
  messaging_window_expires_at: string | null;
  last_customer_message_at: string | null;
  last_message_preview: string | null;
  unread_count: number;
  active_viewer_id: string | null;
  active_viewer_name?: string | null;
  active_viewer_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MarketingMessage {
  id: string;
  conversation_id: string;
  contact_id: string | null;
  channel: MarketingChannel;
  direction: "inbound" | "outbound" | "internal_note";
  sender_type: "customer" | "agent" | "ai" | "system";
  sender_id: string | null;
  sender_name: string;
  message_type:
    | "text"
    | "image"
    | "video"
    | "audio"
    | "document"
    | "template"
    | "interactive"
    | "call_log";
  body: string;
  media_url: string | null;
  template_name: string | null;
  external_message_id: string | null;
  delivery_status: "queued" | "sent" | "delivered" | "read" | "failed";
  error_message: string | null;
  cost_inr: number;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface MarketingTemplate {
  id: string;
  channel: "whatsapp" | "email" | "sms";
  name: string;
  category: string;
  language: string;
  status: "draft" | "pending" | "approved" | "rejected";
  dlt_template_id: string | null;
  subject: string | null;
  header_text: string | null;
  body: string;
  footer_text: string | null;
  buttons: Array<{ type: "url" | "quick_reply" | "phone"; label: string; value?: string }>;
  variables: string[];
  rejection_reason: string | null;
  provider_template_id: string | null;
  sent_count: number;
  conversion_count: number;
  created_at: string;
  updated_at: string;
}

export interface MarketingCampaign {
  id: string;
  name: string;
  channel: MarketingChannel | "multi";
  branch: string;
  status:
    | "draft"
    | "pending_approval"
    | "approved"
    | "scheduled"
    | "sending"
    | "paused"
    | "completed"
    | "cancelled"
    | "failed";
  segment_id: string | null;
  segment_name?: string;
  template_name: string | null;
  subject: string | null;
  body: string;
  media_url: string | null;
  cta_url: string | null;
  scheduled_at: string | null;
  quiet_hours_start: string;
  quiet_hours_end: string;
  frequency_cap_hours: number;
  budget_limit_inr: number;
  estimated_cost_inr: number;
  actual_cost_inr: number;
  recipients_targeted: number;
  sent_count: number;
  delivered_count: number;
  read_count: number;
  failed_count: number;
  attributed_revenue_inr: number;
  conversion_count: number;
  approved_by: string | null;
  approved_at: string | null;
  created_by: string | null;
  is_sandbox: boolean;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface CampaignSimulationResult {
  eligible_count: number;
  total_segment_count: number;
  excluded_no_consent: number;
  excluded_suppressed: number;
  excluded_fatigue_shield: number;
  excluded_missing_contact: number;
  estimated_cost_inr: number;
  currency: string;
  warnings: string[];
  can_launch: boolean;
}

export type InstagramTriggerType =
  | "comment_keyword"
  | "any_comment"
  | "story_reply"
  | "story_mention"
  | "dm_first_message"
  | "dm_keyword";

export interface InstagramAutoRule {
  id: string;
  name: string;
  account_handle: string;
  trigger_type: InstagramTriggerType;
  media_id: string | null;
  media_thumbnail_url: string | null;
  media_caption: string | null;
  keywords: string[];
  match_mode: "contains" | "exact" | "any";
  public_reply_text: string | null;
  dm_reply_text: string;
  product_id: string | null;
  ai_enabled: boolean;
  languages: MarketingLanguage[];
  working_hours_enabled: boolean;
  working_start_ist: string;
  working_end_ist: string;
  priority: number;
  is_active: boolean;
  trigger_count: number;
  created_at: string;
  updated_at: string;
}

export interface InstagramDebugLog {
  id: string;
  rule_id: string | null;
  rule_name?: string;
  external_event_id: string | null;
  sender_handle: string;
  trigger_type: string;
  matched_keyword: string | null;
  incoming_text: string;
  executed_action: string;
  api_response: Record<string, unknown>;
  execution_ms: number;
  status: "success" | "skipped" | "failed";
  error_reason: string | null;
  retry_count: number;
  created_at: string;
}

export type FlowNodeCategory = "trigger" | "action" | "logic";

export interface MarketingFlowNode {
  id: string;
  category: FlowNodeCategory;
  type: string;
  label: string;
  x: number;
  y: number;
  config: Record<string, string | number | boolean | null>;
}

export interface MarketingFlowEdge {
  id: string;
  source: string;
  target: string;
  conditionLabel?: string;
}

export interface MarketingFlow {
  id: string;
  name: string;
  description: string | null;
  kind: "automation" | "journey";
  status: "draft" | "published" | "paused";
  version: number;
  trigger_type: string;
  nodes: MarketingFlowNode[];
  edges: MarketingFlowEdge[];
  quiet_hours_enabled: boolean;
  frequency_cap_hours: number;
  goal_type: string | null;
  execution_count: number;
  conversion_count: number;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MarketingFlowRun {
  id: string;
  flow_id: string;
  flow_name?: string;
  flow_version: number;
  contact_id: string | null;
  contact_name?: string;
  is_dry_run: boolean;
  status: "running" | "waiting" | "completed" | "exited" | "failed";
  trigger_payload: Record<string, unknown>;
  step_trace: Array<{
    node_id: string;
    label: string;
    status: "ok" | "skipped" | "blocked" | "failed";
    note: string;
    at: string;
  }>;
  started_at: string;
  finished_at: string | null;
}

export type SocialPlatform = "instagram" | "facebook" | "youtube" | "linkedin";
export type SocialFormat = "image" | "video" | "reel" | "carousel" | "story" | "text";
export type SocialProductionStage =
  | "idea"
  | "script"
  | "shoot"
  | "editing"
  | "design"
  | "review"
  | "approved"
  | "scheduled"
  | "published"
  | "failed";

export interface MarketingSocialPost {
  id: string;
  title: string;
  platform: SocialPlatform;
  format: SocialFormat;
  branch: string;
  campaign_name: string | null;
  stage: SocialProductionStage;
  caption: string;
  hashtags: string[];
  language: MarketingLanguage;
  media_url: string | null;
  thumbnail_url: string | null;
  tracking_url: string | null;
  scheduled_for: string | null;
  published_url: string | null;
  external_post_id: string | null;
  error_message: string | null;
  assigned_to: string | null;
  assigned_to_name?: string | null;
  linked_task_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface VoiceAgent {
  id: string;
  name: string;
  phone_number: string | null;
  telephony_provider: string;
  stt_provider: string;
  tts_provider: string;
  llm_provider: string;
  language: MarketingLanguage;
  personality: string;
  system_prompt: string;
  pronunciation_dict: Record<string, string>;
  knowledge_base: string;
  disclosure_text: string;
  barge_in_enabled: boolean;
  record_consent_required: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface VoiceCallRecord {
  id: string;
  agent_id: string | null;
  agent_name?: string;
  contact_id: string | null;
  contact_name?: string;
  direction: "inbound" | "outbound";
  status: "queued" | "ringing" | "in_progress" | "completed" | "failed" | "suppressed";
  call_purpose: string;
  duration_seconds: number;
  cost_inr: number;
  sentiment: string | null;
  summary: string | null;
  transcript: Array<{ speaker: "ai" | "customer"; text: string; at: string }>;
  latency_ms: number | null;
  outcome: string | null;
  external_call_id: string | null;
  created_at: string;
}

export interface MarketingProviderConfig {
  provider_key: string;
  category: "messaging" | "social" | "email" | "sms" | "voice" | "ai" | "automation" | "commerce";
  display_name: string;
  description: string;
  status: "unconfigured" | "configured" | "connected" | "error";
  config: Record<string, string | boolean | number>;
  has_secrets: boolean;
  required_fields: Array<{
    key: string;
    label: string;
    secret?: boolean;
    optional?: boolean;
    defaultValue?: string;
    placeholder?: string;
    helpText?: string;
  }>;
  docs_note: string;
  last_tested_at: string | null;
  last_error: string | null;
}

export interface MarketingApiLog {
  id: string;
  correlation_id: string;
  category: string;
  provider: string;
  endpoint: string;
  method: string;
  status_code: number | null;
  duration_ms: number;
  request_payload: Record<string, unknown>;
  response_payload: Record<string, unknown>;
  error_message: string | null;
  retry_count: number;
  status: "ok" | "retrying" | "failed";
  created_at: string;
}

export interface MarketingGlobalControls {
  emergency_stop: boolean;
  sandbox_mode: boolean;
  require_campaign_approval: boolean;
  daily_spend_limit_inr: number;
  default_frequency_cap_hours: number;
  quiet_hours_start: string;
  quiet_hours_end: string;
  attribution_window_days: number;
  branches: string[];
}

export interface MarketingOverviewMetrics {
  total_conversations: number;
  pending_customer_replies: number;
  ai_handled_conversations: number;
  human_handled_conversations: number;
  active_campaigns: number;
  messages_sent: number;
  messages_delivered: number;
  messages_read: number;
  messages_failed: number;
  total_leads_generated: number;
  total_contacts: number;
  campaign_attributed_revenue_inr: number;
  abandoned_recovery_revenue_inr: number;
  scheduled_social_posts: number;
  upcoming_campaigns: number;
  voice_calls_total: number;
  voice_calls_completed: number;
  marketing_expenses_inr: number;
  estimated_cost_per_conversion_inr: number;
  channel_breakdown: Array<{
    channel: MarketingChannel;
    sent: number;
    delivered: number;
    revenue_inr: number;
    cost_inr: number;
  }>;
  connected_providers: number;
  total_providers: number;
  controls: MarketingGlobalControls;
  activity_feed: MarketingApiLog[];
}

export interface WhatsAppChatbotConfig {
  id: string;
  bot_name: string;
  personality: string;
  language_mode: "auto_detect" | "en" | "ta" | "hi" | "tanglish";
  greeting: string;
  business_instructions: string;
  knowledge_collections: string[];
  working_hours_enabled: boolean;
  working_hours_start: string;
  working_hours_end: string;
  response_length: "concise" | "balanced" | "detailed";
  handover_conditions: string[];
  allowed_actions: string[];
  restricted_topics: string[];
  fallback_message: string;
  is_active: boolean;
  updated_at: string;
}

export interface WhatsAppPlaygroundResult {
  ok: boolean;
  reply: string;
  detected_language: string;
  handover_triggered: boolean;
  handover_reason?: string;
  knowledge_hits: Array<{ title: string; collection: string; snippet: string }>;
  matched_products: Array<{ title: string; price_inr: number; available: boolean }>;
  verified_order_match: { order_number: string; shipping_status: string } | null;
  engine: string;
  latency_ms: number;
  error_message?: string;
}

export interface CustomerOpportunityItem {
  id: string;
  title: string;
  category:
    | "unanswered_enquiry"
    | "bulk_lead"
    | "abandoned_checkout"
    | "repeat_collection"
    | "product_demand";
  priority: "urgent" | "high" | "medium";
  verified_signal: string;
  ai_recommendation: string;
  is_ai_prediction: boolean;
  count: number;
  estimated_potential_inr: number;
  action_label: string;
  target_href: string;
}

export interface ChannelFeatureCapability {
  id: string;
  channel: MarketingChannel | "social";
  feature: string;
  state:
    | "verified"
    | "awaiting_credentials"
    | "awaiting_approval"
    | "requires_infrastructure"
    | "unsupported";
  note: string;
}
