import { NextResponse } from "next/server";

import {
  fetchRemoteOfficePresenceSnapshot,
  loadOfficePresenceSnapshot,
  type OfficePresenceSnapshot,
  type OfficeAgentPresence,
} from "@/lib/office/presence";
import { loadStudioSettings } from "@/lib/studio/settings-store";
import { resolveOfficePreference } from "@/lib/studio/settings";

export const runtime = "nodejs";

// Factory agent definitions (matching the PHASES in softwareFactoryClient.ts)
const FACTORY_AGENTS: Array<{ id: string; name: string; deskId: string }> = [
  { id: "requirements_agent", name: "Requirements Agent", deskId: "desk-requirements" },
  { id: "architecture_agent", name: "Architecture Agent", deskId: "desk-architecture" },
  { id: "development_agent",  name: "Development Agent",  deskId: "desk-development"  },
  { id: "qa_agent",           name: "QA Agent",           deskId: "desk-qa"           },
  { id: "documentation_agent",name: "Docs Agent",         deskId: "desk-documentation"},
  { id: "devops_agent",       name: "DevOps Agent",       deskId: "desk-devops"       },
];

// Maps pipeline phase id → agent id
const PHASE_TO_AGENT: Record<number, string> = {
  1: "requirements_agent",
  2: "architecture_agent",
  3: "development_agent",
  4: "qa_agent",
  5: "documentation_agent",
  6: "devops_agent",
};

