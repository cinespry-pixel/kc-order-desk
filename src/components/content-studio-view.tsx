"use client";

import React, { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ExternalLink,
  Film,
  Link2,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { InstagramCounter } from "@/components/instagram-counter";
import { useToast } from "@/components/toast-provider";
import {
  Button,
  PageHeader,
  PageTransition,
  SurfaceCard,
  UserAvatar,
} from "@/components/ui/primitives";
import { formatIstDateTime } from "@/lib/timezone";
import type {
  ContentComment,
  ContentIdea,
  ContentReferenceLink,
  ContentStage,
  InstagramAccountStats,
  Profile,
} from "@/lib/types";

const STAGES: Array<{ value: ContentStage; label: string }> = [
  { value: "idea", label: "Idea" },
  { value: "scripting", label: "Scripting" },
  { value: "shooting", label: "Shooting (Sakthi)" },
  { value: "editing", label: "Editing (Sori Muthu)" },
  { value: "review", label: "Review" },
  { value: "approved", label: "Approved" },
  { value: "published", label: "Published" },
];

export function ContentStudioView({
  profiles,
  initialIdeas,
  initialComments,
  initialInstagramStats,
  canEditInstagram = false,
}: {
  profiles: Profile[];
  initialIdeas: ContentIdea[];
  initialComments: ContentComment[];
  initialInstagramStats: InstagramAccountStats;
  canEditInstagram?: boolean;
}) {
  const { pushToast } = useToast();
  const [ideas, setIdeas] = useState(initialIdeas);
  const [comments, setComments] = useState(initialComments);
  const [stageFilter, setStageFilter] = useState("all");
  const [selectedIdeaId, setSelectedIdeaId] = useState<string | null>(
    initialIdeas[0]?.id || null
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [format, setFormat] = useState("Instagram Reel");
  const [platform, setPlatform] = useState("Instagram");
  const [brief, setBrief] = useState("");
  const [shootOwnerId, setShootOwnerId] = useState(
    profiles.find((p) => p.full_name === "Sakthi")?.id || ""
  );
  const [editOwnerId, setEditOwnerId] = useState(
    profiles.find((p) => p.full_name === "Sori Muthu")?.id || ""
  );
  const [targetDate, setTargetDate] = useState("");
  const [refLabel, setRefLabel] = useState("");
  const [refUrl, setRefUrl] = useState("");
  const [refLinks, setRefLinks] = useState<ContentReferenceLink[]>([]);
  const [saving, setSaving] = useState(false);

  const [commentBody, setCommentBody] = useState("");
  const [commentRefUrl, setCommentRefUrl] = useState("");
  const [postingComment, setPostingComment] = useState(false);

  async function reload() {
    const res = await fetch("/api/content");
    if (res.ok) {
      const data = (await res.json()) as {
        ideas: ContentIdea[];
        comments: ContentComment[];
      };
      setIdeas(data.ideas);
      setComments(data.comments);
    }
  }

  function addRefLink() {
    if (!refUrl.trim()) return;
    setRefLinks((prev) => [
      ...prev,
      { label: refLabel.trim() || "Reference Link", url: refUrl.trim() },
    ]);
    setRefLabel("");
    setRefUrl("");
  }

  async function handleCreateIdea(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const finalRefs =
        refUrl.trim() && !refLinks.some((r) => r.url === refUrl.trim())
          ? [...refLinks, { label: refLabel.trim() || "Reference", url: refUrl.trim() }]
          : refLinks;
      const res = await fetch("/api/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          format,
          platform,
          brief,
          reference_links: finalRefs,
          shoot_owner_id: shootOwnerId || null,
          edit_owner_id: editOwnerId || null,
          target_publish_date: targetDate || null,
        }),
      });
      const data = (await res.json()) as { idea?: ContentIdea; error?: string };
      if (!res.ok) throw new Error(data.error || "Could not create content idea");
      pushToast("Content idea added", { variant: "success" });
      setCreateOpen(false);
      setTitle("");
      setBrief("");
      setRefLinks([]);
      setRefLabel("");
      setRefUrl("");
      await reload();
      if (data.idea?.id) setSelectedIdeaId(data.idea.id);
    } catch (err) {
      pushToast("Error saving idea", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleStageChange(ideaId: string, stage: ContentStage) {
    const res = await fetch(`/api/content/${ideaId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage }),
    });
    if (res.ok) {
      pushToast(`Stage updated → ${stage}`, { variant: "success" });
      await reload();
    }
  }

  async function handlePostComment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedIdeaId || !commentBody.trim()) return;
    setPostingComment(true);
    try {
      const res = await fetch(`/api/content/${selectedIdeaId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: commentBody,
          reference_url: commentRefUrl || null,
        }),
      });
      if (!res.ok) throw new Error("Failed");
      setCommentBody("");
      setCommentRefUrl("");
      await reload();
    } catch {
      pushToast("Could not post comment", { variant: "error" });
    } finally {
      setPostingComment(false);
    }
  }

  const filtered = ideas.filter((i) =>
    stageFilter === "all" ? true : i.stage === stageFilter
  );
  const selected = ideas.find((i) => i.id === selectedIdeaId) || filtered[0] || null;
  const selectedComments = selected
    ? comments.filter((c) => c.idea_id === selected.id)
    : [];

  return (
    <PageTransition>
      <PageHeader
        eyebrow="Team & Creative Studio"
        title={`Content Creation Studio (${filtered.length})`}
        description="Plan Instagram reels, shoots, creative references, and team review threads."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              aria-label="Filter content stage"
              className="h-9 rounded-[10px] border border-rule-strong bg-surface px-3 text-[12.5px]"
            >
              <option value="all">All Stages</option>
              {STAGES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              <span>New Content Idea</span>
            </Button>
          </div>
        }
      />

      <div className="mb-5">
        <InstagramCounter
          initialStats={initialInstagramStats}
          canEdit={canEditInstagram}
          variant="full"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Film}
          title="No content ideas yet"
          description="Create a content idea with Instagram, YouTube, or Drive references so Sakthi, Sori Muthu, Kanish, and Deepak can collaborate."
          action={
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              Create First Idea
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Ideas Sidebar */}
          <div className="space-y-2.5 lg:col-span-5">
            {filtered.map((idea) => {
              const isSelected = selected?.id === idea.id;
              const commentCount = comments.filter((c) => c.idea_id === idea.id).length;
              return (
                <button
                  key={idea.id}
                  type="button"
                  onClick={() => setSelectedIdeaId(idea.id)}
                  className={`w-full rounded-[14px] border p-4 text-left transition-all duration-150 ${
                    isSelected
                      ? "border-accent bg-surface shadow-elevated"
                      : "border-rule bg-surface shadow-card hover:border-rule-strong hover:bg-panel/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-semibold text-accent">
                      {idea.platform} · {idea.format}
                    </span>
                    <span className="rounded-[8px] bg-panel px-2 py-0.5 text-[11px] font-medium capitalize text-muted">
                      {idea.stage}
                    </span>
                  </div>
                  <div className="mt-1.5 text-[15px] font-semibold text-ink">{idea.title}</div>
                  <div className="mt-1 line-clamp-2 text-[12.5px] text-muted">{idea.brief}</div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-muted">
                    <span>
                      Cam: {idea.shoot_owner_name || "TBD"} · Edit:{" "}
                      {idea.edit_owner_name || "TBD"}
                    </span>
                    <span className="tabular-nums">
                      {idea.reference_links.length} refs · {commentCount} replies
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Detail Studio Panel */}
          {selected && (
            <SurfaceCard padding="md" className="space-y-5 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-rule pb-4">
                <div>
                  <div className="text-[12px] font-medium text-accent">
                    {selected.platform} · {selected.format} · Created by {selected.created_by_name}
                  </div>
                  <h2 className="mt-1 text-[19px] font-semibold tracking-[-0.015em] text-ink">
                    {selected.title}
                  </h2>
                </div>
                <select
                  value={selected.stage}
                  onChange={(e) =>
                    handleStageChange(selected.id, e.target.value as ContentStage)
                  }
                  aria-label="Update content stage"
                  className="h-9 rounded-[10px] border border-rule-strong bg-panel px-3 text-[12.5px] font-medium"
                >
                  {STAGES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Interactive Pipeline Stepper */}
              <div className="flex flex-wrap gap-1.5">
                {STAGES.map((s) => {
                  const active = selected.stage === s.value;
                  return (
                    <button
                      key={s.value}
                      type="button"
                      onClick={() => handleStageChange(selected.id, s.value)}
                      className={`rounded-[8px] px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                        active
                          ? "bg-accent text-accent-ink"
                          : "bg-panel text-muted hover:text-ink"
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>

              <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink">
                {selected.brief}
              </p>

              <div className="grid grid-cols-1 gap-3 rounded-[12px] bg-panel/60 p-3.5 text-[12.5px] sm:grid-cols-3">
                <div>
                  <span className="block text-[11px] font-medium text-muted">Camera / Shoot</span>
                  <div className="mt-1 flex items-center gap-1.5 font-semibold text-ink">
                    {selected.shoot_owner_name && (
                      <UserAvatar name={selected.shoot_owner_name} size="xs" />
                    )}
                    <span>{selected.shoot_owner_name || "TBD"}</span>
                  </div>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-muted">Video Editor</span>
                  <div className="mt-1 flex items-center gap-1.5 font-semibold text-ink">
                    {selected.edit_owner_name && (
                      <UserAvatar name={selected.edit_owner_name} size="xs" />
                    )}
                    <span>{selected.edit_owner_name || "TBD"}</span>
                  </div>
                </div>
                <div>
                  <span className="block text-[11px] font-medium text-muted">Target Publish</span>
                  <span className="mt-1 inline-block font-semibold tabular-nums text-ink">
                    {selected.target_publish_date || "Flexible"}
                  </span>
                </div>
              </div>

              {/* Reference Links */}
              <div>
                <div className="mb-2 text-[12px] font-semibold text-ink">
                  Reference Links ({selected.reference_links.length})
                </div>
                {selected.reference_links.length > 0 ? (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {selected.reference_links.map((ref, idx) => (
                      <a
                        key={`${ref.url}-${idx}`}
                        href={ref.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between rounded-[10px] border border-rule bg-canvas px-3 py-2.5 text-[12.5px] transition-colors hover:border-accent/40 hover:bg-panel/40"
                      >
                        <span className="flex min-w-0 items-center gap-2 font-medium text-ink">
                          <Link2 className="h-3.5 w-3.5 shrink-0 text-accent" />
                          <span className="truncate">{ref.label}</span>
                        </span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted" />
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="text-[12.5px] text-muted">No reference URLs attached yet.</p>
                )}
              </div>

              {/* Team Discussion Thread */}
              <div className="space-y-3 border-t border-rule pt-4">
                <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
                  <MessageSquare className="h-4 w-4 text-accent" />
                  <span>Team Discussion ({selectedComments.length})</span>
                </div>

                <div className="max-h-60 space-y-2 overflow-y-auto">
                  {selectedComments.map((c) => (
                    <div key={c.id} className="rounded-[12px] bg-panel/60 p-3 text-[13px]">
                      <div className="flex items-center justify-between text-[11.5px] text-muted">
                        <span>
                          <strong className="text-ink">{c.author_name}</strong>{" "}
                          {c.author_title ? `· ${c.author_title}` : ""}
                        </span>
                        <span className="tabular-nums">{formatIstDateTime(c.created_at)}</span>
                      </div>
                      <p className="mt-1 text-ink">{c.body}</p>
                      {c.reference_url && (
                        <a
                          href={c.reference_url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:underline"
                        >
                          <Link2 className="h-3 w-3" /> {c.reference_url}
                        </a>
                      )}
                    </div>
                  ))}
                  {selectedComments.length === 0 && (
                    <p className="text-[12.5px] text-muted">
                      Discuss shot angles, hooks, music, or lighting references below.
                    </p>
                  )}
                </div>

                <form onSubmit={handlePostComment} className="flex flex-col gap-2 sm:flex-row">
                  <input
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Add idea feedback, shot note, or edit timestamp…"
                    className="h-9 flex-1 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px] outline-none focus:border-accent"
                  />
                  <input
                    value={commentRefUrl}
                    onChange={(e) => setCommentRefUrl(e.target.value)}
                    placeholder="Optional reference URL…"
                    className="h-9 sm:w-48 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[12.5px] outline-none focus:border-accent"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={postingComment || !commentBody.trim()}
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Reply</span>
                  </Button>
                </form>
              </div>
            </SurfaceCard>
          )}
        </div>
      )}

      {/* New Content Idea Modal */}
      <Dialog.Root open={createOpen} onOpenChange={setCreateOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 kc-scrim" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[88vh] w-[calc(100vw-24px)] max-w-xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[20px] border border-rule bg-surface p-6 text-ink shadow-modal animate-kc-pop-in">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <Dialog.Title className="text-[16px] font-semibold">
                New Content Idea &amp; Reference Brief
              </Dialog.Title>
              <Dialog.Close className="rounded-[8px] p-1 text-muted hover:bg-panel hover:text-ink">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>

            <form onSubmit={handleCreateIdea} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">Idea Title *</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Kanchipuram Silk Weaving Craft Story"
                  className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-ink">Format</label>
                  <select
                    value={format}
                    onChange={(e) => setFormat(e.target.value)}
                    className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[12.5px]"
                  >
                    <option value="Instagram Reel">Instagram Reel</option>
                    <option value="YouTube Short">YouTube Short</option>
                    <option value="Product Shoot">Product Shoot</option>
                    <option value="Ad Creative">Ad Creative</option>
                    <option value="Festival Campaign">Festival Campaign</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-ink">Platform</label>
                  <select
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value)}
                    className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[12.5px]"
                  >
                    <option value="Instagram">Instagram</option>
                    <option value="YouTube">YouTube</option>
                    <option value="Shopify Store">Shopify Store</option>
                    <option value="WhatsApp Status">WhatsApp Status</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-ink">Target Date</label>
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[12.5px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-ink">
                    Camera / Shoot Owner
                  </label>
                  <select
                    value={shootOwnerId}
                    onChange={(e) => setShootOwnerId(e.target.value)}
                    className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[12.5px]"
                  >
                    <option value="">TBD</option>
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name} ({p.job_title || p.role_id})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-ink">Video Editor</label>
                  <select
                    value={editOwnerId}
                    onChange={(e) => setEditOwnerId(e.target.value)}
                    className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[12.5px]"
                  >
                    <option value="">TBD</option>
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name} ({p.job_title || p.role_id})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">
                  Concept &amp; Shot Script *
                </label>
                <textarea
                  rows={3}
                  required
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                  placeholder="Hook, lighting setup, product focus, audio mood, CTA…"
                  className="w-full rounded-[10px] border border-rule-strong bg-canvas p-3 text-[13px]"
                />
              </div>

              <div className="space-y-2 rounded-[12px] bg-panel/60 p-3.5">
                <div className="text-[12px] font-medium text-ink">
                  Attach Reference Links (Instagram, YouTube, Drive)
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    value={refLabel}
                    onChange={(e) => setRefLabel(e.target.value)}
                    placeholder="Label (e.g. Hook Inspo)"
                    className="h-9 sm:w-40 rounded-[10px] border border-rule-strong bg-surface px-2.5 text-[12.5px]"
                  />
                  <input
                    value={refUrl}
                    onChange={(e) => setRefUrl(e.target.value)}
                    placeholder="https://instagram.com/reel/…"
                    className="h-9 flex-1 rounded-[10px] border border-rule-strong bg-surface px-2.5 text-[12.5px]"
                  />
                  <Button size="sm" variant="secondary" onClick={addRefLink}>
                    + Add Link
                  </Button>
                </div>
                {refLinks.map((rl, i) => (
                  <div
                    key={`${rl.url}-${i}`}
                    className="flex items-center justify-between rounded-[8px] bg-surface px-3 py-1.5 text-[12px]"
                  >
                    <span className="truncate">
                      <strong>{rl.label}:</strong> {rl.url}
                    </span>
                    <button
                      type="button"
                      onClick={() => setRefLinks((p) => p.filter((_, idx) => idx !== i))}
                      className="text-crimson"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Dialog.Close asChild>
                  <Button variant="secondary">Cancel</Button>
                </Dialog.Close>
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving ? "Publishing…" : "Create Content Idea"}
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </PageTransition>
  );
}
