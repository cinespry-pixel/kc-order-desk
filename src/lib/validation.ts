import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email("Valid company email is required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const internalStatusSchema = z.enum([
  "unassigned",
  "assigned",
  "processing",
  "packing",
  "ready_to_dispatch",
  "completed",
  "on_hold",
]);

export const holdReasonSchema = z.enum([
  "stock_unavailable",
  "customer_confirmation_pending",
  "customization_pending",
  "payment_pending",
  "courier_issue",
  "other_reason",
]);

export const orderPrioritySchema = z.enum(["low", "normal", "high", "urgent"]);

export const updateOrderStatusSchema = z
  .object({
    new_status: internalStatusSchema,
    hold_reason_code: holdReasonSchema.nullable().optional(),
    hold_reason_notes: z.string().max(500).nullable().optional(),
    notes: z.string().max(500).nullable().optional(),
    priority: orderPrioritySchema.optional(),
  })
  .refine(
    (data) => {
      if (data.new_status === "on_hold") {
        return Boolean(data.hold_reason_code);
      }
      return true;
    },
    {
      message: "A hold reason is mandatory when placing an order on hold",
      path: ["hold_reason_code"],
    }
  )
  .refine(
    (data) => {
      if (data.new_status === "on_hold" && data.hold_reason_code === "other_reason") {
        return Boolean(data.hold_reason_notes && data.hold_reason_notes.trim().length > 2);
      }
      return true;
    },
    {
      message: "Please specify details when selecting 'Other reason'",
      path: ["hold_reason_notes"],
    }
  );

export const createNoteSchema = z.object({
  body: z.string().trim().min(1, "Note cannot be empty").max(1500),
  is_pinned: z.boolean().optional().default(false),
});

export const bulkOrderActionSchema = z.object({
  order_ids: z.array(z.string().min(1)).min(1, "Select at least one order"),
  action: z.enum(["assign", "status", "priority"]),
  staff_id: z.string().optional(),
  new_status: internalStatusSchema.optional(),
  hold_reason_code: holdReasonSchema.nullable().optional(),
  hold_reason_notes: z.string().max(500).nullable().optional(),
  priority: orderPrioritySchema.optional(),
});

export const fulfillShopifyOrderSchema = z.object({
  dispatch_confirmed: z.literal(true, {
    errorMap: () => ({ message: "Confirmed physical dispatch is required before Shopify fulfillment" }),
  }),
  tracking_number: z.string().trim().min(3, "Tracking number is required"),
  tracking_company: z.string().trim().min(2, "Courier name is required"),
  tracking_url: z.string().url().optional().or(z.literal("")),
  notify_customer: z.boolean().default(true),
});

export const createTeamMemberSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  job_title: z.string().trim().min(2).max(80).optional(),
  email: z.string().email(),
  phone_e164: z
    .string()
    .regex(/^\+[1-9]\d{6,14}$/, "Phone must be in E.164 format, e.g. +919876543210")
    .nullable()
    .optional(),
  role_id: z.enum([
    "managing_director",
    "team_lead",
    "ecommerce_manager",
    "staff",
    "creative_staff",
  ]),
  daily_target: z.number().int().min(1).max(500).optional().default(25),
  password: z.string().min(8).optional(),
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(2, "Task title is required").max(180),
  description: z.string().trim().max(2000).nullable().optional(),
  category: z.enum([
    "video_editing",
    "camera_shoot",
    "ecommerce_ops",
    "content_design",
    "general",
  ]),
  priority: orderPrioritySchema.default("normal"),
  assigned_to: z.string().min(1, "Select a teammate"),
  due_at: z.string().nullable().optional(),
  reference_url: z.string().trim().max(500).nullable().optional(),
});

export const updateTaskSchema = z.object({
  status: z.enum(["todo", "in_progress", "in_review", "changes_needed", "completed"]).optional(),
  action: z.enum(["update_status", "ask_update", "submit_update"]).default("update_status"),
  message: z.string().trim().max(1500).optional(),
  deliverable_url: z.string().trim().max(500).nullable().optional(),
});

export const createContentIdeaSchema = z.object({
  title: z.string().trim().min(2, "Idea title is required").max(180),
  format: z.string().trim().min(2).max(80),
  platform: z.string().trim().min(2).max(60),
  brief: z.string().trim().min(2, "Describe the content idea").max(3000),
  reference_links: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(100),
        url: z.string().trim().url("Enter a valid https:// reference URL"),
      })
    )
    .optional()
    .default([]),
  shoot_owner_id: z.string().nullable().optional(),
  edit_owner_id: z.string().nullable().optional(),
  target_publish_date: z.string().nullable().optional(),
});

export const updateContentIdeaSchema = z.object({
  stage: z
    .enum(["idea", "scripting", "shooting", "editing", "review", "approved", "published"])
    .optional(),
  shoot_owner_id: z.string().nullable().optional(),
  edit_owner_id: z.string().nullable().optional(),
});

