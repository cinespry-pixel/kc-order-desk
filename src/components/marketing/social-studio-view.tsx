"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock,
  Film,
  Image as ImageIcon,
  Info,
  LayoutDashboard,
  Plus,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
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
  MetricTile,
  PageHeader,
  PageTransition,
  SectionHeader,
  StudioTabs,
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

type SocialTab =
  | "calendar"
  | "overview"
  | "create"
  | "queue"
  | "media"
  | "approvals"
  | "ai_content"
  | "analytics"
  | "settings";

const HASHTAG_PRESETS = [
  "#KChinnadurai #KanchipuramSilk #TamilTextiles",
  "#SilkMarkCertified #BridalSilk #ChennaiShopping",
  "#FamilyCombo #TraditionalWear #HandloomSarees",
  "#ThanjavurBrassware #PongalCollections #SouthIndia",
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
  const [tab, setTab] = useState<SocialTab>("create");
  const [posts, setPosts] = useState<MarketingSocialPost[]>(initialPosts);
  const [platformFilter, setPlatformFilter] = useState<string>("all");
  const [stageFilter, setStageFilter] = useState<string>("all");
  const [calendarView, setCalendarView] = useState<"timeline" | "weekly" | "monthly">("timeline");

  const [title, setTitle] = useState("");
  const [platform, setPlatform] = useState<SocialPlatform>("instagram");
  const [format, setFormat] = useState<SocialFormat>("reel");
  const [branch, setBranch] = useState("All Branches");
  const [stage, setStage] = useState<SocialProductionStage>("idea");
  const [language, setLanguage] = useState<MarketingLanguage>("ta");
  const [caption, setCaption] = useState("");
  const [hashtagsText, setHashtagsText] = useState(HASHTAG_PRESETS[0]);
  const [scheduledFor, setScheduledFor] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [createLinkedTask, setCreateLinkedTask] = useState(true);
  const [saving, setSaving] = useState(false);

  // AI Content Studio state
  const [aiTopic, setAiTopic] = useState("Pure Kanchipuram Wedding Bridal Silk Collection");
  const [aiLang, setAiLang] = useState<"en" | "ta" | "tanglish">("tanglish");
  const [aiDraft, setAiDraft] = useState("");
  const [generatingAi, setGeneratingAi] = useState(false);

  const canCreate = userRole !== "managing_director";

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      if (platformFilter !== "all" && p.platform !== platformFilter) return false;
      if (stageFilter !== "all" && p.stage !== stageFilter) return false;
      return true;
    });
  }, [posts, platformFilter, stageFilter]);

  const queuePosts = useMemo(
    () => posts.filter((p) => p.stage === "scheduled" || p.stage === "published"),
    [posts]
  );

  const approvalPosts = useMemo(
    () => posts.filter((p) => p.stage === "review" || p.stage === "editing" || p.stage === "design"),
    [posts]
  );

  async function generateAiCopy() {
    if (!aiTopic.trim()) return;
    setGeneratingAi(true);
    try {
      const res = await fetch("/api/marketing/ai-architect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "social_copy",
          prompt: aiTopic.trim(),
          language: aiLang,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to generate copy");
      setAiDraft(json.text || "");
      pushToast(`Generated social copy via ${json.engine}`, { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "AI generation failed", {
        variant: "error",
      });
    } finally {
      setGeneratingAi(false);
    }
  }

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
        eyebrow="Marketing Channels · Creative Production & Omnichannel Publishing"
        title="Social Media Studio"
        description="Hootsuite & Buffer-class content calendar, multi-platform composer, approvals, AI Tamil/English reel scripts, and Team Tasks sync."
        actions={
          <Link href="/tasks">
            <Button variant="secondary" size="md">
              Linked Team Tasks
            </Button>
          </Link>
        }
      />

      <StudioTabs<SocialTab>
        layoutId="kc-social-studio-tab"
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: "create", label: "Create Post", icon: Plus },
          { id: "calendar", label: "Content Calendar", icon: CalendarDays, badge: posts.length },
          { id: "overview", label: "Overview", icon: LayoutDashboard },
          { id: "queue", label: "Publishing Queue", icon: Send, badge: queuePosts.length },
          { id: "approvals", label: "Approval Center", icon: ShieldCheck, badge: approvalPosts.length },
          { id: "media", label: "Media Library", icon: ImageIcon },
          { id: "ai_content", label: "AI Content Studio", icon: Sparkles },
          { id: "analytics", label: "Analytics", icon: BarChart3 },
          { id: "settings", label: "Settings", icon: Settings },
        ]}
      />

      <div className="flex items-start gap-2.5 rounded-[14px] border border-rule bg-panel/60 px-4 py-3 text-[13px] text-muted">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky" />
        <p>
          Where a social platform does not permit direct API publishing for a given format (such as private/collaborative Stories without OAuth publishing permissions), KC Workspace logs an honest manual publishing reminder instead of simulating success.
        </p>
      </div>

      {/* OVERVIEW */}
      {tab === "overview" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricTile
            label="Total Content Items"
            value={posts.length}
            sublabel="Across IG, FB, YouTube & LinkedIn"
            tone="accent"
            icon={Film}
          />
          <MetricTile
            label="In Production / Review"
            value={approvalPosts.length}
            sublabel="Shoot, Editing, Design & Review stages"
            tone="amber"
            icon={Clock}
          />
          <MetricTile
            label="Scheduled Posts"
            value={posts.filter((p) => p.stage === "scheduled").length}
            sublabel="Approved & queued for IST publishing"
            tone="steel"
            icon={CalendarDays}
          />
          <MetricTile
            label="Published"
            value={posts.filter((p) => p.stage === "published").length}
            sublabel="Completed live campaigns"
            tone="emerald"
            icon={CheckCircle2}
          />
        </div>
      )}

      {/* CREATE POST COMPOSER */}
      {tab === "create" && (
        <SurfaceCard padding="none">
          <SectionHeader
            title="Multi-Platform Post Composer"
            subtitle="Idea -> Script -> Shoot -> Editing -> Design -> Review -> Approval -> Scheduled -> Published"
          />
          <form onSubmit={handleSavePost} className="space-y-4 p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="text-[13px] font-medium text-muted">Content Title</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Pongal Silk Saree Draping Reel"
                  className="mt-1 h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px] text-ink outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="text-[13px] font-medium text-muted">Platform</label>
                <select
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value as SocialPlatform)}
                  className="mt-1 h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[14px] text-ink"
                >
                  <option value="instagram">Instagram</option>
                  <option value="facebook">Facebook Page</option>
                  <option value="youtube">YouTube</option>
                  <option value="linkedin">LinkedIn</option>
                </select>
              </div>
              <div>
                <label className="text-[13px] font-medium text-muted">Format</label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as SocialFormat)}
                  className="mt-1 h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[14px] text-ink"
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
                <label className="text-[13px] font-medium text-muted">Production Stage</label>
                <select
                  value={stage}
                  onChange={(e) => setStage(e.target.value as SocialProductionStage)}
                  className="mt-1 h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[14px] text-ink capitalize"
                >
                  {STAGES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[13px] font-medium text-muted">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as MarketingLanguage)}
                  className="mt-1 h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[14px] text-ink"
                >
                  <option value="ta">Tamil</option>
                  <option value="en">English</option>
                  <option value="tanglish">Tanglish</option>
                  <option value="hi">Hindi</option>
                </select>
              </div>
              <div>
                <label className="text-[13px] font-medium text-muted">Assign Creative Teammate</label>
                <select
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  className="mt-1 h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[14px] text-ink"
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
                <label className="text-[13px] font-medium text-muted">Scheduled Date (IST)</label>
                <input
                  type="datetime-local"
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                  className="mt-1 h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[13.5px] text-ink"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="text-[13px] font-medium text-muted">Caption</label>
                <textarea
                  rows={4}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Write Tamil or English caption + product CTA..."
                  className="mt-1 w-full rounded-[10px] border border-rule-strong bg-canvas p-3 text-[14px] text-ink outline-none focus:border-accent"
                />
              </div>
              <div className="space-y-3">
                <div>
                  <label className="text-[13px] font-medium text-muted">Hashtags</label>
                  <input
                    value={hashtagsText}
                    onChange={(e) => setHashtagsText(e.target.value)}
                    className="mt-1 h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13.5px] text-ink"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {HASHTAG_PRESETS.map((hp, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setHashtagsText(hp)}
                        className="rounded-[7px] border border-rule bg-panel px-2 py-0.5 text-[11.5px] text-muted hover:text-ink"
                      >
                        Preset #{idx + 1}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-[13px] font-medium text-muted">Branch</label>
                  <select
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    className="mt-1 h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[14px] text-ink"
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
              <label className="flex items-center gap-2 text-[13.5px] text-ink">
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
      )}

      {/* CALENDAR VIEW */}
      {(tab === "calendar" || tab === "queue" || tab === "approvals") && (
        <SurfaceCard padding="none">
          <SectionHeader
            title={
              tab === "approvals"
                ? "Approval Center"
                : tab === "queue"
                  ? "Publishing Queue"
                  : "Content Pipeline & Calendar"
            }
            subtitle={`${filteredPosts.length} posts in studio`}
            action={
              <div className="flex flex-wrap gap-2">
                {tab === "calendar" && (
                  <div className="flex rounded-[8px] border border-rule bg-panel p-0.5">
                    {(["timeline", "weekly", "monthly"] as const).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setCalendarView(v)}
                        className={`rounded-[6px] px-2.5 py-1 text-[12px] font-medium capitalize ${
                          calendarView === v ? "bg-surface text-ink shadow-sm" : "text-muted"
                        }`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                )}
                <select
                  aria-label="Filter platform"
                  value={platformFilter}
                  onChange={(e) => setPlatformFilter(e.target.value)}
                  className="h-9 rounded-[8px] border border-rule bg-surface px-2.5 text-[13px] text-ink"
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
                  className="h-9 rounded-[8px] border border-rule bg-surface px-2.5 text-[13px] text-ink capitalize"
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
          {(() => {
            const list =
              tab === "approvals"
                ? approvalPosts
                : tab === "queue"
                  ? queuePosts
                  : filteredPosts;

            if (list.length === 0) {
              return (
                <div className="p-6">
                  <EmptyMarketingState
                    icon={CalendarDays}
                    title="No posts match this view yet"
                    description="Create reels, shorts, carousels, or festival campaign visuals in Create Post to populate this queue."
                  />
                </div>
              );
            }

            return (
              <div className="divide-y divide-rule">
                {list.map((post) => (
                  <div
                    key={post.id}
                    className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Film className="h-4 w-4 text-accent" />
                        <p className="text-[14.5px] font-semibold text-ink">{post.title}</p>
                        <StatusPill status={post.stage} />
                        <span className="rounded-[6px] border border-rule bg-panel px-2 py-0.5 text-[11.5px] uppercase text-muted">
                          {post.platform} · {post.format}
                        </span>
                      </div>
                      <p className="line-clamp-1 text-[13px] text-muted">
                        {post.caption || "No caption drafted yet"}
                      </p>
                      <p className="text-[12px] text-subtle">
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
                          className="h-9 rounded-[8px] border border-rule bg-surface px-2.5 text-[13px] text-ink capitalize"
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
            );
          })()}
        </SurfaceCard>
      )}

      {/* MEDIA LIBRARY */}
      {tab === "media" && (
        <SurfaceCard padding="md" className="space-y-3">
          <SectionHeader
            title="Hashtag & Reference Media Library"
            subtitle="Shared creative references & approved brand hashtags"
            className="-mx-5 -mt-5 mb-2"
          />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {HASHTAG_PRESETS.map((hp, i) => (
              <div key={i} className="rounded-[12px] border border-rule bg-canvas p-3.5">
                <div className="text-[13px] font-semibold text-ink">Hashtag Set #{i + 1}</div>
                <p className="mt-1 text-[13px] text-muted">{hp}</p>
              </div>
            ))}
          </div>
        </SurfaceCard>
      )}

      {/* AI CONTENT STUDIO */}
      {tab === "ai_content" && (
        <SurfaceCard padding="md" className="space-y-4">
          <SectionHeader
            title="AI Content Studio (Tamil, Tanglish & English)"
            subtitle="Generate Reel hooks, 15-sec shoot scripts, captions & hashtags via KC Gemini Engine"
            className="-mx-5 -mt-5 mb-2"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              value={aiTopic}
              onChange={(e) => setAiTopic(e.target.value)}
              placeholder="Topic or collection (e.g. Aadi Silk Sale)"
              className="h-10 sm:col-span-2 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
            />
            <select
              value={aiLang}
              onChange={(e) => setAiLang(e.target.value as "en" | "ta" | "tanglish")}
              className="h-10 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[14px]"
            >
              <option value="tanglish">Tanglish</option>
              <option value="ta">Tamil Script</option>
              <option value="en">English</option>
            </select>
          </div>
          <Button
            variant="primary"
            size="md"
            disabled={generatingAi}
            onClick={generateAiCopy}
          >
            <Sparkles className="h-4 w-4" />
            {generatingAi ? "Generating Script..." : "Generate Reel Hook & Caption"}
          </Button>
          {aiDraft && (
            <div className="space-y-3 rounded-[12px] border border-rule bg-panel/60 p-4">
              <pre className="whitespace-pre-wrap font-sans text-[14px] leading-relaxed text-ink">
                {aiDraft}
              </pre>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setCaption(aiDraft);
                  setTab("create");
                }}
              >
                Use in Post Composer
              </Button>
            </div>
          )}
        </SurfaceCard>
      )}

      {/* ANALYTICS & SETTINGS */}
      {tab === "analytics" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <MetricTile
            label="Instagram Posts / Reels"
            value={posts.filter((p) => p.platform === "instagram").length}
            tone="accent"
          />
          <MetricTile
            label="Facebook & YouTube"
            value={posts.filter((p) => p.platform === "facebook" || p.platform === "youtube").length}
            tone="steel"
          />
          <MetricTile
            label="Published Share"
            value={
              posts.length > 0
                ? `${Math.round((posts.filter((p) => p.stage === "published").length / posts.length) * 100)}%`
                : "0%"
            }
            tone="emerald"
          />
        </div>
      )}

      {tab === "settings" && (
        <SurfaceCard padding="md" className="space-y-3">
          <p className="text-[14px] text-muted">
            Connect Instagram Graph, Facebook Pages, YouTube Data API v3, and LinkedIn Publishing adapters in Integrations &amp; Settings.
          </p>
          <Link href="/marketing/settings">
            <Button variant="primary" size="md">
              Open Channel Integrations
            </Button>
          </Link>
        </SurfaceCard>
      )}
    </PageTransition>
  );
}
