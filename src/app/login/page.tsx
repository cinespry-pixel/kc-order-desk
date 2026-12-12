import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { getCurrentSession, isDevFixtureMode } from "@/lib/data-repository";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const session = await getCurrentSession();
  if (session) {
    redirect(session.user.role_id === "staff" ? "/workspace" : "/");
  }
  return <LoginForm isDevFixture={isDevFixtureMode()} />;
}
