"use client";

import React, { useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { motion } from "motion/react";
import {
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Columns3,
  ExternalLink,
  List,
  MessageSquarePlus,
  Plus,
  X,
} from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PriorityTag } from "@/components/status-badge";
import { useToast } from "@/components/toast-provider";
import {
  Button,
  PageHeader,
  PageTransition,
  SurfaceCard,
  UserAvatar,
} from "@/components/ui/primitives";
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
  todo: { label: "To Do", cls: "bg-panel text-muted" },
  in_progress: { label: "In Progress", cls: "bg-steel-soft text-steel" },
  in_review: { label: "In Review", cls: "bg-amber-soft text-amber" },
  changes_needed: { label: "Changes Needed", cls: "bg-crimson-soft text-crimson" },
  completed: { label: "Completed", cls: "bg-emerald-soft text-emerald" },
};

const KANBAN_STATUSES: TaskStatus[] = [
  "todo",
  "in_progress",
  "in_review",
  "changes_needed",
  "completed",
];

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
  const [viewMode, setViewMode] = useState<"list" | "kanban">("list");
  const [filterAssignee, setFilterAssignee] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [draggingId, setDraggingId] = useState<string | null>(null);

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

  async function handleDragDropStatus(taskId: string, targetStatus: TaskStatus) {
    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.status === targetStatus) return;
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, status: targetStatus } : t))
    );
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "submit_update",
        status: targetStatus,
        message: `Moved to ${STATUS_LABELS[targetStatus].label}`,
      }),
    });
    if (res.ok) {
      pushToast(`Task moved → ${STATUS_LABELS[targetStatus].label}`, { variant: "success" });
      await reload();
    } else {
      await reload();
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
    <PageTransition>
      <PageHeader
        eyebrow="Team & Creative Operations"
        title={`Task Board (${filtered.length})`}
        description="Coordinate shoots, edits, and management updates across creative and ecommerce leads."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-[10px] border border-rule bg-surface p-0.5 shadow-card">
              {(
                [
                  { id: "list", label: "List", icon: List },
                  { id: "kanban", label: "Board", icon: Columns3 },
                ] as const
              ).map((vm) => {
                const Icon = vm.icon;
                const active = viewMode === vm.id;
                return (
                  <button
                    key={vm.id}
                    type="button"
                    onClick={() => setViewMode(vm.id)}
                    className={`relative inline-flex h-8 items-center gap-1.5 rounded-[8px] px-3 text-[12px] font-medium transition-colors ${
                      active ? "text-accent-ink" : "text-muted hover:text-ink"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="kc-task-view"
                        transition={{ type: "spring", stiffness: 450, damping: 34 }}
                        className="absolute inset-0 rounded-[8px] bg-accent"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-1.5">
                      <Icon className="h-3.5 w-3.5" />
                      <span>{vm.label}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {isManager && (
              <Button variant="primary" size="md" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                <span>Assign Task</span>
              </Button>
            )}
          </div>
        }
      />

      {myUpdateRequests.length > 0 && (
        <div className="space-y-2 rounded-[14px] border border-amber/30 bg-amber-soft p-4">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-amber">
            <BellRing className="h-4 w-4" />
            <span>{myUpdateRequests.length} Update Request(s) Waiting for Your Response</span>
          </div>
          {myUpdateRequests.map((t) => (
            <div
              key={t.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-rule bg-surface px-3.5 py-2.5 text-[13px]"
            >
              <div>
                <span className="font-semibold text-ink">{t.title}</span>
                <span className="ml-2 text-muted">
                  ({t.update_requested_by_name}: &ldquo;{t.update_request_note}&rdquo;)
                </span>
              </div>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setActiveTask(t);
                  setModalMode("submit_update");
                  setNextStatus(t.status);
                }}
              >
                Submit Update
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* Filter Bar */}
      <SurfaceCard padding="sm" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <select
          value={filterAssignee}
          onChange={(e) => setFilterAssignee(e.target.value)}
          aria-label="Filter by teammate"
          className="h-9 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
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
          className="h-9 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
        >
          <option value="all">All Statuses</option>
          <option value="update_requested">Update Requested</option>
          <option value="todo">To Do</option>
          <option value="in_progress">In Progress</option>
          <option value="in_review">In Review</option>
          <option value="changes_needed">Changes Needed</option>
          <option value="completed">Completed</option>
        </select>
      </SurfaceCard>

      {filtered.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No tasks assigned yet"
          description="Assign tasks to Sori Muthu (Video Editor), Sakthi (Camera Man), Kanish (Ecommerce Manager), or order processing staff."
        />
      ) : viewMode === "kanban" ? (
        <div className="flex gap-3.5 overflow-x-auto pb-2">
          {KANBAN_STATUSES.map((colStatus) => {
            const st = STATUS_LABELS[colStatus];
            const colTasks = filtered.filter((t) => t.status === colStatus);
            return (
              <div
                key={colStatus}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggingId) handleDragDropStatus(draggingId, colStatus);
                  setDraggingId(null);
                }}
                className="flex w-[285px] shrink-0 flex-col rounded-[14px] border border-rule bg-surface shadow-card"
              >
                <div className="flex items-center justify-between border-b border-rule px-3.5 py-3">
                  <span className={`rounded-[8px] px-2 py-0.5 text-[12px] font-semibold ${st.cls}`}>
                    {st.label}
                  </span>
                  <span className="text-[12px] font-semibold tabular-nums text-muted">
                    {colTasks.length}
                  </span>
                </div>
                <div className="min-h-[240px] space-y-2.5 p-2.5">
                  {colTasks.map((t) => (
                    <div
                      key={t.id}
                      draggable
                      onDragStart={() => setDraggingId(t.id)}
                      onDragEnd={() => setDraggingId(null)}
                      className="cursor-grab rounded-[12px] border border-rule bg-canvas p-3 transition-all hover:border-accent/40 hover:bg-surface active:cursor-grabbing"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-muted">
                          {CATEGORY_LABELS[t.category]}
                        </span>
                        <PriorityTag priority={t.priority} />
                      </div>
                      <div className="mt-1.5 text-[13.5px] font-semibold text-ink">{t.title}</div>
                      {t.update_requested && (
                        <span className="mt-1.5 inline-flex items-center gap-1 rounded-[6px] bg-amber-soft px-2 py-0.5 text-[11px] font-medium text-amber">
                          <BellRing className="h-3 w-3" /> Update Requested
                        </span>
                      )}
                      <div className="mt-3 flex items-center justify-between border-t border-rule pt-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <UserAvatar name={t.assigned_to_name || "KC"} size="xs" />
                          <span className="truncate text-[12px] text-muted">
                            {t.assigned_to_name}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTask(t);
                            setModalMode("submit_update");
                            setNextStatus(t.status);
                          }}
                          className="text-[11px] font-semibold text-accent hover:underline"
                        >
                          Update
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <SurfaceCard padding="none" className="divide-y divide-rule overflow-hidden">
          {filtered.map((t) => {
            const st = STATUS_LABELS[t.status];
            const taskLogs = updates.filter((u) => u.task_id === t.id);
            return (
              <div key={t.id} className="space-y-3 p-4 transition-colors hover:bg-panel/30">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-semibold text-ink">{t.title}</span>
                      <span className={`rounded-[8px] px-2 py-0.5 text-[11px] font-medium ${st.cls}`}>
                        {st.label}
                      </span>
                      <PriorityTag priority={t.priority} />
                      <span className="rounded-[8px] bg-panel px-2 py-0.5 text-[11px] text-muted">
                        {CATEGORY_LABELS[t.category]}
                      </span>
                      {t.update_requested && (
                        <span className="inline-flex items-center gap-1 rounded-[8px] bg-amber-soft px-2 py-0.5 text-[11px] font-medium text-amber">
                          <BellRing className="h-3 w-3" /> Update Requested
                        </span>
                      )}
                    </div>

                    {t.description && (
                      <p className="mt-1.5 text-[13px] text-muted">{t.description}</p>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[12px] text-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <UserAvatar name={t.assigned_to_name || "KC"} size="xs" />
                        <span>
                          Assigned to <strong className="text-ink">{t.assigned_to_name}</strong>{" "}
                          {t.assigned_to_title ? `(${t.assigned_to_title})` : ""}
                        </span>
                      </span>
                      {t.due_at && (
                        <span className="tabular-nums">Due: {formatIstDateTime(t.due_at)}</span>
                      )}
                      {t.reference_url && (
                        <a
                          href={t.reference_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                        >
                          Reference <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isManager && t.status !== "completed" && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTask(t);
                          setModalMode("ask_update");
                          setUpdateMsg("Please share current progress & ETA");
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-[9px] bg-amber-soft px-3 text-[12px] font-medium text-amber transition-colors hover:opacity-90"
                      >
                        <BellRing className="h-3.5 w-3.5" />
                        <span>Ask Update</span>
                      </button>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setActiveTask(t);
                        setModalMode("submit_update");
                        setNextStatus(t.status);
                        setUpdateMsg("");
                      }}
                    >
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                      <span>Submit Update</span>
                    </Button>
                    {taskLogs.length > 0 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setActiveTask(t);
                          setModalMode("history");
                        }}
                      >
                        Log ({taskLogs.length})
                      </Button>
                    )}
                  </div>
                </div>

                {taskLogs[0] && (
                  <div className="rounded-[10px] border-l-2 border-accent bg-panel/60 px-3.5 py-2 text-[12px] text-muted">
                    <strong className="text-ink">{taskLogs[0].author_name}:</strong>{" "}
                    {taskLogs[0].message}
                    {taskLogs[0].deliverable_url && (
                      <a
                        href={taskLogs[0].deliverable_url}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-2 font-medium text-accent underline"
                      >
                        Deliverable Link
                      </a>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </SurfaceCard>
      )}

      {/* Create Task Modal */}
      <Dialog.Root open={createOpen} onOpenChange={setCreateOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 kc-scrim" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100vw-24px)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-[20px] border border-rule bg-surface p-6 text-ink shadow-modal animate-kc-pop-in">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <Dialog.Title className="text-[16px] font-semibold">Assign New Task</Dialog.Title>
              <Dialog.Close className="rounded-[8px] p-1 text-muted hover:bg-panel hover:text-ink">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>
            <form onSubmit={handleCreateTask} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">Task Title *</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Edit Kanchipuram Silk Reel (30s cut)"
                  className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px] outline-none focus:border-accent"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-ink">Assign To *</label>
                  <select
                    value={assignedTo}
                    onChange={(e) => setAssignedTo(e.target.value)}
                    className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[12.5px]"
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name} — {p.job_title || p.role_id}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-ink">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as TaskCategory)}
                    className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[12.5px]"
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
                  <label className="mb-1 block text-[12px] font-medium text-ink">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as OrderPriority)}
                    className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[12.5px]"
                  >
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-ink">Due Date (IST)</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[12.5px]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">
                  Brief / Instructions
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-[10px] border border-rule-strong bg-canvas p-2.5 text-[13px] outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">
                  Reference URL (Optional)
                </label>
                <input
                  value={referenceUrl}
                  onChange={(e) => setReferenceUrl(e.target.value)}
                  placeholder="https://drive.google.com/… or Instagram reel URL"
                  className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[12.5px]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Dialog.Close asChild>
                  <Button variant="secondary">Cancel</Button>
                </Dialog.Close>
                <Button type="submit" variant="primary" disabled={creating}>
                  {creating ? "Assigning…" : "Assign Task"}
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Ask Update / Submit Update / History Modal */}
      <Dialog.Root open={Boolean(activeTask)} onOpenChange={(v) => !v && setActiveTask(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 kc-scrim" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100vw-24px)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-[20px] border border-rule bg-surface p-6 text-ink shadow-modal animate-kc-pop-in">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <Dialog.Title className="text-[16px] font-semibold">
                {modalMode === "ask_update"
                  ? "Ask for Task Update"
                  : modalMode === "submit_update"
                    ? "Submit Progress Update"
                    : "Task Update Log"}
              </Dialog.Title>
              <Dialog.Close className="rounded-[8px] p-1 text-muted hover:bg-panel hover:text-ink">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>

            {activeTask && modalMode === "history" ? (
              <div className="mt-4 max-h-[55vh] space-y-2.5 overflow-y-auto">
                {updates
                  .filter((u) => u.task_id === activeTask.id)
                  .map((u) => (
                    <div key={u.id} className="rounded-[12px] bg-panel/60 p-3 text-[13px]">
                      <div className="flex justify-between text-[11px] text-muted">
                        <span className="font-medium capitalize">
                          {u.author_name} · {u.kind.replace(/_/g, " ")}
                        </span>
                        <span className="tabular-nums">{formatIstDateTime(u.created_at)}</span>
                      </div>
                      <p className="mt-1 text-ink">{u.message}</p>
                    </div>
                  ))}
              </div>
            ) : (
              <form onSubmit={handleTaskAction} className="mt-4 space-y-3.5">
                {modalMode === "submit_update" && (
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-ink">
                      Task Status
                    </label>
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as TaskStatus)}
                      className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[13px]"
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
                  <label className="mb-1 block text-[12px] font-medium text-ink">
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
                    className="w-full rounded-[10px] border border-rule-strong bg-canvas p-3 text-[13px] outline-none focus:border-accent"
                  />
                </div>

                {modalMode === "submit_update" && (
                  <div>
                    <label className="mb-1 block text-[12px] font-medium text-ink">
                      Deliverable / Preview Link (Optional)
                    </label>
                    <input
                      value={deliverableUrl}
                      onChange={(e) => setDeliverableUrl(e.target.value)}
                      placeholder="https://drive.google.com/…"
                      className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[12.5px]"
                    />
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Dialog.Close asChild>
                    <Button variant="secondary">Cancel</Button>
                  </Dialog.Close>
                  <Button type="submit" variant="primary" disabled={submitting}>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>
                      {submitting
                        ? "Saving…"
                        : modalMode === "ask_update"
                          ? "Send Update Request"
                          : "Save Update"}
                    </span>
                  </Button>
                </div>
              </form>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </PageTransition>
  );
}
