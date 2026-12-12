import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getCurrentSession, getShellNavCounts } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function DeskLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const navCounts = await getShellNavCounts(session);

  return (
    <AppShell
      user={session.user}
      isDevFixture={session.isDevFixture}
      navCounts={navCounts}
    >
      {children}
    </AppShell>
  );
}
