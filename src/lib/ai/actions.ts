import crypto from "crypto";
import {
  createContentIdea,
  createTeamTask,
  listTeamProfiles,
  sendChatMessage,
} from "@/lib/data-repository";
import { recordAiActionAudit } from "@/lib/ai/memory-store";
import type { AiActionPreview } from "@/lib/ai/types";
import { createMarketingCampaign } from "@/lib/marketing/store";
import type { SessionContext } from "@/lib/types";

export async function prepareActionPreview(
  session: SessionContext,
  prompt: string
): Promise<AiActionPreview | null> {
  const q = prompt.toLowerCase();

  // Team announcement draft
  if (/\b(announce|announcement)\b/i.test(q)) {
    const cleanBody = prompt.replace(/^.*?(announce|announcement)\s*:?\s*/i, "").trim() || prompt;
    const preview: AiActionPreview = {
      action_id: crypto.randomUUID(),
      action_type: "prepare_announcement",
      title: "Post Announcement to #general Team Chat",
      description: `Message preview: "${cleanBody.slice(0, 140)}"`,
      requires_confirmation: true,
      status: "pending_confirmation",
      payload: { channel_key: "general", body: cleanBody },
      result_url: "/chat",
    };
    await recordAiActionAudit(session, {
      action_type: preview.action_type,
      payload: preview.payload,
      status: "previewed",
    });
    return preview;
  }

  // Task draft (prioritize explicit task creation before campaign heuristics)
  if (/\b(create|assign|make|add)\b.*\b(task|follow-?up|reminder)\b/i.test(q) && !/\bcampaign\b/i.test(q)) {
    if (!["team_lead", "ecommerce_manager", "staff"].includes(session.user.role_id)) {
      return null;
    }
    const team = await listTeamProfiles(session);
    const matchedUser =
      team.profiles.find((p) => q.includes(p.full_name.toLowerCase().split(" ")[0])) ||
      team.profiles.find((p) => p.id === session.user.id) ||
      team.profiles[0];

    const preview: AiActionPreview = {
      action_id: crypto.randomUUID(),
      action_type: "create_task",
      title: `Create Team Task for ${matchedUser?.full_name || "Teammate"}`,
      description: `Creates task "${prompt.slice(0, 80)}" inside Tasks & Updates.`,
      requires_confirmation: true,
      status: "pending_confirmation",
      payload: {
        title: prompt.slice(0, 100),
        description: `Created via KC Live AI Analyst by ${session.user.full_name}`,
        category: "ecommerce_ops",
        priority: "normal",
        assigned_to: matchedUser?.id || session.user.id,
      },
      result_url: "/tasks",
    };
    await recordAiActionAudit(session, {
      action_type: preview.action_type,
      payload: preview.payload,
      status: "previewed",
    });
    return preview;
  }

  // Campaign draft (WhatsApp / Email / SMS)
  if (/\b(create|draft|prepare)\b.*\b(campaign|whatsapp|email|sms|marketing)\b/i.test(q)) {
    if (!["team_lead", "ecommerce_manager", "creative_staff"].includes(session.user.role_id)) {
      return null;
    }
    const channel = q.includes("email") ? "email" : q.includes("sms") ? "sms" : "whatsapp";
    const title = q.includes("pongal")
      ? "Pongal Silk Campaign Draft"
      : q.includes("diwali")
        ? "Diwali Combo Campaign Draft"
        : "KC Marketing Campaign Draft";
    const preview: AiActionPreview = {
      action_id: crypto.randomUUID(),
      action_type: "create_campaign_draft",
      title: `Create Sandbox Campaign Draft (${channel.toUpperCase()})`,
      description: `Creates "${title}" inside Campaign Manager in safe Sandbox mode (Team Lead approval still required to send).`,
      requires_confirmation: true,
      status: "pending_confirmation",
      payload: {
        name: title,
        channel,
        branch: "All Branches",
        body: `Vanakkam {{name}}! Discover new heritage collections from K. Chinnadurai & Co.`,
        is_sandbox: true,
      },
      result_url: "/marketing/campaigns",
    };
    await recordAiActionAudit(session, {
      action_type: preview.action_type,
      payload: preview.payload,
      status: "previewed",
    });
    return preview;
  }

  // Content idea draft
  if (/\b(create|draft|add)\b.*\b(content|reel|video idea)\b/i.test(q)) {
    const title = prompt.slice(0, 75);
    const preview: AiActionPreview = {
      action_id: crypto.randomUUID(),
      action_type: "create_content_idea",
      title: "Add Draft to Content Studio",
      description: `Creates Content Idea "${title}" for creative team collaboration.`,
      requires_confirmation: true,
      status: "pending_confirmation",
      payload: {
        title,
        format: "reel",
        platform: "Instagram",
        brief: prompt,
      },
      result_url: "/content",
    };
    await recordAiActionAudit(session, {
      action_type: preview.action_type,
      payload: preview.payload,
      status: "previewed",
    });
    return preview;
  }

  return null;
}

