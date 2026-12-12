import { redirect } from "next/navigation";
import { AttendanceView } from "@/components/attendance-view";
import {
  getCurrentSession,
  listAttendanceSessions,
} from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function AttendancePage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const { sessions, profiles } = await listAttendanceSessions(session);
  return (
    <AttendanceView
      user={session.user}
      profiles={profiles}
      initialSessions={sessions}
    />
  );
}
