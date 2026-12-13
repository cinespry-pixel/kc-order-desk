import type { UserRole } from "@/lib/types";

export type AiPersonalityMode =
  | "auto_adaptive"
  | "friendly_companion"
  | "professional_executive"
  | "business_analyst"
  | "marketing_strategist"
  | "technical_expert"
  | "creative_partner";

export type AiIntentCategory =
  | "general_conversation"
  | "general_knowledge"
  | "workspace_question"
  | "business_analytics"
  | "employee_management"
  | "order_management"
  | "marketing_strategy"
  | "customer_support"
  | "technical_troubleshooting"
  | "creative_writing"
  | "report_generation"
  | "workspace_action"
  | "external_research";

export type KnowledgeCollection =
  | "company_profile"
  | "brand_identity"
  | "product_knowledge"
  | "branch_information"
  | "team_structure"
  | "employee_responsibilities"
  | "order_processing_sops"
  | "shopify_operations"
  | "marketing_guidelines"
  | "customer_support_guidelines"
  | "shipping_policies"
  | "return_refund_policies"
  | "pricing_rules"
  | "technical_documentation"
  | "automation_rules"
  | "faqs"
  | "management_instructions"
  | "custom_knowledge";

export interface KnowledgeDocumentRecord {
  id: string;
  title: string;
  collection: KnowledgeCollection;
  source_type: "manual" | "file" | "url" | "workspace" | "builtin";
  source_ref: string | null;
  content: string;
  version: number;
  is_active: boolean;
  allowed_roles: UserRole[];
  owner_id: string | null;
  chunk_count: number;
  last_indexed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeChunkRecord {
  id: string;
  document_id: string;
  chunk_index: number;
  content: string;
  token_estimate: number;
  embedding_json: number[];
  created_at: string;
}

export interface AiConversationRecord {
  id: string;
  user_id: string;
  title: string;
  summary: string | null;
  is_pinned: boolean;
  is_archived: boolean;
  is_temporary: boolean;
  personality: AiPersonalityMode;
  preferred_model: string | null;
  last_message_at: string;
  created_at: string;
  updated_at: string;
}

export interface AiToolExecutionTrace {
  name: string;
  label: string;
  duration_ms: number;
  source: string;
  timestamp_ist: string;
  ok: boolean;
  summary: string;
  missing_data_warning?: string;
}

export interface AiActionPreview {
  action_id: string;
  action_type:
    | "create_task"
    | "create_campaign_draft"
    | "create_content_idea"
    | "prepare_announcement"
    | "navigate_to_page";
  title: string;
  description: string;
  requires_confirmation: boolean;
  status: "pending_confirmation" | "confirmed" | "rejected" | "failed";
  payload: Record<string, unknown>;
  result_url?: string;
}

export interface AiSourceReference {
  title: string;
  type: "tool" | "knowledge" | "module";
  detail: string;
  href?: string;
}

export interface AiStoredMessage {
  id: string;
  conversation_id: string;
  user_id: string;
  role: "user" | "assistant";
  content: string;
  engine?: string;
  model?: string;
  intent?: AiIntentCategory;
  tool_calls: AiToolExecutionTrace[];
  sources: AiSourceReference[];
  action_preview?: AiActionPreview | null;
  follow_ups: string[];
  tokens_in: number;
  tokens_out: number;
  latency_ms: number;
  created_at: string;
}

export interface AiUserMemoryRecord {
  id: string;
  user_id: string;
  memory_key: string;
  content: string;
  category: "preference" | "context" | "report" | "fact";
  approved: boolean;
  created_at: string;
  updated_at: string;
}

export interface AiUserPreferences {
  memory_enabled: boolean;
  preferred_language: "auto_match" | "english" | "tamil" | "tanglish" | "hindi" | "hinglish";
  preferred_personality: AiPersonalityMode;
  response_length: "concise" | "balanced" | "detailed";
  tts_enabled: boolean;
}

export interface AiProactiveInsight {
  id: string;
  category:
    | "overdue_orders"
    | "unanswered_inbox"
    | "delayed_tasks"
    | "campaign_failure"
    | "integration_health"
    | "workload_balance"
    | "content_deadline";
  severity: "info" | "warning" | "critical";
  title: string;
  detail: string;
  metrics: Record<string, string | number>;
  target_route: string;
  allowed_roles: UserRole[];
  status: "active" | "snoozed" | "dismissed";
  snoozed_until?: string | null;
  created_at: string;
}

export interface AiUsageLogRecord {
  id: string;
  user_id: string | null;
  provider: string;
  model: string;
  intent: string | null;
  tokens_in: number;
  tokens_out: number;
  latency_ms: number;
  tool_duration_ms: number;
  tools_count: number;
  estimated_cost_usd: number;
  status: "ok" | "rate_limited" | "error" | "fallback";
  error_message: string | null;
  created_at: string;
}

export interface AiActionAuditRecord {
  id: string;
  user_id: string;
  action_type: string;
  payload: Record<string, unknown>;
  status: "previewed" | "confirmed" | "rejected" | "failed";
  result?: Record<string, unknown> | null;
  created_at: string;
}
