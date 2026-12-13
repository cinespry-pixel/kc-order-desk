import {
  getDashboardDataForSession,
  listContentStudio,
  listTeamProfiles,
  listTeamTasks,
} from "@/lib/data-repository";
import {
  getMarketingOverviewMetrics,
  getStoredAiProviderSecrets,
  listMarketingProviders,
} from "@/lib/marketing/store";
import { getAiTrainingProfile } from "@/lib/ai/training";
import type { SessionContext } from "@/lib/types";

export interface LiveAiChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface LiveAiChatResult {
  reply: string;
  engine: string;
  isFreeEngine: boolean;
  snapshotSummary: {
    businessDateIst: string;
    totalOrders: number;
    unfulfilledOrders: number;
    overdueOrders: number;
    onHoldOrders: number;
    totalOrderValue: number;
    averageOrderValue: number;
    completionPct: number;
    openTasksCount: number;
    contentIdeasCount: number;
    marketingContacts: number;
    marketingRevenueInr: number;
  };
}

function formatInr(n: number) {
  return `₹${Math.round(n || 0).toLocaleString("en-IN")}`;
}

export async function buildFullProjectSnapshot(session: SessionContext) {
  const [dashboard, team, tasksData, contentData, mktOverview, providers] =
    await Promise.all([
      getDashboardDataForSession(session),
      listTeamProfiles(session),
      listTeamTasks(session).catch(() => ({ tasks: [] })),
      listContentStudio(session).catch(() => ({ ideas: [] })),
      getMarketingOverviewMetrics(session),
      listMarketingProviders(session),
    ]);

  const tasks = tasksData.tasks || [];
  const openTasks = tasks.filter((t) => t.status !== "completed");
  const ideas = contentData.ideas || [];

  const canSeeFinancials =
    session.user.role_id !== "creative_staff" && session.user.role_id !== "staff";

  const connectedProviders = providers
    .filter((p) => p.status === "connected" || p.config?.connection_mode === "manual")
    .map((p) => `${p.display_name} (${p.status})`);

  return {
    viewer: {
      name: session.user.full_name,
      role: session.user.role_id,
    },
    business_date_ist: dashboard.business_date_ist,
    orders_and_reports: {
      total_orders: dashboard.total_orders,
      active_orders: dashboard.active_orders,
      cancelled_orders: dashboard.cancelled_orders,
      todays_new_orders: dashboard.todays_new_orders,
      previous_pending_orders: dashboard.previous_pending_orders,
      unfulfilled_orders: dashboard.unfulfilled_orders,
      partially_fulfilled_orders: dashboard.partially_fulfilled_orders,
      payment_pending_orders: dashboard.payment_pending_orders,
      fulfilled_today: dashboard.fulfilled_today,
      completed_today_internal: dashboard.completed_today_internal,
      overdue_orders: dashboard.overdue_orders,
      on_hold_orders: dashboard.on_hold_orders,
      remaining_daily_workload: dashboard.remaining_daily_workload,
      daily_completion_pct: dashboard.daily_completion_pct,
      ...(canSeeFinancials
        ? {
            total_order_value_inr: dashboard.total_order_value,
            average_order_value_inr: dashboard.average_order_value,
            todays_order_value_inr: dashboard.todays_order_value,
            paid_order_value_inr: dashboard.paid_order_value,
            pending_order_value_inr: dashboard.pending_order_value,
            unfulfilled_order_value_inr: dashboard.unfulfilled_order_value,
          }
        : {}),
      aging_buckets: dashboard.aging_buckets,
      pending_reason_breakdown: dashboard.pending_reason_breakdown,
      staff_performance: dashboard.staff_performance.map((s) => ({
        name: s.full_name,
        completed_today: s.completed_count,
        remaining: s.remaining_count,
        overdue: s.overdue_count,
        on_hold: s.on_hold_count,
      })),
      shopify_connected: dashboard.integration_health.shopify_connected,
      whatsapp_connected:
        dashboard.integration_health.whatsapp_configured &&
        !dashboard.integration_health.whatsapp_dry_run,
    },
    team_and_creative: {
      team_members_count: team.profiles.length,
      tasks_total: tasks.length,
      open_tasks_count: openTasks.length,
      open_tasks_titles: openTasks.slice(0, 8).map((t) => `${t.title} [${t.status}]`),
      content_ideas_count: ideas.length,
    },
    marketing_os: {
      total_contacts:
        session.user.role_id === "creative_staff" ? 0 : mktOverview.total_contacts,
      total_conversations: mktOverview.total_conversations,
      pending_customer_replies: mktOverview.pending_customer_replies,
      active_campaigns: mktOverview.active_campaigns,
      messages_sent: mktOverview.messages_sent,
      attributed_revenue_inr: canSeeFinancials
        ? mktOverview.campaign_attributed_revenue_inr
        : 0,
      marketing_expenses_inr: canSeeFinancials ? mktOverview.marketing_expenses_inr : 0,
      connected_providers: connectedProviders,
    },
    summary: {
      businessDateIst: dashboard.business_date_ist,
      totalOrders: dashboard.total_orders,
      unfulfilledOrders: dashboard.unfulfilled_orders,
      overdueOrders: dashboard.overdue_orders,
      onHoldOrders: dashboard.on_hold_orders,
      totalOrderValue: canSeeFinancials ? dashboard.total_order_value : 0,
      averageOrderValue: canSeeFinancials ? dashboard.average_order_value : 0,
      completionPct: dashboard.daily_completion_pct,
      openTasksCount: openTasks.length,
      contentIdeasCount: ideas.length,
      marketingContacts:
        session.user.role_id === "creative_staff" ? 0 : mktOverview.total_contacts,
      marketingRevenueInr: canSeeFinancials
        ? mktOverview.campaign_attributed_revenue_inr
        : 0,
    },
  };
}

