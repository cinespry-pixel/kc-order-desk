import { redirect } from "next/navigation";
import { TasksView } from "@/components/tasks-view";
import {
  getCurrentSession,
  listTeamProfiles,
  listTeamTasks,
} from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function TasksPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const [{ tasks, updates }, { profiles }] = await Promise.all([
    listTeamTasks(session),
    listTeamProfiles(session),
  ]);

  return (
    <TasksView
      user={session.user}
      profiles={profiles}
      initialTasks={tasks}
      initialUpdates={updates}
    />
  );
}
