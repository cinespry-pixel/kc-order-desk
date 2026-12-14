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

export type AiProviderKey = "google_gemini" | "groq_ai" | "openai_ai";

export type AiProviderStatus =
  | "not_configured"
  | "key_saved"
  | "verifying"
  | "connected_tested"
  | "invalid_api_key"
  | "model_unavailable"
  | "quota_exceeded"
  | "permission_denied"
  | "connection_failed";

export type ModelVerificationStatus = "discovered" | "verified" | "unavailable";

export interface DiscoveredAiModel {
  id: string;
  display_name: string;
  provider: AiProviderKey;
  description?: string;
  input_token_limit?: number;
  output_token_limit?: number;
  verification_status?: ModelVerificationStatus;
  verified_at?: string | null;
  last_error?: string | null;
  last_latency_ms?: number | null;
  capabilities: {
    text_generation: boolean;
    function_calling: boolean;
    streaming: boolean;
    multimodal: boolean;
    structured_output: boolean;
    embeddings: boolean;
  };
  is_chat_eligible: boolean;
  recommended_role?: "default" | "fast" | "analysis" | "multimodal" | "embedding";
}

export interface VerifiedModelRecord {
  model_id: string;
  verified_at: string;
  latency_ms: number;
  capabilities: {
    text_generation: boolean;
    streaming: boolean;
    function_calling: boolean;
    multimodal: boolean;
    embeddings: boolean;
  };
}

export interface AiProviderConfigView {
  provider_key: AiProviderKey;
  display_name: string;
  is_primary: boolean;
  is_backup_enabled: boolean;
  status: AiProviderStatus;
  masked_key: string | null;
  has_key: boolean;
  default_model: string;
  fast_model: string;
  analysis_model: string;
  multimodal_model: string;
  embedding_model: string;
  discovered_models: DiscoveredAiModel[];
  unavailable_models: string[];
  verified_models: Record<string, VerifiedModelRecord>;
  capabilities_summary: {
    text_generation?: boolean;
    streaming?: boolean;
    function_calling?: boolean;
    multimodal?: boolean;
    embeddings?: boolean;
  };
  config_version: number;
  last_verified_at: string | null;
  last_latency_ms: number | null;
  last_error_code: string | null;
  last_error: string | null;
  updated_at: string;
}

export interface AiDiagnosticLogRecord {
  id: string;
  correlation_id: string;
  user_id: string | null;
  provider: string;
  model: string;
  intent: string;
  request_status: string;
  tool_calls_count: number;
  knowledge_hits_count: number;
  latency_ms: number;
  tokens_in: number;
  tokens_out: number;
  error_code: string | null;
  sanitized_error: string | null;
  fallback_used: boolean;
  created_at: string;
}

export type KnowledgeIndexingStatus =
  | "uploaded"
  | "processing"
  | "indexed"
  | "failed"
  | "disabled";

export interface KnowledgeDocumentRecord {
  id: string;
  title: string;
  collection: KnowledgeCollection;
  source_type: "manual" | "file" | "url" | "workspace" | "builtin";
  source_ref: string | null;
  content: string;
  content_hash?: string | null;
  version: number;
  is_active: boolean;
  indexing_status: KnowledgeIndexingStatus;
  embedding_model?: string | null;
  embedding_status?: "gemini_vector" | "local_hybrid" | "keyword_only";
  indexing_error?: string | null;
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
