import type { AiIntentCategory } from "@/lib/ai/types";

export interface RoutedIntentResult {
  intent: AiIntentCategory;
  needsWorkspaceTools: boolean;
  needsKnowledgeBase: boolean;
  isCasualGreeting: boolean;
  suggestedTools: string[];
  modelTier: "fast" | "reasoning";
}

export function routeUserIntent(prompt: string): RoutedIntentResult {
  const raw = prompt.trim();
  const q = raw.toLowerCase();

  // Pure greetings & casual chitchat
  if (
    /^(hi+|hello+|hey+|hlo+|hai+|yo+|hola|gm|good\s*(morning|afternoon|evening|night)|vanakkam|வணக்கம்|namaste|how are you|how r u|what'?s up|sup|thanks|thank you|thx|ok+|okay|cool|great|bye|see you)[!.,\s?]*$/i.test(
      raw
    )
  ) {
    return {
      intent: "general_conversation",
      needsWorkspaceTools: false,
      needsKnowledgeBase: false,
      isCasualGreeting: true,
      suggestedTools: [],
      modelTier: "fast",
    };
  }

  // Workspace write action intent
  if (
    /\b(create|draft|assign|make|schedule|post|announce|open|navigate|go to)\b.*\b(task|campaign|content|reel|whatsapp|email|announcement|page)\b/i.test(
      q
    ) ||
    /^(open|go to|navigate to|take me to|where is)\s+/i.test(q)
  ) {
    return {
      intent: "workspace_action",
      needsWorkspaceTools: true,
      needsKnowledgeBase: false,
      isCasualGreeting: false,
      suggestedTools: ["search_workspace", "get_team_directory", "navigate_to_page"],
      modelTier: "reasoning",
    };
  }

  // Technical troubleshooting / errors / logs
  if (
    /\b(error|fail|failed|failing|bug|webhook|rate.?limit|api log|troubleshoot|broken|disconnected|sync issue|why.*not working)\b/i.test(
      q
    )
  ) {
    return {
      intent: "technical_troubleshooting",
      needsWorkspaceTools: true,
      needsKnowledgeBase: true,
      isCasualGreeting: false,
      suggestedTools: ["get_integration_health", "get_system_errors", "get_automation_logs"],
      modelTier: "reasoning",
    };
  }

  // Report generation / multi-module business analytics
  if (
    /\b(morning briefing|briefing|business pulse|report|executive|summary|analysis|analyze|slow today|bottleneck|trend|retention|revenue|sales|roi|attribution|aov|compare)\b/i.test(
      q
    )
  ) {
    return {
      intent: "business_analytics",
      needsWorkspaceTools: true,
      needsKnowledgeBase: true,
      isCasualGreeting: false,
      suggestedTools: [
        "get_workspace_overview",
        "get_order_summary",
        "get_overdue_orders",
        "get_employee_workload",
        "get_marketing_overview",
      ],
      modelTier: "reasoning",
    };
  }

  // Order management queries (English, Tamil, Tanglish)
  if (
    /\b(order|orders|unfulfilled|overdue|on hold|hold|payment|cod|shopify|fulfill|dispatch|packing|tracking|#kc|product|inventory|stock|saree|brass|customer|buyer)\b/i.test(
      q
    ) ||
    /\b(iniku|epdi|ethana|poguthu|macha|da|orders)\b/i.test(q)
  ) {
    const delayedCheck = /\b(why|delay|delayed|slow|bottleneck)\b/i.test(q);
    return {
      intent: "order_management",
      needsWorkspaceTools: true,
      needsKnowledgeBase: true,
      isCasualGreeting: false,
      suggestedTools: delayedCheck
        ? [
            "get_today_orders",
            "get_order_summary",
            "get_pending_orders",
            "get_overdue_orders",
            "get_employee_attendance",
            "get_employee_workload",
          ]
        : [
            "get_today_orders",
            "get_order_summary",
            "get_pending_orders",
            "get_overdue_orders",
            "get_unfulfilled_orders",
            "get_payment_pending_summary",
          ],
      modelTier: "reasoning",
    };
  }

  // Team / Attendance / Tasks / Content
  if (
    /\b(team|teammates?|staffs?|employees?|members?|workers?|colleagues?|sasi|nithiya|nithya|kumutha|deepak|kanish|siva|sori|sakthi|attendance|clock|shift|shifts|tasks?|workload|content|video|reel|shoot|edit)\b/i.test(
      q
    )
  ) {
    return {
      intent: "employee_management",
      needsWorkspaceTools: true,
      needsKnowledgeBase: true,
      isCasualGreeting: false,
      suggestedTools: [
        "get_team_directory",
        "get_employee_workload",
        "get_employee_attendance",
        "get_pending_tasks",
        "get_content_calendar",
      ],
      modelTier: "reasoning",
    };
  }

  // Marketing strategy / Channels
  if (
    /\b(marketing|whatsapp|instagram|auto dm|campaign|email|sms|dlt|voice|call|inbox|unanswered|segment|vip|lead|pongal|diwali|aadi)\b/i.test(
      q
    )
  ) {
    return {
      intent: "marketing_strategy",
      needsWorkspaceTools: true,
      needsKnowledgeBase: true,
      isCasualGreeting: false,
      suggestedTools: [
        "get_marketing_overview",
        "get_campaign_performance",
        "get_unanswered_conversations",
        "get_customer_segments",
        "get_marketing_expenses",
      ],
      modelTier: "reasoning",
    };
  }

  // Workspace questions / Company SOPs / About project & company
  if (
    /\b(kc|chinnadurai|keerthivasan|workspace|project|company|policy|policies|refund|return|shipping|branch|sop|rule|where|feature|how do i|this page|kanchipuram|brassware|handloom|textile)\b/i.test(
      q
    )
  ) {
    return {
      intent: "workspace_question",
      needsWorkspaceTools: true,
      needsKnowledgeBase: true,
      isCasualGreeting: false,
      suggestedTools: ["get_business_knowledge", "search_workspace", "get_workspace_overview"],
      modelTier: "reasoning",
    };
  }

  // Recent / external research hint
  if (/\b(latest news|current price online|weather|2026 trend|search web)\b/i.test(q)) {
    return {
      intent: "external_research",
      needsWorkspaceTools: false,
      needsKnowledgeBase: false,
      isCasualGreeting: false,
      suggestedTools: [],
      modelTier: "fast",
    };
  }

  // Creative writing
  if (/\b(write|poem|caption|slogan|script|story|joke|blog)\b/i.test(q)) {
    return {
      intent: "creative_writing",
      needsWorkspaceTools: false,
      needsKnowledgeBase: false,
      isCasualGreeting: false,
      suggestedTools: [],
      modelTier: "fast",
    };
  }

  // General knowledge / tech Q&A (e.g., RAM vs VRAM, Python vs JS, advice)
  return {
    intent: "general_knowledge",
    needsWorkspaceTools: false,
    needsKnowledgeBase: false,
    isCasualGreeting: false,
    suggestedTools: [],
    modelTier: "fast",
  };
}
