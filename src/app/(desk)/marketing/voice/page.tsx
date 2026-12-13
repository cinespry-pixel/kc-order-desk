import { redirect } from "next/navigation";
import { VoiceCallingView } from "@/components/marketing/voice-calling-view";
import { getCurrentSession } from "@/lib/data-repository";
import { listMarketingProviders, listVoiceStudioData } from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

export default async function MarketingVoicePage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "creative_staff") redirect("/tasks");
  if (session.user.role_id === "staff") redirect("/workspace");

  const [voice, providers] = await Promise.all([
    listVoiceStudioData(session),
    listMarketingProviders(session),
  ]);

  return (
    <VoiceCallingView
      initialAgents={voice.agents}
      initialCalls={voice.calls}
      voiceProviders={providers.filter((p) => p.category === "voice" || p.category === "ai")}
      userRole={session.user.role_id}
    />
  );
}
