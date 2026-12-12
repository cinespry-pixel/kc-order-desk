export interface InstagramLiveFetchResult {
  ok: boolean;
  source: "graph_api" | "public_profile" | "none";
  username?: string;
  display_name?: string | null;
  profile_picture_url?: string | null;
  followers_count?: number;
  follows_count?: number | null;
  media_count?: number | null;
  error?: string;
}

export async function fetchInstagramLiveStats(opts: {
  username?: string;
  igUserId?: string;
  accessToken?: string;
}): Promise<InstagramLiveFetchResult> {
  const handle = (opts.username || "").replace(/^@/, "").trim();
  const igUserId = (opts.igUserId || "").trim();
  const accessToken = (opts.accessToken || "").trim();

  // 1. Official Instagram Graph API (Business/Creator account linked with Meta token)
  if (igUserId && accessToken) {
    try {
      const url = new URL(`https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId)}`);
      url.searchParams.set(
        "fields",
        "followers_count,follows_count,media_count,username,name,profile_picture_url"
      );
      url.searchParams.set("access_token", accessToken);

      const res = await fetch(url.toString(), {
        cache: "no-store",
        signal: AbortSignal.timeout(6000),
      });
      const json = (await res.json().catch(() => ({}))) as {
        followers_count?: number;
        follows_count?: number;
        media_count?: number;
        username?: string;
        name?: string;
        profile_picture_url?: string;
        error?: { message?: string };
      };
      if (res.ok && typeof json.followers_count === "number") {
        return {
          ok: true,
          source: "graph_api",
          username: json.username || handle,
          display_name: json.name || null,
          profile_picture_url: json.profile_picture_url || null,
          followers_count: json.followers_count,
          follows_count: typeof json.follows_count === "number" ? json.follows_count : null,
          media_count: typeof json.media_count === "number" ? json.media_count : null,
        };
      }
      return {
        ok: false,
        source: "graph_api",
        error: json.error?.message || `Instagram Graph API HTTP ${res.status}`,
      };
    } catch (err) {
      return {
        ok: false,
        source: "graph_api",
        error: err instanceof Error ? err.message : "Graph API request failed",
      };
    }
  }

  // 2. Public Instagram web profile lookup (best-effort when no Graph token is configured)
  if (handle) {
    try {
      const res = await fetch(
        `https://www.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(
          handle
        )}`,
        {
          headers: {
            "x-ig-app-id": "936619743392459",
            Accept: "application/json",
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          },
          cache: "no-store",
          signal: AbortSignal.timeout(5000),
        }
      );
      if (res.ok) {
        const json = (await res.json().catch(() => ({}))) as {
          data?: {
            user?: {
              username?: string;
              full_name?: string;
              profile_pic_url?: string;
              edge_followed_by?: { count?: number };
              edge_follow?: { count?: number };
              edge_owner_to_timeline_media?: { count?: number };
            };
          };
        };
        const u = json?.data?.user;
        if (u && typeof u.edge_followed_by?.count === "number") {
          return {
            ok: true,
            source: "public_profile",
            username: u.username || handle,
            display_name: u.full_name || null,
            profile_picture_url: u.profile_pic_url || null,
            followers_count: u.edge_followed_by.count,
            follows_count:
              typeof u.edge_follow?.count === "number" ? u.edge_follow.count : null,
            media_count:
              typeof u.edge_owner_to_timeline_media?.count === "number"
                ? u.edge_owner_to_timeline_media.count
                : null,
          };
        }
      }
      return {
        ok: false,
        source: "public_profile",
        error:
          "Instagram rate-limited unauthenticated cloud lookup. Add your IG Business Account ID & Meta Token (or update verified baseline).",
      };
    } catch {
      return {
        ok: false,
        source: "public_profile",
        error:
          "Could not reach public Instagram endpoint. Configure IG User ID & Access Token for official live sync.",
      };
    }
  }

  return { ok: false, source: "none", error: "Instagram username not configured" };
}
