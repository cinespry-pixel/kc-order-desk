import { z } from "zod";

export const contactUpsertSchema = z.object({
  id: z.string().optional(),
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().nullable().optional().or(z.literal("")),
  phone_e164: z
    .string()
    .trim()
    .regex(/^(\+[1-9]\d{6,14})?$/, "Phone must be E.164 format e.g. +919840010000")
    .nullable()
    .optional(),
  instagram_handle: z.string().trim().max(60).nullable().optional(),
  branch: z.string().trim().min(2).max(80).default("Main Flagship"),
  preferred_language: z.enum(["en", "ta", "hi", "tanglish"]).default("en"),
  preferred_channel: z.enum(["whatsapp", "instagram", "email", "sms", "voice"]).default("whatsapp"),
  tags: z.array(z.string().trim().max(40)).max(25).default([]),
  whatsapp_opt_in: z.boolean().default(false),
  email_opt_in: z.boolean().default(false),
  sms_opt_in: z.boolean().default(false),
  voice_opt_in: z.boolean().default(false),
  suppressed: z.boolean().default(false),
});

export const inboxActionSchema = z.object({
  action: z.enum([
    "send_reply",
    "add_note",
    "create_thread",
    "assign",
    "set_mode",
    "set_status",
    "claim_viewer",
  ]),
  conversation_id: z.string().optional(),
  contact_id: z.string().optional(),
  channel: z.enum(["whatsapp", "instagram", "email", "sms", "voice"]).optional(),
  body: z.string().trim().max(4000).optional(),
  media_url: z.string().trim().max(600).nullable().optional(),
  template_name: z.string().trim().max(120).nullable().optional(),
  assigned_to: z.string().nullable().optional(),
  mode: z.enum(["ai", "human"]).optional(),
  status: z.enum(["open", "pending", "resolved", "archived"]).optional(),
});

export const campaignCreateSchema = z.object({
  name: z.string().trim().min(2).max(160),
  channel: z.enum(["whatsapp", "instagram", "email", "sms", "voice", "multi"]),
  branch: z.string().trim().min(2).max(80).default("All Branches"),
  segment_id: z.string().nullable().optional(),
  template_name: z.string().trim().max(120).nullable().optional(),
  subject: z.string().trim().max(220).nullable().optional(),
  body: z.string().trim().min(1).max(8000),
  media_url: z.string().trim().max(600).nullable().optional(),
  cta_url: z.string().trim().max(600).nullable().optional(),
  scheduled_at: z.string().nullable().optional(),
  quiet_hours_start: z.string().default("21:00"),
  quiet_hours_end: z.string().default("09:00"),
  frequency_cap_hours: z.number().int().min(0).max(720).default(24),
  budget_limit_inr: z.number().min(0).max(5_000_000).default(5000),
  is_sandbox: z.boolean().default(true),
});

export const campaignMutateSchema = z.object({
  id: z.string().min(1),
  action: z.enum(["approve", "launch", "pause", "resume", "cancel", "simulate"]),
});

export const templateCreateSchema = z.object({
  channel: z.enum(["whatsapp", "email", "sms"]),
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(60).default("marketing"),
  language: z.string().trim().min(2).max(20).default("en"),
  dlt_template_id: z.string().trim().max(80).nullable().optional(),
  subject: z.string().trim().max(200).nullable().optional(),
  header_text: z.string().trim().max(120).nullable().optional(),
  body: z.string().trim().min(1).max(12000),
  footer_text: z.string().trim().max(120).nullable().optional(),
  buttons: z
    .array(
      z.object({
        type: z.enum(["url", "quick_reply", "phone"]),
        label: z.string().trim().min(1).max(40),
        value: z.string().trim().max(300).optional(),
      })
    )
    .max(5)
    .default([]),
});

export const instagramRuleSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2).max(120),
  account_handle: z.string().trim().max(60).default(""),
  trigger_type: z.enum([
    "comment_keyword",
    "any_comment",
    "story_reply",
    "story_mention",
    "dm_first_message",
    "dm_keyword",
  ]),
  media_id: z.string().trim().max(100).nullable().optional(),
  media_caption: z.string().trim().max(300).nullable().optional(),
  keywords: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  match_mode: z.enum(["contains", "exact", "any"]).default("contains"),
  public_reply_text: z.string().trim().max(300).nullable().optional(),
  dm_reply_text: z.string().trim().min(1).max(1500),
  product_id: z.string().trim().max(120).nullable().optional(),
  ai_enabled: z.boolean().default(false),
  languages: z.array(z.enum(["en", "ta", "hi", "tanglish"])).default(["en", "ta"]),
  working_hours_enabled: z.boolean().default(false),
  working_start_ist: z.string().default("09:00"),
  working_end_ist: z.string().default("21:00"),
  priority: z.number().int().min(1).max(100).default(10),
  is_active: z.boolean().default(true),
});

