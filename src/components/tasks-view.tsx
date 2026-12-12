"use client";

import React, { useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  MessageSquarePlus,
  Plus,
  X,
} from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PriorityTag } from "@/components/status-badge";
import { useToast } from "@/components/toast-provider";
import { canManageTasks } from "@/lib/rbac";
import { formatIstDateTime } from "@/lib/timezone";
import type {
  OrderPriority,
  Profile,
  TaskCategory,
  TaskStatus,
  TaskUpdateItem,
  TeamTask,
} from "@/lib/types";

const STATUS_LABELS: Record<TaskStatus, { label: string; cls: string }> = {
  todo: { label: "To Do", cls: "border-rule-strong bg-panel text-muted" },
  in_progress: { label: "In Progress", cls: "border-steel/40 bg-steel-soft text-steel" },
  in_review: { label: "In Review", cls: "border-amber/40 bg-amber-soft text-amber" },
  changes_needed: { label: "Changes Needed", cls: "border-crimson/40 bg-crimson-soft text-crimson" },
  completed: { label: "Completed", cls: "border-emerald/40 bg-emerald-soft text-emerald" },
};

const CATEGORY_LABELS: Record<TaskCategory, string> = {
  video_editing: "Video Editing",
  camera_shoot: "Camera / Shoot",
  ecommerce_ops: "Ecommerce Ops",
  content_design: "Content / Design",
  general: "General",
};