export const createContentCommentSchema = z.object({
  body: z.string().trim().min(1, "Comment cannot be empty").max(1500),
  reference_url: z.string().trim().max(500).nullable().optional(),
});

export const createChatMessageSchema = z.object({
  channel_key: z.string().trim().min(1).max(80),
  recipient_id: z.string().nullable().optional(),
  body: z.string().trim().min(1, "Message cannot be empty").max(2000),
  reference_url: z.string().trim().max(500).nullable().optional(),
  reply_to: z
    .object({
      id: z.string().min(1),
      sender_name: z.string().min(1),
      body: z.string().min(1).max(300),
    })
    .nullable()
    .optional(),
  attachment: z
    .object({
      name: z.string().min(1).max(160),
      type: z.string().min(1).max(100),
      data_url: z.string().max(650000),
    })
    .nullable()
    .optional(),
});

export const mutateChatMessageSchema = z.object({
  action: z.enum(["edit", "react", "pin"]),
  body: z.string().trim().min(1).max(2000).optional(),
  emoji: z.string().trim().min(1).max(16).optional(),
});

export const updateTeamMemberSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  phone_e164: z
    .string()
    .regex(/^\+[1-9]\d{6,14}$/, "Phone must be in E.164 format")
    .nullable()
    .optional(),
  is_active: z.boolean().optional(),
  is_available: z.boolean().optional(),
  auto_allocate_enabled: z.boolean().optional(),
  daily_target: z.number().int().min(1).max(500).optional(),
  max_concurrent_orders: z.number().int().min(1).max(500).optional(),
  action: z.enum(["update", "reset_password"]).optional().default("update"),
});

export function normalizeShopDomain(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\//i, "")
    .split("/")[0]
    .toLowerCase();
}

export const shopifyConfigSchema = z.object({
  store_name: z.string().trim().min(2).max(120),
  shop_domain: z
    .string()
    .transform(normalizeShopDomain)
    .pipe(
      z
        .string()
        .regex(/^[a-z0-9-]+\.myshopify\.com$/i, "Use a valid *.myshopify.com domain")
    ),
  api_version: z.string().regex(/^\d{4}-\d{2}$/, "Use YYYY-MM format e.g. 2026-01"),
  auth_mode: z
    .enum(["client_credentials", "oauth", "direct_token"])
    .optional()
    .default("client_credentials"),
  client_id: z.string().trim().optional(),
  client_secret: z.string().trim().optional(),
  admin_token: z.string().trim().optional(),
  webhook_secret: z.string().trim().optional(),
  sync_all_previous: z.boolean().optional().default(false),
  auto_live_sync: z.boolean().optional(),
  sync_interval_seconds: z.number().int().min(15).max(3600).optional(),
});

export const instagramConfigSchema = z.object({
  username: z
    .string()
    .trim()
    .transform((s) => s.replace(/^@/, "").toLowerCase())
    .pipe(z.string().min(1, "Enter Instagram username").max(60)),
  ig_user_id: z.string().trim().max(80).optional(),
  access_token: z.string().trim().max(500).optional(),
  followers_count: z.number().int().min(0).max(1_000_000_000).nullable().optional(),
  auto_refresh: z.boolean().optional().default(true),
  sync_now: z.boolean().optional().default(true),
});

export const whatsappSendSchema = z.object({
  recipient_id: z.string().min(1).optional(),
  custom_phone_e164: z
    .string()
    .regex(/^\+[1-9]\d{6,14}$/, "Phone must be in E.164 format, e.g. +919840010000")
    .optional(),
  custom_message: z.string().trim().min(1).max(2000).optional(),
  report_type: z.enum([
    "morning_management_report",
    "staff_allocation_report",
    "staff_pending_reminder",
    "midday_management_report",
    "daily_closing_report",
    "weekly_management_report",
    "test_message",
    "manual_message",
  ]),
  dry_run: z.boolean().optional(),
});

export const whatsappManualConfigSchema = z.object({
  phone_number_id: z.string().trim().min(3, "Phone Number ID is required"),
  business_account_id: z.string().trim().optional().default(""),
  api_version: z.string().regex(/^v\d+\.\d+$/, "Use Meta version format e.g. v21.0"),
  access_token: z.string().trim().optional(),
  verify_token: z.string().trim().optional(),
  app_secret: z.string().trim().optional(),
  dry_run: z.boolean().optional(),
});

export const recipientUpdateSchema = z.object({
  id: z.string().min(1),
  display_name: z.string().trim().min(2).max(100).optional(),
  phone_e164: z.string().regex(/^\+[1-9]\d{6,14}$/).optional(),
  opted_in: z.boolean().optional(),
  receives_management_reports: z.boolean().optional(),
  receives_staff_reminders: z.boolean().optional(),
  receives_escalations: z.boolean().optional(),
  is_active: z.boolean().optional(),
});

export const profileUpdateSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  phone_e164: z
    .string()
    .regex(/^\+[1-9]\d{6,14}$/, "Use E.164 format e.g. +919876543210")
    .nullable()
    .optional(),
  theme_preference: z.enum(["light", "dark", "system"]).optional(),
});