export const instagramSimulateEventSchema = z.object({
  sender_handle: z.string().trim().min(1).max(80),
  trigger_type: z.enum([
    "comment_keyword",
    "any_comment",
    "story_reply",
    "story_mention",
    "dm_first_message",
    "dm_keyword",
  ]),
  incoming_text: z.string().trim().min(1).max(1000),
  media_id: z.string().trim().max(100).nullable().optional(),
});

export const flowSaveSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2).max(140),
  description: z.string().trim().max(400).nullable().optional(),
  kind: z.enum(["automation", "journey"]).default("automation"),
  trigger_type: z.string().trim().min(2).max(80),
  nodes: z.array(
    z.object({
      id: z.string().min(1),
      category: z.enum(["trigger", "action", "logic"]),
      type: z.string().min(1),
      label: z.string().min(1).max(100),
      x: z.number(),
      y: z.number(),
      config: z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])).default({}),
    })
  ),
  edges: z.array(
    z.object({
      id: z.string().min(1),
      source: z.string().min(1),
      target: z.string().min(1),
      conditionLabel: z.string().optional(),
    })
  ),
  quiet_hours_enabled: z.boolean().default(true),
  frequency_cap_hours: z.number().int().min(0).max(720).default(24),
  goal_type: z.string().trim().max(60).nullable().optional(),
  publish: z.boolean().optional(),
});

export const socialPostSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(2).max(160),
  platform: z.enum(["instagram", "facebook", "youtube", "linkedin"]),
  format: z.enum(["image", "video", "reel", "carousel", "story", "text"]),
  branch: z.string().trim().min(2).max(80).default("All Branches"),
  campaign_name: z.string().trim().max(120).nullable().optional(),
  stage: z
    .enum([
      "idea",
      "script",
      "shoot",
      "editing",
      "design",
      "review",
      "approved",
      "scheduled",
      "published",
      "failed",
    ])
    .default("idea"),
  caption: z.string().trim().max(3000).default(""),
  hashtags: z.array(z.string().trim().max(50)).max(30).default([]),
  language: z.enum(["en", "ta", "hi", "tanglish"]).default("en"),
  media_url: z.string().trim().max(600).nullable().optional(),
  thumbnail_url: z.string().trim().max(600).nullable().optional(),
  tracking_url: z.string().trim().max(600).nullable().optional(),
  scheduled_for: z.string().nullable().optional(),
  assigned_to: z.string().nullable().optional(),
  create_linked_task: z.boolean().optional(),
});

export const voiceAgentSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2).max(120),
  phone_number: z.string().trim().max(30).nullable().optional(),
  telephony_provider: z.string().trim().min(2).max(40).default("exotel"),
  stt_provider: z.string().trim().min(2).max(40).default("sarvam"),
  tts_provider: z.string().trim().min(2).max(40).default("sarvam"),
  llm_provider: z.string().trim().min(2).max(40).default("gemini"),
  language: z.enum(["ta", "en", "hi", "tanglish"]).default("ta"),
  personality: z.string().trim().max(200).default("Warm South Indian Retail Concierge"),
  system_prompt: z.string().trim().min(5).max(4000),
  knowledge_base: z.string().trim().max(6000).default(""),
  disclosure_text: z.string().trim().min(5).max(400),
  barge_in_enabled: z.boolean().default(true),
  record_consent_required: z.boolean().default(true),
  is_active: z.boolean().default(false),
});

export const providerConfigSaveSchema = z.object({
  provider_key: z.string().min(1),
  action: z.enum(["save", "test", "disconnect"]).default("save"),
  config: z.record(z.union([z.string(), z.boolean(), z.number()])).default({}),
  secrets: z.record(z.string()).default({}),
});

export const globalControlsSchema = z.object({
  emergency_stop: z.boolean().optional(),
  sandbox_mode: z.boolean().optional(),
  require_campaign_approval: z.boolean().optional(),
  daily_spend_limit_inr: z.number().min(0).max(5_000_000).optional(),
  default_frequency_cap_hours: z.number().int().min(0).max(720).optional(),
  quiet_hours_start: z.string().optional(),
  quiet_hours_end: z.string().optional(),
  attribution_window_days: z.number().int().min(1).max(90).optional(),
  branches: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
});
