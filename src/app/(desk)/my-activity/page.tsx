import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/data-repository";
import { queryOpsActivityLogs } from "@/lib/ops-store";

export const dynamic = "force-dynamic";

export default async function MyActivityPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const logs = queryOpsActivityLogs({ staffId: session.user.id, limit: 150 });

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-ink">My Activity</h2>
        <p className="text-xs text-subtle">
          Immutable log of actions recorded for {session.user.full_name} (IST)
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border border-rule bg-surface">
        {logs.length === 0 ? (
          <p className="px-6 py-12 text-center text-xs text-subtle">
            No actions recorded yet under your account.
          </p>
        ) : (
          <div className="divide-y divide-rule text-xs">
            {logs.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div>
                  <span className="font-semibold text-ink">{l.order_number || "System"}</span>
                  <span className="ml-2 text-muted">{l.action}</span>
                  {l.updated_value && <span className="ml-2 text-subtle">({l.updated_value})</span>}
                </div>
                <div className="text-[11px] text-subtle">
                  {l.timestamp_ist} · {l.platform}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