async function buildFactoryPresence(params: {
  sessionId: string;
  backendUrl: string;
  token?: string | null;
}): Promise<OfficePresenceSnapshot> {
  const { sessionId, backendUrl, token } = params;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  let currentPhase: number | null = null;
  let completedPhases: number[] = [];
  let pipelineStatus = "pending";

  try {
    const res = await fetch(`${backendUrl}/api/status/${sessionId}`, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        current_phase?: number | null;
        completed_phases?: number[];
        status?: string;
      };
      currentPhase = data.current_phase ?? null;
      completedPhases = data.completed_phases ?? [];
      pipelineStatus = data.status ?? "pending";
    }
  } catch {
    // If fetching status fails, show all agents as idle
  }

  const agents: OfficeAgentPresence[] = FACTORY_AGENTS.map((agentDef) => {
    const phaseId = Object.entries(PHASE_TO_AGENT).find(
      ([, agId]) => agId === agentDef.id
    )?.[0];
    const phaseNum = phaseId ? Number(phaseId) : null;

    let state: OfficeAgentPresence["state"] = "idle";
    if (phaseNum !== null) {
      if (currentPhase === phaseNum && pipelineStatus === "running") {
        state = "working";
      } else if (completedPhases.includes(phaseNum)) {
        state = "idle";
      } else if (pipelineStatus === "failed" && currentPhase === phaseNum) {
        state = "error";
      }
    }

    return {
      agentId: agentDef.id,
      name: agentDef.name,
      state,
      preferredDeskId: agentDef.deskId,
    };
  });

  return {
    workspaceId: sessionId,
    timestamp: new Date().toISOString(),
    agents,
  };
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const source = url.searchParams.get("source")?.trim() || "local";
    const workspaceId = url.searchParams.get("workspaceId")?.trim() || "default";
    const sessionId = url.searchParams.get("sessionId")?.trim() || "";
    const clientToken = url.searchParams.get("token")?.trim() || "";
    const isDashboard = url.searchParams.get("dashboard")?.trim() === "1";

    // ─── Dashboard mode ───────────────────────────────────────────────────────
    if (isDashboard) {
      const backendUrl =
        process.env.BACKEND_URL ||
        process.env.NEXT_PUBLIC_API_URL ||
        "http://localhost:8000";

      let dbAgents: any[] = [];
      if (clientToken) {
        try {
          const resp = await fetch(`${backendUrl}/api/user/agents`, {
            headers: { Authorization: `Bearer ${clientToken}` },
          });
          if (resp.ok) {
            dbAgents = await resp.json();
          } else {
            console.warn(`[office-presence] Failed to fetch DB agents: HTTP ${resp.status}`);
          }
        } catch (e) {
          console.error(`[office-presence] Error fetching DB agents:`, e);
        }
      }

      // If no DB agents could be fetched, fall back to FACTORY_AGENTS
      const sourceAgents = dbAgents && dbAgents.length > 0 ? dbAgents : FACTORY_AGENTS;
      
      const agents: OfficeAgentPresence[] = sourceAgents.map((agentDef: any, i: number) => ({
        agentId: agentDef.id || agentDef.agent_id || `agent-${i}`,
        name: agentDef.name || agentDef.agent_name || "Unknown Agent",
        // Make some work and some idle for a dynamic lived-in feel
        state: i % 3 === 0 ? "idle" : "working",
        preferredDeskId: agentDef.deskId || agentDef.desk_id || undefined,
      }));
      
      return NextResponse.json({
        workspaceId: "global-dashboard",
        timestamp: new Date().toISOString(),
        agents,
      }, {
        headers: { "Cache-Control": "no-store" }
      });
    }

    // ─── Factory session mode ─────────────────────────────────────────────────
    // When a sessionId is provided we synthesize agent presence from the
    // FastAPI pipeline status endpoint instead of relying on a dedicated
    // presence endpoint (which doesn't exist on the FastAPI backend).
    if (sessionId) {
      const backendUrl =
        process.env.BACKEND_URL ||
        process.env.NEXT_PUBLIC_API_URL ||
        "http://localhost:8000";
        
      console.info("[office-presence] Fetching Factory pipeline status for sessionId:", sessionId);
      const snapshot = await buildFactoryPresence({
        sessionId,
        backendUrl,
        token: clientToken || null,
      });
      console.info("[office-presence] Built simulated Factory presence. agentCount:", snapshot.agents.length);
      return NextResponse.json(snapshot, {
        headers: { "Cache-Control": "no-store" },
      });
    }

    // ─── Remote office mode (existing behaviour) ──────────────────────────────
    if (source === "remote") {
      const settings = loadStudioSettings();
      const gatewayUrl = settings.gateway?.url?.trim() || "";
      const officePreference = resolveOfficePreference(settings, gatewayUrl);
      if (
        !officePreference.remoteOfficeEnabled ||
        !officePreference.remoteOfficePresenceUrl.trim()
      ) {
        return NextResponse.json(
          {
            workspaceId: "remote",
            timestamp: new Date().toISOString(),
            agents: [],
          },
          { headers: { "Cache-Control": "no-store" } }
        );
      }
      const startedAt = Date.now();
      const userId = url.searchParams.get("userId")?.trim() || "";
      const presenceUrl = new URL(officePreference.remoteOfficePresenceUrl);
      if (userId) presenceUrl.searchParams.set("userId", userId);
      const resolvedToken = clientToken || officePreference.remoteOfficeToken || null;
      console.info("[office-presence] Fetching remote office presence.", {
        presenceUrl: presenceUrl.toString(),
        tokenConfigured: Boolean(resolvedToken),
      });
      const snapshot = await fetchRemoteOfficePresenceSnapshot({
        presenceUrl: presenceUrl.toString(),
        token: resolvedToken,
        timeoutMs: 15_000,
      });
      console.info("[office-presence] Remote office presence loaded.", {
        presenceUrl: officePreference.remoteOfficePresenceUrl,
        elapsedMs: Date.now() - startedAt,
        agentCount: snapshot.agents.length,
      });
      return NextResponse.json(snapshot, {
        headers: { "Cache-Control": "no-store" },
      });
    }

    // ─── Local mode ────────────────────────────────────────────────────────────
    const snapshot = loadOfficePresenceSnapshot(workspaceId);
    return NextResponse.json(snapshot, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load office presence.";
    console.error("[office-presence] Failed to load office presence.", {
      error: message,
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
