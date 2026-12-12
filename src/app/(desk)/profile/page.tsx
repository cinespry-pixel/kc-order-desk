import { redirect } from "next/navigation";
import { ProfileView } from "@/components/profile-view";
import { getCurrentSession } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  return (
    <ProfileView
      initialProfile={session.user}
      staffProfile={session.staffProfile}
    />
  );
}