function buildDeterministicProjectReply(
  prompt: string,
  snap: Awaited<ReturnType<typeof buildFullProjectSnapshot>>
): string {
  const raw = prompt.trim();
  const q = raw.toLowerCase();
  const firstName = snap.viewer.name.split(/\s+/)[0] || "there";
  const o = snap.orders_and_reports;
  const revLine =
    "total_order_value_inr" in o
      ? `• Total Order Value: ${formatInr(Number(o.total_order_value_inr || 0))} (Avg Order Value: ${formatInr(Number(o.average_order_value_inr || 0))})`
      : "";

  // 1. Natural ChatGPT-style greetings & casual chat
  if (/^(hi+|hello+|hey+|hlo+|hai+|yo+|hola|gm|good\s*(morning|afternoon|evening|night)|vanakkam|வணக்கம்)[!.,\s?]*$/i.test(raw)) {
    const isTamil = /vanakkam|வணக்கம்/i.test(raw);
    if (isTamil) {
      return `வணக்கம் ${firstName}! நலமா இருக்கீங்களா? KC Workspace-ல இன்னைக்கு உங்களுக்கு என்ன உதவி வேணும் — Shopify orders, reports, team tasks, அல்லது Marketing setup பத்தி எது வேணாலும் கேட்கலாம்!`;
    }
    return `Hi ${firstName}! Nice to chat with you. How can I help you today? Feel free to talk normally or ask me anything about KC Workspace — whether it's live Shopify orders, today's business reports, team workflows, or marketing setup.`;
  }

  if (/^(how are you|how r u|hw r u|how's it going|what'?s up|sup)[?!.\s]*$/i.test(raw)) {
    return `I'm doing great, ${firstName}, thanks for asking! Always ready to help you run K. Chinnadurai & Co. smoothly. What's on your mind right now?`;
  }

  if (/^(thanks|thank you|thx|ty|ok|okay|cool|great|nice|super|awesome|bye|see you|good night)[!.,\s]*$/i.test(raw)) {
    if (/bye|see you|good night/i.test(raw)) {
      return `Take care, ${firstName}! Whenever you need live reports or project help in KC Workspace, I'm right here.`;
    }
    return `You're welcome, ${firstName}! Let me know whenever you want to check orders, reports, or anything else in our project.`;
  }

  if (/who are you|what is your name|about (our |the )?project|tell me about kc|what is kc workspace|what can you do|help me understand/i.test(q)) {
    return [
      `I'm **KC Live AI**, the built-in assistant for **KC Workspace by Siva Keerthivasan** (K. Chinnadurai & Co.'s ecommerce and operations platform).`,
      "",
      `Think of our project as one connected operating system for K. Chinnadurai & Co.:`,
      `• **Order Desk & Shopify Live Sync:** Automatically syncs orders from Shopify & our live customer storefront (\`/shop\`), tracks fulfillment steps (\`Processing → Packing → Ready to Dispatch → Completed\`), and monitors overdue or held orders collectively across **Sasi, Nithiya, and Kumutha**.`,
      `• **Leadership & Creative Team:** **Siva Keerthivasan** oversees business analytics as Managing Director, **Deepak** leads operations, **Kanish** manages ecommerce, **Sori Muthu** handles video editing, and **Sakthi** runs shoots — complete with Tasks, Content Studio, Attendance Clock-In/Out, and Team Chat.`,
      `• **Marketing Tools OS:** Manages WhatsApp Cloud API, Instagram Auto DM, Social Studio, Email/SMS DLT, AI Voice, Customer CRM, and Revenue Reports.`,
      "",
      `Right now we have **${o.total_orders} orders** tracked (${o.unfulfilled_orders} unfulfilled). Would you like me to break down today's full report or help with any specific page?`,
    ].join("\n");
  }

  if (q.includes("which ai") || q.includes("best") || q.includes("free")) {
    return [
      "For running live conversational AI cleanly like ChatGPT in KC Workspace, here are the top free options:",
      "",
      "1. **Google Gemini 2.5 Flash (Recommended #1 — Free Tier):** You can generate a free API key at **aistudio.google.com** without a credit card. It handles natural conversation, English/Tamil/Tanglish, and large workspace reports fast.",
      "2. **Groq Cloud Llama 3.3 70B (Free Backup):** Free key at **console.groq.com** with super-fast responses.",
      "3. **Built-in Engine (Active Right Now):** Works anytime with zero keys for direct greetings, project Q&A, and exact live numbers.",
      "",
      "To turn on full ChatGPT-level Gemini replies anytime, paste your free key right above under **Connect Free or Paid AI API Key** and click **Save & Verify Key**!",
    ].join("\n");
  }

  if (q.includes("overdue") || q.includes("hold") || q.includes("pending") || q.includes("why")) {
    const reasons = o.pending_reason_breakdown
      .filter((r) => r.count > 0)
      .map((r) => `  - ${r.label}: ${r.count}`)
      .join("\n");
    const buckets = o.aging_buckets
      .filter((b) => b.count > 0)
      .map((b) => `  - ${b.bucket}: ${b.count}`)
      .join("\n");
    return [
      `Here is the live bottleneck & aging breakdown for ${snap.business_date_ist} (IST):`,
      `• Unfulfilled Orders: ${o.unfulfilled_orders} | Overdue (>48h): ${o.overdue_orders} | On Hold: ${o.on_hold_orders} | Payment Pending: ${o.payment_pending_orders}`,
      reasons ? `• On-Hold Reasons:\n${reasons}` : "• On-Hold Reasons: None logged right now.",
      buckets ? `• Order Aging:\n${buckets}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (q.includes("staff") || q.includes("team") || q.includes("task") || q.includes("content")) {
    const staffLines = o.staff_performance
      .map(
        (s) =>
          `  - ${s.name}: ${s.completed_today} completed today, ${s.remaining} remaining, ${s.overdue} overdue`
      )
      .join("\n");
    return [
      `Here is how the team (${snap.team_and_creative.team_members_count} members) is progressing:`,
      staffLines ? `• Order Processing Team:\n${staffLines}` : "• No staff metrics logged yet.",
      `• Creative & Ops Tasks: ${snap.team_and_creative.open_tasks_count} open out of ${snap.team_and_creative.tasks_total} total`,
      `• Content Studio Ideas: ${snap.team_and_creative.content_ideas_count}`,
    ].join("\n");
  }

  if (q.includes("marketing") || q.includes("campaign") || q.includes("roi") || q.includes("inbox")) {
    return [
      `Here is the current Marketing OS snapshot:`,
      `• CRM Contacts: ${snap.marketing_os.total_contacts} | Inbox Conversations: ${snap.marketing_os.total_conversations} (${snap.marketing_os.pending_customer_replies} awaiting reply)`,
      `• Active Campaigns: ${snap.marketing_os.active_campaigns} | Messages Sent: ${snap.marketing_os.messages_sent}`,
      `• Connected Providers: ${
        snap.marketing_os.connected_providers.length > 0
          ? snap.marketing_os.connected_providers.join(", ")
          : "None verified yet — you can set up API or Manual mode inside Marketing Settings."
      }`,
    ].join("\n");
  }

  if (
    /report|summary|status|overview|dashboard|order|revenue|sales|metric|analytic|shopify|whatsapp|number|today/i.test(
      q
    )
  ) {
    return [
      `KC Workspace Executive & Full Project Report (${snap.business_date_ist} IST):`,
      `• Orders: ${o.total_orders} total (${o.active_orders} active, ${o.cancelled_orders} cancelled)`,
      revLine,
      `• Fulfillment Today: ${o.fulfilled_today} Shopify fulfilled · ${o.completed_today_internal} internally completed (${o.daily_completion_pct}% completion)`,
      `• Workload & Risks: ${o.unfulfilled_orders} unfulfilled · ${o.overdue_orders} overdue · ${o.on_hold_orders} on hold · ${o.payment_pending_orders} payment pending`,
      `• Team & Content: ${snap.team_and_creative.open_tasks_count} open tasks · ${snap.team_and_creative.content_ideas_count} content ideas`,
      `• Integrations: Shopify ${o.shopify_connected ? "Connected" : "Not Connected"} · WhatsApp ${o.whatsapp_connected ? "Connected" : "Dry Run / Config Pending"} · Marketing Providers Active: ${snap.marketing_os.connected_providers.length}`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  // Natural conversational fallback for any other normal chat message when no Gemini/Groq key is saved yet
  return [
    `I hear you, ${firstName}! Right now I'm running on the offline KC Built-in Engine, so I know everything about K. Chinnadurai & Co. — orders (${o.total_orders} total, ${o.unfulfilled_orders} unfulfilled), reports, team workflows, Shopify/WhatsApp integrations, and Marketing OS.`,
    "",
    `For open ChatGPT-style conversations on any topic at all, paste a free **Google Gemini** or **Groq** API key above on this page (takes ~30 seconds, zero cost)! In the meantime, ask me anything about KC Workspace or say "give me today's report".`,
  ].join("\n");
}

export async function runLiveProjectAiChat(
  session: SessionContext,
  params: {
    prompt: string;
    history?: LiveAiChatMessage[];
    currentPath?: string;
  }
): Promise<LiveAiChatResult> {
  const [snap, keys, training] = await Promise.all([
    buildFullProjectSnapshot(session),
    getStoredAiProviderSecrets(session),
    getAiTrainingProfile(session),
  ]);

  const trainedRules = training.modules
    .filter((m) => m.enabled)
    .map((m) => `- [${m.title}] ${m.content}`)
    .join("\n");

  const langHint =
    training.response_language_mode === "tamil"
      ? "Always respond in natural, polite Tamil script."
      : training.response_language_mode === "tanglish"
        ? "Respond cleanly in Tanglish (Tamil written in English letters + key INR/order stats)."
        : training.response_language_mode === "english"
          ? "Always respond concisely in English."
          : "Reply in the user's language (English, Tamil, or Tanglish matching the prompt).";

  const systemPrompt = [
    training.brand_persona,
    "Speak naturally, warmly, and conversationally like ChatGPT! When the user says 'hi', 'hello', 'vanakkam', 'how are you', or makes casual conversation, respond warmly and naturally in short normal sentences — do NOT dump raw dashboard numbers unless they ask for project data, reports, orders, or metrics.",
    "You deeply understand the entire KC Workspace project (K. Chinnadurai & Co.) and can explain features, workflows, team structure, and troubleshooting normally in plain conversational language.",
    "Whenever quoting actual business metrics, orders, revenue, or statuses, cite ONLY the verified live snapshot JSON below and never invent numbers.",
    `Report focus priority: ${training.report_focus}.`,
    langHint,
    params.currentPath ? `User is currently viewing route: ${params.currentPath}` : "",
    "",
    "KC TRAINED BUSINESS KNOWLEDGE & RULES:",
    trainedRules,
    "",
    "LIVE WORKSPACE TELEMETRY JSON:",
    JSON.stringify({
      business_date_ist: snap.business_date_ist,
      viewer: snap.viewer,
      orders_and_reports: snap.orders_and_reports,
      team_and_creative: snap.team_and_creative,
      marketing_os: snap.marketing_os,
    }),
  ]
    .filter(Boolean)
    .join("\n");

  const recentHistory = (params.history || []).slice(-6);
  const pref = training.preferred_provider;
  const order: Array<"google_gemini" | "groq_ai" | "openai_ai"> =
    pref === "groq_ai"
      ? ["groq_ai", "google_gemini", "openai_ai"]
      : pref === "openai_ai"
        ? ["openai_ai", "google_gemini", "groq_ai"]
        : ["google_gemini", "groq_ai", "openai_ai"];

  if (pref !== "builtin") {
    for (const provider of order) {
      if (provider === "google_gemini" && keys.geminiKey) {
        try {
          const contents = [
            ...recentHistory.map((m) => ({
              role: m.role === "assistant" ? "model" : "user",
              parts: [{ text: m.content }],
            })),
            { role: "user", parts: [{ text: params.prompt }] },
          ];
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(keys.geminiModel)}:generateContent?key=${encodeURIComponent(keys.geminiKey)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents,
                generationConfig: { temperature: 0.45, maxOutputTokens: 900 },
              }),
              signal: AbortSignal.timeout(12000),
            }
          );
          const json = (await res.json().catch(() => ({}))) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (res.ok && text) {
            return {
              reply: text,
              engine: `Google Gemini (${keys.geminiModel} · KC Trained)`,
              isFreeEngine: true,
              snapshotSummary: snap.summary,
            };
          }
        } catch {
          // Fall through cleanly
        }
      }

      if (provider === "groq_ai" && keys.groqKey) {
        try {
          const messages = [
            { role: "system", content: systemPrompt },
            ...recentHistory.map((m) => ({ role: m.role, content: m.content })),
            { role: "user", content: params.prompt },
          ];
          const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${keys.groqKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: keys.groqModel,
              messages,
              temperature: 0.45,
              max_tokens: 900,
            }),
            signal: AbortSignal.timeout(12000),
          });
          const json = (await res.json().catch(() => ({}))) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const text = json.choices?.[0]?.message?.content?.trim();
          if (res.ok && text) {
            return {
              reply: text,
              engine: `Groq Cloud (${keys.groqModel} · KC Trained)`,
              isFreeEngine: true,
              snapshotSummary: snap.summary,
            };
          }
        } catch {
          // Fall through cleanly
        }
      }

      if (provider === "openai_ai" && keys.openaiKey) {
        try {
          const messages = [
            { role: "system", content: systemPrompt },
            ...recentHistory.map((m) => ({ role: m.role, content: m.content })),
            { role: "user", content: params.prompt },
          ];
          const res = await fetch("https://api.openai.com/v1/chat/completions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${keys.openaiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: keys.openaiModel,
              messages,
              temperature: 0.45,
              max_tokens: 900,
            }),
            signal: AbortSignal.timeout(12000),
          });
          const json = (await res.json().catch(() => ({}))) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const text = json.choices?.[0]?.message?.content?.trim();
          if (res.ok && text) {
            return {
              reply: text,
              engine: `OpenAI (${keys.openaiModel} · KC Trained)`,
              isFreeEngine: false,
              snapshotSummary: snap.summary,
            };
          }
        } catch {
          // Fall through cleanly
        }
      }
    }
  }

  // Fallback to Built-in KC Trained Real-Data Engine
  const customRulesMatched = training.modules.filter(
    (m) =>
      m.enabled &&
      !m.is_builtin &&
      (params.prompt.toLowerCase().includes(m.title.toLowerCase()) ||
        m.content
          .toLowerCase()
          .split(/\W+/)
          .filter((w) => w.length > 4)
          .some((w) => params.prompt.toLowerCase().includes(w)))
  );
  let reply = buildDeterministicProjectReply(params.prompt, snap);
  if (customRulesMatched.length > 0) {
    reply += `\n\nApplied Custom KC Training Rules:\n${customRulesMatched
      .map((r) => `• ${r.title}: ${r.content}`)
      .join("\n")}`;
  }

  return {
    reply,
    engine: `KC Trained Built-in Engine (${training.modules.filter((m) => m.enabled).length} modules active)`,
    isFreeEngine: true,
    snapshotSummary: snap.summary,
  };
}
