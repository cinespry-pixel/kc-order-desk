import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { listRegisteredModulesForRole } from "@/lib/ai/registry";
import {
  executeWorkspaceTool,
  listWorkspaceToolsMetadata,
} from "@/lib/ai/tools";

export async function GET(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const includeSnapshot = searchParams.get("snapshot") === "true";

  try {
    const modules = listRegisteredModulesForRole(auth.session.user.role_id);
    const tools = listWorkspaceToolsMetadata(auth.session.user.role_id);
    let rawSnapshot: unknown = null;

    if (includeSnapshot) {
      const ov = await executeWorkspaceTool(auth.session, "get_workspace_overview", {});
      rawSnapshot = {
        label: "Raw Workspace Data (Non-AI)",
        timestamp_ist: ov.envelope.timestamp_ist,
        source: ov.envelope.source,
        data: ov.envelope.data,
      };
    }

    return NextResponse.json({ modules, tools, rawSnapshot });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to load workspace intelligence", 500);
  }
}

export async function POST(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as {
    toolName?: string;
    args?: Record<string, unknown>;
  } | null;

  if (!body?.toolName) {
    return jsonError("toolName is required", 400);
  }

  try {
    const res = await executeWorkspaceTool(auth.session, body.toolName, body.args || {});
    return NextResponse.json(res);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Tool execution failed", 400);
  }
}
