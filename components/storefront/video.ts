/* A video from YouTube or Vimeo, played in the store from its link (the «فيديو» / "Video" element). The merchant pastes
   the video's address; the store plays it in the site's own player (youtube-nocookie / Vimeo with do-not-track), so
   nothing is uploaded or kept by Bastah. Any other address is not a video the store can play: it shows nothing. */

export type VideoSource = { site: "youtube" | "vimeo"; id: string; hash?: string };

/** The video a link names, or null: youtube.com/watch?v=…, youtu.be/…, youtube.com/shorts/…, /embed/…, /live/…;
    vimeo.com/123 (and its private link vimeo.com/123/abc), player.vimeo.com/video/123 */
export function videoOf(link: unknown): VideoSource | null {
  if (typeof link !== "string") return null;
  const t = link.trim();
  if (!t || t.length > 300) return null;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^(www\.|m\.|music\.)/, "");
  const yt = (id: string | null | undefined) => (id && /^[\w-]{11}$/.test(id) ? { site: "youtube" as const, id } : null);
  if (host === "youtu.be") return yt(u.pathname.split("/")[1]);
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") return yt(u.searchParams.get("v"));
    const m = /^\/(?:shorts|embed|live|v)\/([\w-]{11})/.exec(u.pathname);
    return yt(m?.[1]);
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const m = /^\/(?:video\/)?(\d{5,12})(?:\/([\da-f]{6,20}))?\/?$/i.exec(u.pathname);
    if (!m) return null;
    const hash = m[2] ?? u.searchParams.get("h") ?? undefined;
    return { site: "vimeo", id: m[1], ...(hash && /^[\da-f]{6,20}$/i.test(hash) ? { hash } : {}) };
  }
  return null;
}

/** The player's address. `quiet`: plays by itself, muted, on a loop and without controls (like a moving picture);
    otherwise the visitor presses play and has the usual controls. */
export function videoEmbed(v: VideoSource, quiet: boolean): string {
  if (v.site === "youtube") {
    const p = new URLSearchParams({ rel: "0", playsinline: "1", modestbranding: "1" });
    if (quiet) {
      p.set("autoplay", "1");
      p.set("mute", "1");
      p.set("loop", "1");
      p.set("playlist", v.id);
      p.set("controls", "0");
    }
    return `https://www.youtube-nocookie.com/embed/${v.id}?${p}`;
  }
  const p = new URLSearchParams({ dnt: "1" });
  if (v.hash) p.set("h", v.hash);
  if (quiet) {
    p.set("background", "1");
    p.set("autoplay", "1");
    p.set("muted", "1");
    p.set("loop", "1");
  }
  return `https://player.vimeo.com/video/${v.id}?${p}`;
}
