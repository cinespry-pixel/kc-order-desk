import { describe, expect, it } from "vitest";
import { buildMarketingCapabilityMatrix } from "@/lib/marketing/capabilities";
import {
  PRIMARY_WORKSPACES,
  SECONDARY_NAV_ITEMS,
  resolveWorkspaceFromRoute,
} from "@/lib/navigation-config";
import type { MarketingProviderConfig } from "@/lib/marketing/types";

describe("KC Workspace 3.0 Architecture & Marketing Capability Matrix", () => {
  it("organizes primary navigation into exactly 7 workspaces and resolves backward-compatible routes", () => {
    expect(PRIMARY_WORKSPACES.map((w) => w.id)).toEqual([
      "home",
      "order_desk",
      "marketing",
      "team_creative",
      "ai_intelligence",
      "reports",
      "settings",
    ]);

    expect(resolveWorkspaceFromRoute("/")).toBe("home");
    expect(resolveWorkspaceFromRoute("/orders/unfulfilled")).toBe("order_desk");
    expect(resolveWorkspaceFromRoute("/marketing/whatsapp")).toBe("marketing");
    expect(resolveWorkspaceFromRoute("/marketing/copilot")).toBe("ai_intelligence");
    expect(resolveWorkspaceFromRoute("/ai-studio")).toBe("ai_intelligence");
    expect(resolveWorkspaceFromRoute("/content")).toBe("team_creative");
    expect(resolveWorkspaceFromRoute("/reports")).toBe("reports");
    expect(resolveWorkspaceFromRoute("/settings")).toBe("settings");

    const marketingGroups = new Set(
      SECONDARY_NAV_ITEMS.filter((i) => i.workspace === "marketing").map(
        (i) => i.group
      )
    );
    expect(Array.from(marketingGroups)).toEqual([
      "Channels",
      "Growth",
      "Management",
    ]);
  });

  it("reports truthful provider states and blocks unsupported Follow-to-DM capability", () => {
    const mockProviders: MarketingProviderConfig[] = [
      {
        provider_key: "whatsapp_cloud",
        category: "messaging",
        display_name: "Meta WhatsApp Cloud API",
        description: "Official API",
        status: "unconfigured",
        config: {},
        has_secrets: false,
        required_fields: [],
        docs_note: "",
        last_tested_at: null,
        last_error: null,
      },
      {
        provider_key: "instagram_graph",
        category: "social",
        display_name: "Instagram Graph API",
        description: "Official API",
        status: "connected",
        config: {},
        has_secrets: true,
        required_fields: [],
        docs_note: "",
        last_tested_at: new Date().toISOString(),
        last_error: null,
      },
    ];

    const matrix = buildMarketingCapabilityMatrix(mockProviders);
    const waApi = matrix.find((c) => c.id === "wa-cloud-api");
    const igComment = matrix.find((c) => c.id === "ig-comment-dm");
    const igFollow = matrix.find((c) => c.id === "ig-follow-gate");
    const voiceStream = matrix.find((c) => c.id === "voice-realtime");

    expect(waApi?.state).toBe("awaiting_credentials");
    expect(igComment?.state).toBe("awaiting_approval");
    expect(igFollow?.state).toBe("unsupported");
    expect(voiceStream?.state).toBe("requires_infrastructure");
  });
});
