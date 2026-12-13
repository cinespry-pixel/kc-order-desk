"use client";

import React, { useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Film,
  Info,
  Plus,
} from "lucide-react";
import type {
  MarketingLanguage,
  MarketingSocialPost,
  SocialFormat,
  SocialPlatform,
  SocialProductionStage,
} from "@/lib/marketing/types";
import type { Profile, UserRole } from "@/lib/types";
import {
  Button,
  PageHeader,
  PageTransition,
  SectionHeader,
  SurfaceCard,
} from "@/components/ui/primitives";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { useToast } from "@/components/toast-provider";
import { EmptyMarketingState, StatusPill, formatIstShort } from "./marketing-ui";

const STAGES: SocialProductionStage[] = [
  "idea",
  "script",
  "shoot",
  "editing",
  "design",
  "review",
  "approved",
  "scheduled",
  "published",
];

export function SocialStudioView({
  initialPosts,
  teamMembers,
  branches,
  userRole,
}: {
  initialPosts: MarketingSocialPost[];
  teamMembers: Profile[];
  branches: string[];
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [posts, setPosts] = useState<MarketingSocialPost[]>(initialPosts);
  const [platformFilter, setPlatformFilter] = useState<string>("all");
  const [stageFilter, setStageFilter] = useState<string>("all");

  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState<SocialPlatform>("instagram");
  const [format, setFormat] = useState<SocialFormat>("reel");
  const [branch, setBranch] = useState("All Branches");
  const [stage, setStage] = useState<SocialProductionStage>("idea");
  const [language, setLanguage] = useState<MarketingLanguage>("ta");
  const [caption, setCaption] = useState("");
  const [hashtagsText, setHashtagsText] = useState("#KChinnadurai #KanchipuramSilk #TamilTextiles");
  const [scheduledFor, setScheduledFor] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [createLinkedTask, setCreateLinkedTask] = useState(true);
  const [saving, setSaving] = useState(false);

  const canCreate = userRole !== "managing_director";

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      if (platformFilter !== "all" && p.platform !== platformFilter) return false;
      if (stageFilter !== "all" && p.stage !== stageFilter) return false;
      return true;
    });
  }, [posts, platformFilter, stageFilter]);

  async function handleSavePost(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !canCreate) return;
    setSaving(true);
    try {
      const hashtags = hashtagsText
        .split(/[\s,]+/)
        .map((h) => h.trim())
        .filter(Boolean);
      const res = await fetch("/api/marketing/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          platform,
          format,
          branch,
          stage,
          language,
          caption: caption.trim(),
          hashtags,
          scheduled_for: scheduledFor || null,
          assigned_to: assignedTo || null,
          create_linked_task: createLinkedTask && Boolean(assignedTo),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to create social post");
      setPosts((prev) => [json.post, ...prev]);
      setTitle("");
      setCaption("");
      pushToast("Social post saved to Studio Calendar", {
        description:
          createLinkedTask && assignedTo
            ? "A linked production task was also created in Team Tasks."
            : undefined,
        variant: "success",
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to save", { variant: "error" });
    } finally {
      setSaving(false);
    }
  }

  async function advanceStage(post: MarketingSocialPost, nextStage: SocialProductionStage) {
    if (!canCreate) return;
    try {
      const res = await fetch("/api/marketing/social", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: post.id,
          title: post.title,
          platform: post.platform,
          format: post.format,
          branch: post.branch,
          stage: nextStage,
          caption: post.caption,
          hashtags: post.hashtags,
          language: post.language,
          scheduled_for: post.scheduled_for,
          assigned_to: post.assigned_to,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update stage");
      setPosts((prev) => prev.map((p) => (p.id === post.id ? json.post : p)));
      pushToast(`Moved "${post.title}" to ${nextStage}`, { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Update failed", { variant: "error" });
    }
  }

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} />

      <PageHeader
        eyebrow="Marketing Tools · Creative Production & Publishing"
        title="Social Media Studio"
        description="Plan, script, shoot, edit, approve, and schedule Instagram, Facebook, YouTube, and LinkedIn campaigns with Team Tasks sync."
      />

      <div className="flex items-start gap-2.5 rounded-[14px] border border-rule bg-panel/60 px-4 py-3 text-[12px] text-muted">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky" />
        <p>
          Where a social platform does not permit direct API publishing for a given format (such as private/collaborative Instagram Stories without OAuth publishing permissions), KC Workspace logs an honest manual publishing reminder instead of simulating success.
        </p>
      </div>

      {/* Multi-Platform Composer */}
      <SurfaceCard padding="none">
        <SectionHeader
          title="Multi-Platform Post Composer"
          subtitle="Idea -> Script -> Shoot -> Editing -> Design -> Review -> Approval -> Scheduled -> Published"
        />
        <form onSubmit={handleSavePost} className="space-y-3.5 p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="text-[12px] font-medium text-muted">Content Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Pongal Silk Saree Draping Reel"
                className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="text-[12px] font-medium text-muted">Platform</label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as SocialPlatform)}
                className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[13px] text-ink"
              >
                <option value="instagram">Instagram</option>
                <option value="facebook">Facebook Page</option>
                <option value="youtube">YouTube</option>
                <option value="linkedin">LinkedIn</option>
              </select>
            </div>
            <div>
              <label className="text-[12px] font-medium text-muted">Format</label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as SocialFormat)}
                className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[13px] text-ink"
              >
                <option value="reel">Reel / Short</option>
                <option value="video">Long Video</option>
                <option value="carousel">Carousel</option>
                <option value="image">Single Image</option>
                <option value="story">Story Reminder</option>
                <option value="text">Text Post</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="text-[12px] font-medium text-muted">Production Stage</label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value as SocialProductionStage)}
                className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[13px] text-ink capitalize"
              >
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[12px] font-medium text-muted">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as MarketingLanguage)}
                className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[13px] text-ink"
              >
                <option value="ta">Tamil</option>
                <option value="en">English</option>
                <option value="tanglish">Tanglish</option>
                <option value="hi">Hindi</option>
              </select>
            </div>
            <div>
              <label className="text-[12px] font-medium text-muted">Assign Creative Teammate</label>
              <select
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[13px] text-ink"
              >
                <option value="">Unassigned</option>
                {teamMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[12px] font-medium text-muted">Scheduled Date (IST)</label>
              <input
                type="datetime-local"
                value={scheduledFor}
                onChange={(e) => setScheduledFor(e.target.value)}
                className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[12.5px] text-ink"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-[12px] font-medium text-muted">Caption</label>
              <textarea
                rows={3}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Write Tamil or English caption + product CTA..."
                className="mt-1 w-full rounded-[10px] border border-rule bg-panel/60 p-3 text-[13px] text-ink outline-none focus:border-accent"
              />
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-[12px] font-medium text-muted">Hashtags</label>
                <input
                  value={hashtagsText}
                  onChange={(e) => setHashtagsText(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[12.5px] text-ink"
                />
              </div>
              <div>
                <label className="text-[12px] font-medium text-muted">Branch</label>
                <select
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-2.5 text-[13px] text-ink"
                >
                  <option value="All Branches">All Branches</option>
                  {branches.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-[12.5px] text-ink">
              <input
                type="checkbox"
                checked={createLinkedTask}
                onChange={(e) => setCreateLinkedTask(e.target.checked)}
                className="h-4 w-4 accent-accent"
              />
              Create linked Team Task for assigned videographer/editor
            </label>
            {canCreate && (
              <Button type="submit" variant="primary" size="md" disabled={saving}>
                <Plus className="h-4 w-4" />
                {saving ? "Saving Post..." : "Add to Content Calendar"}
              </Button>
            )}
          </div>
        </form>
      </SurfaceCard>

      {/* Content Calendar & Pipeline */}
      <SurfaceCard padding="none">
        <SectionHeader
          title="Content Pipeline & Calendar"
          subtitle={`${filteredPosts.length} posts in queue`}
          action={
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter platform"
                value={platformFilter}
                onChange={(e) => setPlatformFilter(e.target.value)}
                className="h-8 rounded-[8px] border border-rule bg-surface px-2.5 text-[12px] text-ink"
              >
                <option value="all">All Platforms</option>
                <option value="instagram">Instagram</option>
                <option value="facebook">Facebook</option>
                <option value="youtube">YouTube</option>
                <option value="linkedin">LinkedIn</option>
              </select>
              <select
                aria-label="Filter stage"
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
                className="h-8 rounded-[8px] border border-rule bg-surface px-2.5 text-[12px] text-ink capitalize"
              >
                <option value="all">All Stages</option>
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          }
        />
        {filteredPosts.length === 0 ? (
          <div className="p-5">
            <EmptyMarketingState
              icon={CalendarDays}
              title="Content calendar is empty"
              description="Add reels, shorts, carousels, or festival campaign visuals above to track shoot, editing, review, and publishing schedules."
            />
          </div>
        ) : (
          <div className="divide-y divide-rule">
            {filteredPosts.map((post) => (
              <div
                key={post.id}
                className="flex flex-col justify-between gap-3 px-5 py-3.5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Film className="h-3.5 w-3.5 text-accent" />
                    <p className="text-[13.5px] font-semibold text-ink">{post.title}</p>
                    <StatusPill status={post.stage} />
                    <span className="rounded-[6px] border border-rule bg-panel px-2 py-0.5 text-[11px] uppercase text-muted">
                      {post.platform} · {post.format}
                    </span>
                  </div>
                  <p className="line-clamp-1 text-[12px] text-muted">
                    {post.caption || "No caption drafted yet"}
                  </p>
                  <p className="text-[11px] text-subtle">
                    Owner: {post.assigned_to_name || "Unassigned"} · Branch: {post.branch} ·
                    Scheduled: {formatIstShort(post.scheduled_for)}
                  </p>
                </div>

                {canCreate && (
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label={`Change stage for ${post.title}`}
                      value={post.stage}
                      onChange={(e) =>
                        advanceStage(post, e.target.value as SocialProductionStage)
                      }
                      className="h-8 rounded-[8px] border border-rule bg-surface px-2.5 text-[12px] text-ink capitalize"
                    >
                      {STAGES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    {post.stage !== "approved" && post.stage !== "published" && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => advanceStage(post, "approved")}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald" />
                        Approve
                      </Button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>
    </PageTransition>
  );
}