export function TasksView({
  user,
  profiles,
  initialTasks,
  initialUpdates,
}: {
  user: Profile;
  profiles: Profile[];
  initialTasks: TeamTask[];
  initialUpdates: TaskUpdateItem[];
}) {
  const { pushToast } = useToast();
  const [tasks, setTasks] = useState(initialTasks);
  const [updates, setUpdates] = useState(initialUpdates);
  const [filterAssignee, setFilterAssignee] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");

  // Create task modal
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<TaskCategory>("video_editing");
  const [priority, setPriority] = useState<OrderPriority>("normal");
  const [assignedTo, setAssignedTo] = useState(
    profiles.find((p) => p.role_id === "creative_staff")?.id || profiles[0]?.id || ""
  );
  const [referenceUrl, setReferenceUrl] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [creating, setCreating] = useState(false);

  // Ask Update / Submit Update modal
  const [activeTask, setActiveTask] = useState<TeamTask | null>(null);
  const [modalMode, setModalMode] = useState<"ask_update" | "submit_update" | "history">(
    "submit_update"
  );
  const [updateMsg, setUpdateMsg] = useState("");
  const [deliverableUrl, setDeliverableUrl] = useState("");
  const [nextStatus, setNextStatus] = useState<TaskStatus>("in_progress");
  const [submitting, setSubmitting] = useState(false);

  const isManager = canManageTasks(user.role_id);

  async function reload() {
    const res = await fetch("/api/tasks");
    if (res.ok) {
      const data = (await res.json()) as { tasks: TeamTask[]; updates: TaskUpdateItem[] };
      setTasks(data.tasks);
      setUpdates(data.updates);
    }
  }

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description: description || null,
          category,
          priority,
          assigned_to: assignedTo,
          reference_url: referenceUrl || null,
          due_at: dueDate ? new Date(`${dueDate}T18:30:00+05:30`).toISOString() : null,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to assign task");
      pushToast("Task assigned", { variant: "success" });
      setCreateOpen(false);
      setTitle("");
      setDescription("");
      setReferenceUrl("");
      setDueDate("");
      await reload();
    } catch (err) {
      pushToast("Could not assign task", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setCreating(false);
    }
  }

  async function handleTaskAction(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTask) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/tasks/${activeTask.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: modalMode === "ask_update" ? "ask_update" : "submit_update",
          status: modalMode === "submit_update" ? nextStatus : undefined,
          message: updateMsg,
          deliverable_url: deliverableUrl || null,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Update failed");
      pushToast(
        modalMode === "ask_update"
          ? `Update requested from ${activeTask.assigned_to_name}`
          : "Progress update submitted",
        { variant: "success" }
      );
      setActiveTask(null);
      setUpdateMsg("");
      setDeliverableUrl("");
      await reload();
    } catch (err) {
      pushToast("Action failed", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  }

  const myUpdateRequests = useMemo(
    () => tasks.filter((t) => t.assigned_to === user.id && t.update_requested),
    [tasks, user.id]
  );

  const filtered = useMemo(
    () =>
      tasks.filter((t) => {
        if (filterAssignee !== "all" && t.assigned_to !== filterAssignee) return false;
        if (filterStatus === "update_requested" && !t.update_requested) return false;
        if (
          filterStatus !== "all" &&
          filterStatus !== "update_requested" &&
          t.status !== filterStatus
        ) {
          return false;
        }
        return true;
      }),
    [tasks, filterAssignee, filterStatus]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b border-rule pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="editorial-label">
            Team &amp; Creative Hub · Tasks &amp; Update Requests
          </div>
          <h1 className="mt-1 text-xl font-semibold tracking-tight">
            Task Board ({filtered.length})
          </h1>
        </div>

        {isManager && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 bg-accent px-3 text-[12px] font-medium text-accent-ink"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Assign Task</span>
          </button>
        )}
      </div>

      {/* Pending Update Requests Alert for Assignee */}
      {myUpdateRequests.length > 0 && (
        <div className="border border-amber bg-amber-soft p-3 space-y-2">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-amber">
            <BellRing className="h-4 w-4" />
            <span>
              {myUpdateRequests.length} Update Request(s) Waiting for Your Response
            </span>
          </div>
          {myUpdateRequests.map((t) => (
            <div
              key={t.id}
              className="flex flex-wrap items-center justify-between gap-2 border border-rule bg-surface px-3 py-2 text-[12px]"
            >
              <div>
                <span className="font-semibold">{t.title}</span>
                <span className="ml-2 text-muted">
                  ({t.update_requested_by_name}: &ldquo;{t.update_request_note}&rdquo;)
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveTask(t);
                  setModalMode("submit_update");
                  setNextStatus(t.status);
                }}
                className="h-7 bg-ink px-2.5 text-[11px] font-medium text-surface"
              >
                Submit Update
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="grid grid-cols-1 gap-2 border border-rule bg-surface p-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <select
          value={filterAssignee}
          onChange={(e) => setFilterAssignee(e.target.value)}
          aria-label="Filter by teammate"
          className="h-8 border border-rule-strong bg-canvas px-2 text-[12px]"
        >
          <option value="all">All Teammates</option>
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name} ({p.job_title || p.role_id})
            </option>
          ))}
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          aria-label="Filter by task status"
          className="h-8 border border-rule-strong bg-canvas px-2 text-[12px]"
        >
          <option value="all">All Statuses</option>
          <option value="update_requested">Update Requested</option>
          <option value="todo">To Do</option>
          <option value="in_progress">In Progress</option>
          <option value="in_review">In Review</option>
          <option value="changes_needed">Changes Needed</option>
          <option value="completed">Completed</option>
        </select>
      </div>

      {/* Tasks List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No tasks assigned yet"
          description="Assign tasks to Sori Muthu (Video Editor), Sakthi (Camera Man), Kanish (Ecommerce Manager), or order processing staff."
        />
      ) : (
        <div className="divide-y divide-rule border border-rule bg-surface">
          {filtered.map((t) => {
            const st = STATUS_LABELS[t.status];
            const taskLogs = updates.filter((u) => u.task_id === t.id);
            return (
              <div key={t.id} className="p-4 space-y-2">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-semibold text-ink">{t.title}</span>
                      <span
                        className={`border px-1.5 py-0.5 font-mono text-[10px] uppercase ${st.cls}`}
                      >
                        {st.label}
                      </span>
                      <PriorityTag priority={t.priority} />
                      <span className="border border-rule bg-panel px-1.5 py-0.5 font-mono text-[10px] text-muted">
                        {CATEGORY_LABELS[t.category]}
                      </span>
                      {t.update_requested && (
                        <span className="inline-flex items-center gap-1 border border-amber bg-amber-soft px-1.5 py-0.5 font-mono text-[10px] uppercase text-amber">
                          <BellRing className="h-3 w-3" /> Update Requested
                        </span>
                      )}
                    </div>

                    {t.description && (
                      <p className="mt-1 text-[12px] text-muted">{t.description}</p>
                    )}

                    <div className="mt-1.5 flex flex-wrap items-center gap-3 font-mono text-[11px] text-muted">
                      <span>
                        Assigned to:{" "}
                        <strong className="text-ink">
                          {t.assigned_to_name} ({t.assigned_to_title})
                        </strong>
                      </span>
                      {t.due_at && <span>Due: {formatIstDateTime(t.due_at)}</span>}
                      {t.reference_url && (
                        <a
                          href={t.reference_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-accent hover:underline"
                        >
                          Reference <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {isManager && t.status !== "completed" && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTask(t);
                          setModalMode("ask_update");
                          setUpdateMsg("Please share current progress & ETA");
                        }}
                        className="inline-flex h-8 items-center gap-1 border border-amber bg-amber-soft px-2.5 text-[11px] font-medium text-amber"
                      >
                        <BellRing className="h-3.5 w-3.5" />
                        <span>Ask Update</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTask(t);
                        setModalMode("submit_update");
                        setNextStatus(t.status);
                        setUpdateMsg("");
                      }}
                      className="inline-flex h-8 items-center gap-1 border border-rule-strong bg-panel px-2.5 text-[11px] font-medium hover:bg-panel-hover"
                    >
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                      <span>Submit Update</span>
                    </button>
                    {taskLogs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTask(t);
                          setModalMode("history");
                        }}
                        className="h-8 border border-rule bg-canvas px-2.5 font-mono text-[11px] text-muted"
                      >
                        Log ({taskLogs.length})
                      </button>
                    )}
                  </div>
                </div>

                {taskLogs[0] && (
                  <div className="border-l-2 border-rule-strong bg-canvas px-3 py-1.5 text-[11px] text-muted">
                    <strong className="text-ink">{taskLogs[0].author_name}:</strong>{" "}
                    {taskLogs[0].message}
                    {taskLogs[0].deliverable_url && (
                      <a
                        href={taskLogs[0].deliverable_url}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-2 text-accent underline"
                      >
                        Deliverable Link
                      </a>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create Task Modal */}
      <Dialog.Root open={createOpen} onOpenChange={setCreateOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/40" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100vw-24px)] max-w-lg -translate-x-1/2 -translate-y-1/2 border border-rule-strong bg-surface p-5 text-ink">
            <div className="flex items-center justify-between border-b border-rule pb-2.5">
              <Dialog.Title className="text-[15px] font-semibold">
                Assign New Task
              </Dialog.Title>
              <Dialog.Close className="text-muted hover:text-ink">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>
            <form onSubmit={handleCreateTask} className="mt-4 space-y-3">
              <div>
                <label className="editorial-label block mb-1">Task Title *</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Edit Kanchipuram Silk Reel (30s cut)"
                  className="h-9 w-full border border-rule-strong bg-canvas px-2.5 text-[13px]"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="editorial-label block mb-1">Assign To *</label>
                  <select
                    value={assignedTo}
                    onChange={(e) => setAssignedTo(e.target.value)}
                    className="h-9 w-full border border-rule-strong bg-canvas px-2 text-[12px]"
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name} — {p.job_title || p.role_id}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="editorial-label block mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as TaskCategory)}
                    className="h-9 w-full border border-rule-strong bg-canvas px-2 text-[12px]"
                  >
                    <option value="video_editing">Video Editing</option>
                    <option value="camera_shoot">Camera / Shoot</option>
                    <option value="ecommerce_ops">Ecommerce Ops</option>
                    <option value="content_design">Content / Design</option>
                    <option value="general">General</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="editorial-label block mb-1">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as OrderPriority)}
                    className="h-9 w-full border border-rule-strong bg-canvas px-2 text-[12px]"
                  >
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="editorial-label block mb-1">Due Date (IST)</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="h-9 w-full border border-rule-strong bg-canvas px-2 font-mono text-[12px]"
                  />
                </div>
              </div>
              <div>
                <label className="editorial-label block mb-1">Brief / Instructions</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full border border-rule-strong bg-canvas p-2 text-[12px]"
                />
              </div>
              <div>
                <label className="editorial-label block mb-1">Reference URL (Optional)</label>
                <input
                  value={referenceUrl}
                  onChange={(e) => setReferenceUrl(e.target.value)}
                  placeholder="https://drive.google.com/… or Instagram reel URL"
                  className="h-9 w-full border border-rule-strong bg-canvas px-2.5 font-mono text-[12px]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Dialog.Close className="h-8 border border-rule-strong px-3 text-[12px]">
                  Cancel
                </Dialog.Close>
                <button
                  type="submit"
                  disabled={creating}
                  className="h-8 bg-accent px-4 text-[12px] font-medium text-accent-ink"
                >
                  {creating ? "Assigning…" : "Assign Task"}
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Ask Update / Submit Update / History Modal */}
      <Dialog.Root open={Boolean(activeTask)} onOpenChange={(v) => !v && setActiveTask(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/40" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100vw-24px)] max-w-lg -translate-x-1/2 -translate-y-1/2 border border-rule-strong bg-surface p-5 text-ink">
            <div className="flex items-center justify-between border-b border-rule pb-2.5">
              <Dialog.Title className="text-[15px] font-semibold">
                {modalMode === "ask_update"
                  ? "Ask for Task Update"
                  : modalMode === "submit_update"
                    ? "Submit Progress Update"
                    : "Task Update Log"}
              </Dialog.Title>
              <Dialog.Close className="text-muted hover:text-ink">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>

            {activeTask && modalMode === "history" ? (
              <div className="mt-4 max-h-[55vh] space-y-2 overflow-y-auto">
                {updates
                  .filter((u) => u.task_id === activeTask.id)
                  .map((u) => (
                    <div key={u.id} className="border border-rule bg-canvas p-2.5 text-[12px]">
                      <div className="flex justify-between font-mono text-[10px] text-muted">
                        <span>
                          {u.author_name} · {u.kind.replace(/_/g, " ")}
                        </span>
                        <span>{formatIstDateTime(u.created_at)}</span>
                      </div>
                      <p className="mt-1 text-ink">{u.message}</p>
                    </div>
                  ))}
              </div>
            ) : (
              <form onSubmit={handleTaskAction} className="mt-4 space-y-3">
                {modalMode === "submit_update" && (
                  <div>
                    <label className="editorial-label block mb-1">Task Status</label>
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as TaskStatus)}
                      className="h-9 w-full border border-rule-strong bg-canvas px-2 text-[12px]"
                    >
                      <option value="todo">To Do</option>
                      <option value="in_progress">In Progress</option>
                      <option value="in_review">In Review</option>
                      <option value="changes_needed">Changes Needed</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="editorial-label block mb-1">
                    {modalMode === "ask_update" ? "Update Request Message *" : "Progress Note *"}
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={updateMsg}
                    onChange={(e) => setUpdateMsg(e.target.value)}
                    placeholder={
                      modalMode === "ask_update"
                        ? "e.g. Sori Muthu, please share the edited reel preview link."
                        : "e.g. Color grading finished, uploading final export…"
                    }
                    className="w-full border border-rule-strong bg-canvas p-2.5 text-[12px]"
                  />
                </div>

                {modalMode === "submit_update" && (
                  <div>
                    <label className="editorial-label block mb-1">
                      Deliverable / Preview Link (Optional)
                    </label>
                    <input
                      value={deliverableUrl}
                      onChange={(e) => setDeliverableUrl(e.target.value)}
                      placeholder="https://drive.google.com/…"
                      className="h-9 w-full border border-rule-strong bg-canvas px-2.5 font-mono text-[12px]"
                    />
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Dialog.Close className="h-8 border border-rule-strong px-3 text-[12px]">
                    Cancel
                  </Dialog.Close>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex h-8 items-center gap-1.5 bg-accent px-4 text-[12px] font-medium text-accent-ink"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>
                      {submitting
                        ? "Saving…"
                        : modalMode === "ask_update"
                          ? "Send Update Request"
                          : "Save Update"}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
