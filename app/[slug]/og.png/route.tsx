import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { tooMany } from "@/server/auth";
import { publicStore } from "@/server/publicStore";
import { money, salePrice } from "@/components/safeOrder";
import { productInLang } from "@/components/productWords";
import { moneyText, currencyWord } from "@/components/moneyText";
import { SITE_HOST } from "@/components/siteAddress";
import { BASTAH_B, BASTAH_B_IN_ICON } from "@/components/bastahLogoArt";

/* A store's share card, 1200 x 630 (components/shareMeta.ts): what WhatsApp, Facebook or X show when someone shares the
   store (/<link>/og.png) or one of its products (/<link>/og.png?p=<id>). Drawn from what the store shows its visitors
   (server/publicStore.ts): its colour, logo, name and product pictures; a product's card shows that product and its price.
   A store that can't be visited (unknown, suspended, paused, not open yet) gets Bastah's own card.

   Two limits of the drawing engine (next/og) shape this file:
   - It does not lay out mixed right-to-left text: a run of Arabic words is drawn right, but "متجر Gifts 2026" comes out
     in the wrong order. So a line is cut into runs of one script each (bidiRuns), and the runs are placed by hand,
     right to left when the line starts in Arabic.
   - It can't read WebP pictures (the store's uploads are WebP): each picture is made a small JPEG first with sharp, the
     image library Next itself installs. If that fails, the card is drawn without that picture rather than not at all.
   The file name ends in .png so the site's "no caching for pages" rule (next.config.mjs) doesn't apply: crawlers and a
   CDN may keep a card for a day. Limited per visitor, as drawing one takes some work. */

export const dynamic = "force-dynamic";

const W = 1200;
const H = 630;
let fontData: Promise<Buffer> | null = null;
/* a failed read is not kept, so the cards draw again once the file is there (no restart needed) */
const font = () =>
  (fontData ??= readFile(path.join(process.cwd(), "public/og/readex-pro-bold.ttf")).catch((e) => {
    fontData = null;
    throw e;
  }));

const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
/** A line cut into runs of one script (Arabic, or anything else), in reading order, and whether it reads right to left */
function bidiRuns(text: string): { runs: { ar: boolean; words: string[] }[]; rtl: boolean } {
  const runs: { ar: boolean; words: string[] }[] = [];
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const ar = ARABIC.test(w);
    const last = runs[runs.length - 1];
    if (last && last.ar === ar) last.words.push(w);
    else runs.push({ ar, words: [w] });
  }
  return { runs, rtl: runs[0]?.ar ?? false };
}

/* The engine draws each word's letters correctly but puts words left to right, so every Arabic word is its own box and
   the boxes are ordered by hand; a run of other words (a name in English, a number) stays one box, read left to right. */
function Line({ text, size, color, width }: { text: string; size: number; color: string; width: number }) {
  const { runs, rtl } = bidiRuns(text);
  /* boxes in logical order for a right-to-left row, or in left-to-right order (Arabic runs turned round) for a left-to-right one */
  const boxes = runs.flatMap((r) => (r.ar ? (rtl ? r.words : [...r.words].reverse()) : [r.words.join(" ")]));
  return (
    <div style={{ display: "flex", flexDirection: rtl ? "row-reverse" : "row", flexWrap: "wrap", justifyContent: rtl ? "flex-start" : "flex-end", columnGap: size * 0.24, width, fontSize: size, color, lineHeight: 1.25 }}>
      {boxes.map((w, i) => (
        <span key={i}>{w}</span>
      ))}
    </div>
  );
}

