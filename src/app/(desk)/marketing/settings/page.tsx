import { redirect } from "next/navigation";
import { MarketingSettingsView } from "@/components/marketing/marketing-settings-view";
import { getCurrentSession } from "@/lib/data-repository";
import {
  getIntegrationDoctorDiagnostics,
  getMarketingGlobalControls,
  listMarketingProviders,
} from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

export default async function MarketingSettingsPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "creative_staff") redirect("/tasks");
  if (session.user.role_id === "staff") redirect("/workspace");

  const [providers, controls, diagnostics] = await Promise.all([
    listMarketingProviders(session),
    getMarketingGlobalControls(session),
    getIntegrationDoctorDiagnostics(session),
  ]);

  return (
    <MarketingSettingsView
      initialProviders={providers}
      initialControls={controls}
      initialDiagnostics={diagnostics}
      userRole={session.user.role_id}
    />
  );
}