export async function confirmAndExecuteAiAction(
  session: SessionContext,
  input: {
    action_type: AiActionPreview["action_type"];
    payload: Record<string, unknown>;
    decision: "confirm" | "reject";
  }
) {
  if (input.decision === "reject") {
    await recordAiActionAudit(session, {
      action_type: input.action_type,
      payload: input.payload,
      status: "rejected",
    });
    return { ok: true, status: "rejected", message: "Action cancelled by user." };
  }

  if (session.user.role_id === "managing_director") {
    await recordAiActionAudit(session, {
      action_type: input.action_type,
      payload: input.payload,
      status: "failed",
      result: { error: "Managing Director account is read-only for operational mutations." },
    });
    throw new Error("Managing Director account is strictly read-only.");
  }

  try {
    let result: unknown = null;
    if (input.action_type === "create_task") {
      result = await createTeamTask(session, {
        title: String(input.payload.title || "AI Follow-up Task"),
        description: String(input.payload.description || ""),
        category:
          (input.payload.category as
            | "video_editing"
            | "camera_shoot"
            | "ecommerce_ops"
            | "content_design"
            | "general") || "ecommerce_ops",
        priority: (input.payload.priority as "low" | "normal" | "high" | "urgent") || "normal",
        assigned_to: String(input.payload.assigned_to || session.user.id),
      });
    } else if (input.action_type === "create_campaign_draft") {
      result = await createMarketingCampaign(session, {
        name: String(input.payload.name || "AI Campaign Draft"),
        channel: (input.payload.channel as "whatsapp" | "email" | "sms") || "whatsapp",
        branch: String(input.payload.branch || "All Branches"),
        body: String(input.payload.body || "K. Chinnadurai & Co."),
        quiet_hours_start: "21:00",
        quiet_hours_end: "09:00",
        frequency_cap_hours: 24,
        budget_limit_inr: 5000,
        is_sandbox: true,
      });
    } else if (input.action_type === "create_content_idea") {
      result = await createContentIdea(session, {
        title: String(input.payload.title || "AI Content Idea"),
        format: String(input.payload.format || "reel"),
        platform: String(input.payload.platform || "Instagram"),
        brief: String(input.payload.brief || ""),
        reference_links: [],
      });
    } else if (input.action_type === "prepare_announcement") {
      result = await sendChatMessage(session, {
        channel_key: String(input.payload.channel_key || "general"),
        body: String(input.payload.body || "Team Announcement"),
      });
    } else {
      throw new Error("Unsupported executable AI action");
    }

    await recordAiActionAudit(session, {
      action_type: input.action_type,
      payload: input.payload,
      status: "confirmed",
      result: { id: (result as { id?: string })?.id || "ok" },
    });

    return { ok: true, status: "confirmed", result };
  } catch (err) {
    await recordAiActionAudit(session, {
      action_type: input.action_type,
      payload: input.payload,
      status: "failed",
      result: { error: err instanceof Error ? err.message : "Failed" },
    });
    throw err;
  }
}