/* a picture of the store (/media/<id>) as a small JPEG data address, or null */
async function picture(src: unknown, origin: string, size: number): Promise<string | null> {
  if (typeof src !== "string" || !src.startsWith("/media/")) return null;
  try {
    const res = await fetch(origin + src, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    const sharp = (await import("sharp")).default;
    const jpg = await sharp(bytes).rotate().resize(size, size, { fit: "cover" }).jpeg({ quality: 82 }).toBuffer();
    return `data:image/jpeg;base64,${jpg.toString("base64")}`;
  } catch {
    return null;
  }
}

const hex = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : "#ae72ff");
function shade(c: string, f: number): string {
  const n = parseInt(c.slice(1), 16);
  const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`;
}

async function bastahCard(origin: string) {
  const res = await fetch(`${origin}/opengraph-image.png`).catch(() => null);
  return new Response(res?.ok ? await res.arrayBuffer() : null, { status: res?.ok ? 200 : 404, headers: { "content-type": "image/png", "cache-control": "public, max-age=3600" } });
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  /* the server asks itself for pictures (as middleware.ts does for its pages): on the live server, its own port */
  const origin = process.env.NODE_ENV === "production" ? `http://127.0.0.1:${process.env.PORT || 3000}` : req.nextUrl.origin;
  if (tooMany(req, "share-card", 60, 10)) return new Response(null, { status: 429 });
  const store = await publicStore(slug).catch(() => null);
  if (!store || store.status !== "open") return bastahCard(origin);

  const color = hex(store.setup.color);
  const name = store.setup.name || store.setup.slug;
  const address = `${SITE_HOST}/${store.setup.slug}`;
  const p = req.nextUrl.searchParams.get("p");
  const saved = p ? store.products.find((x) => String(x.id) === p) : undefined;
  /* the shared page's language (app/[slug]/page.tsx names it, a one-language store's aside) */
  const l = req.nextUrl.searchParams.get("lang");
  /* the card's own words: a one-language store's language, else the shared page's (Arabic when none is named) */
  const en = (store.onlyLang ?? l) === "en";
  const product = saved && (l === "ar" || l === "en") ? productInLang(saved, l) : saved;
  const firstPic = (x: Record<string, unknown>) => (Array.isArray(x.images) ? x.images[0] : undefined);

  const [logo, ...pics] = await Promise.all([
    picture(store.setup.logo, origin, 160),
    ...(product
      ? [picture(firstPic(product), origin, 520)]
      : store.products.filter((x) => firstPic(x)).slice(0, 3).map((x) => picture(firstPic(x), origin, 340))),
  ]);
  const shown = pics.filter((x): x is string => !!x);
  const price = product ? salePrice(money(product.price), product.sale) ?? money(product.price) : null;
  /* a blank name can't happen (it falls back to the link name); if it ever did, Bastah's «ب» */
  const initial = Array.from(name.trim())[0] ?? "ب";

  /* ends in Bastah's Dark #1F0433 (a hex: the drawing engine can't read CSS variables) */
  const bg = `linear-gradient(135deg, ${shade(color, 0.42)} 0%, ${shade(color, 0.2)} 55%, #1f0433 100%)`;
  const tilt = [-8, 5, -2];
  const spot = [
    { left: 40, top: 110 },
    { left: 250, top: 60 },
    { left: 150, top: 280 },
  ];

  const card = (
    <div style={{ width: W, height: H, display: "flex", position: "relative", background: bg, fontFamily: "Readex", color: "#fff" }}>
      {/* soft light in the store's colour */}
      <div style={{ position: "absolute", right: -160, top: -200, width: 620, height: 620, borderRadius: 620, background: color, opacity: 0.45, filter: "blur(90px)", display: "flex" }} />
      {/* pictures: the product big, or up to three of the store's products as tilted photos */}
      <div style={{ position: "absolute", left: 0, top: 0, width: 600, height: H, display: "flex" }}>
        {product && shown[0] ? (
          <img src={shown[0]} width={430} height={430} style={{ position: "absolute", left: 70, top: 100, borderRadius: 36, border: "10px solid #fff", transform: "rotate(-4deg)", boxShadow: "0 30px 60px rgba(0,0,0,.5)" }} />
        ) : shown.length ? (
          shown.map((src, i) => (
            <img key={i} src={src} width={270} height={270} style={{ position: "absolute", ...spot[i], borderRadius: 26, border: "8px solid #fff", transform: `rotate(${tilt[i]}deg)`, boxShadow: "0 26px 50px rgba(0,0,0,.5)" }} />
          ))
        ) : (
          <div style={{ position: "absolute", left: 120, top: 135, width: 360, height: 360, borderRadius: 360, background: "rgba(255,255,255,.1)", border: "2px solid rgba(255,255,255,.25)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 190, color: "#fff" }}>
            {initial}
          </div>
        )}
      </div>
      {/* the words, on the right as the store reads */}
      <div style={{ position: "absolute", right: 70, top: 70, width: 520, display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
        {logo ? (
          <img src={logo} width={112} height={112} style={{ borderRadius: 28, border: "4px solid rgba(255,255,255,.9)", boxShadow: "0 14px 30px rgba(0,0,0,.4)" }} />
        ) : (
          <div style={{ width: 112, height: 112, borderRadius: 28, background: color, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 60, border: "4px solid rgba(255,255,255,.9)" }}>{initial}</div>
        )}
        <div style={{ display: "flex", marginTop: 34 }}>
          <Line text={product ? String(product.name ?? name) : name} size={(product ? String(product.name ?? "") : name).length > 22 ? 52 : 66} color="#fff" width={520} />
        </div>
        {product ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", marginTop: 22 }}>
            {price !== null && (
              <div style={{ display: "flex", flexDirection: en ? "row" : "row-reverse", gap: 14, alignItems: "baseline", fontSize: 54, color: "#dcc6ff" }}>
                <span>{moneyText(price)}</span>
                <span style={{ fontSize: 36 }}>{en ? currencyWord("en") : "دينار"}</span>
              </div>
            )}
            <div style={{ display: "flex", marginTop: 14 }}>
              <Line text={name} size={28} color="rgba(255,255,255,.75)" width={520} />
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", marginTop: 22 }}>
            <Line text={en ? "Shop our store now" : "تسوّق الآن من متجرنا"} size={32} color="rgba(255,255,255,.78)" width={520} />
          </div>
        )}
      </div>
      {/* the store's address and Bastah's mark */}
      <div style={{ position: "absolute", right: 70, bottom: 56, display: "flex", alignItems: "center", gap: 16 }}>
        <div style={{ display: "flex", padding: "12px 22px", borderRadius: 999, background: "rgba(255,255,255,.12)", border: "1px solid rgba(255,255,255,.25)", fontSize: 24, color: "#fff" }}>{address}</div>
        {/* Bastah's app icon, as public/brand/bastah-app-icon-lavender.svg draws it (the same gradient, corners and white
            B, from components/bastahLogoArt.ts). Hex values: the drawing engine can't read CSS variables. */}
        <svg viewBox="0 0 512 512" width="52" height="52">
          <defs>
            <linearGradient id="bastah-lavender" gradientUnits="userSpaceOnUse" x1="51.5" y1="-36.1" x2="460.5" y2="548.1">
              <stop offset="0" stopColor="#C9A6FF" />
              <stop offset="0.48" stopColor="#AE72FF" />
              <stop offset="1" stopColor="#8A4BEE" />
            </linearGradient>
          </defs>
          <rect width="512" height="512" rx="138.24" fill="url(#bastah-lavender)" />
          <g transform={BASTAH_B_IN_ICON}>
            <path d={BASTAH_B} fill="#FFFFFF" fillRule="evenodd" />
          </g>
        </svg>
      </div>
    </div>
  );

  try {
    const res = new ImageResponse(card, { width: W, height: H, fonts: [{ name: "Readex", data: await font(), weight: 700 }] });
    res.headers.set("cache-control", "public, max-age=3600, stale-while-revalidate=86400");
    return res;
  } catch (e) {
    console.error("[share card]", slug, (e as Error)?.message ?? e);
    return bastahCard(origin);
  }
}
