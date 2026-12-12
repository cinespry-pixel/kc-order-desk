import { redirect } from "next/navigation";
import { GeneralSettingsView } from "@/components/general-settings-view";
import { getCurrentSession, getIntegrationsAndSettings } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function GeneralSettingsPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.role_id === "staff") redirect("/workspace");

  const data = await getIntegrationsAndSettings(session);
  return (
    <GeneralSettingsView
      initialSettings={data.settings}
      shopifyStore={data.shopifyStore}
      schedules={data.schedules}
      userRole={session.user.role_id}
      isDevFixture={session.isDevFixture}
    />
  );
}
