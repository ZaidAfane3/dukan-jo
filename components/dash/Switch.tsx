"use client";

/* The dashboard's on/off switch, rebuilt from the redesign mock-up (wip/glass-switch.js). Look and motion adapted from
   Liquid Glass UI's Switch (https://liquidglass.onemorethink.dev/docs/switch), MIT License, Copyright (c) 2026 Bilal
   Abdullah Gürşen: full text in licenses/liquidglass-LICENSE.txt.
   At rest it is pure CSS (components/dash/glass.css): a 46 × 22 track and a white pill knob. While it is pressed or moving
   a small 2D canvas (no WebGL) is laid over it and draws the original's lens shader in software: the knob swells into
   a clear lens (1.4 ×) that bends the track and the card under it, then settles back into the frosted pill. The track's
   Lavender fades in with the knob's position. The knob can be dragged or flicked; a tap toggles it as a click does. The
   canvas is only there while it moves, so a page full of switches costs nothing at rest. */

import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import "./glass.css";

export type SwitchProps = {
  checked?: boolean;
  defaultChecked?: boolean;
  /** the new value */
  onCheckedChange?: (checked: boolean) => void;
  /** or the native change event, as an <input type="checkbox"> gives it */
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  disabled?: boolean;
  name?: string;
  value?: string;
  id?: string;
  /** md 46 × 22 (everywhere), lg 50 × 24 (the account page) */
  size?: "md" | "lg";
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  title?: string;
  /** on the outer element: the label when there are words, else the track */
  className?: string;
  /** the words beside the switch; the whole row then toggles it */
  children?: React.ReactNode;
};

/* ---------- the original's numbers (design units: a 60-unit-tall track) ---------- */
/* The knob is a 72 × 51 pill (the original's 81 narrowed so the switch keeps its 16 px of travel at 46 px wide) */
const TH = 60, KW = 72, KH = 51, PAD = (TH - KH) / 2;
const LENS = 1.4; /* the travelling / pressed lens against the resting knob */
const MX = 20, MT = 12, MB = 40; /* canvas margins around the track: room for the swollen lens and its shadow */
const FLICK = { speed: 0.11, window: 80 };
const POS = { omega: 15, zeta: 0.7 }, DRAG = { omega: 40, zeta: 1 }, PRESS = { omega: 16, zeta: 0.6 };
const OPT = { refraction: 26, restRefraction: 6, bevelWidth: 62, rim: 0.55, topRefl: 0.3, inner: 0.1, caustic: 0.08, disp: 0.12, shOp: 0.12, shSoft: 34, shOff: 22 };
const K = (KH * LENS) / 120;
const FROST_C = [1, 1, 1], FROST_E = [0.910, 0.894, 0.922]; /* the frosted pill: white centre, Silver (--silver) edge */
const REST_SH = 0.07; /* the resting pill's own soft shadow (matches the CSS knob) */

type Spring = { x: number; v: number };
type RGBA = [number, number, number, number];
type Live = {
  cv: HTMLCanvasElement; ctx: CanvasRenderingContext2D; img: ImageData;
  unit: number; s: number; tw: number; travel: number; rtl: boolean;
  off: RGBA; acc: RGBA; surf: RGBA;
  pos: Spring; press: Spring; pressed: boolean; dragPos: number | null;
};

const sat = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (e0: number, e1: number, x: number) => {
  const t = sat((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
/** one step of a damped spring toward target (the original's physics.ts stepSpring); false once settled */
function spring(s: Spring, target: number, omega: number, zeta: number, dt: number) {
  const d = s.x - target;
  if (zeta > 0.9995) {
    const b = s.v + omega * d, e = Math.exp(-omega * dt);
    s.x = target + (d + b * dt) * e;
    s.v = (s.v - omega * b * dt) * e;
  } else {
    const wd = omega * Math.sqrt(1 - zeta * zeta), b2 = (s.v + zeta * omega * d) / wd, c = Math.cos(wd * dt), sn = Math.sin(wd * dt);
    const e = Math.exp(-zeta * omega * dt), x = (d * c + b2 * sn) * e;
    s.x = target + x;
    s.v = e * wd * (b2 * c - d * sn) - zeta * omega * x;
  }
  const done = Math.abs(s.x - target) < 5e-4 * Math.max(1, Math.abs(target)) && Math.abs(s.v) < 0.005;
  if (done) {
    s.x = target;
    s.v = 0;
  }
  return !done;
}
/** signed distance to a rounded box centred at 0 (half sizes hx, hy, corner r) */
function sd(x: number, y: number, hx: number, hy: number, r: number) {
  const qx = Math.abs(x) - hx + r, qy = Math.abs(y) - hy + r;
  const ox = qx > 0 ? qx : 0, oy = qy > 0 ? qy : 0;
  return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - r;
}
let pc2d: CanvasRenderingContext2D | null = null;
/** any CSS colour as 0-1 channels (the canvas parses it for us) */
function rgb(str: string): RGBA {
  if (!pc2d) pc2d = document.createElement("canvas").getContext("2d");
  if (!pc2d) return [0, 0, 0, 1];
  pc2d.fillStyle = "#000";
  pc2d.fillStyle = (str || "").trim() || "#000";
  const v = String(pc2d.fillStyle);
  if (v.charAt(0) === "#") return [parseInt(v.slice(1, 3), 16) / 255, parseInt(v.slice(3, 5), 16) / 255, parseInt(v.slice(5, 7), 16) / 255, 1];
  const m = v.match(/[\d.]+/g) || ["0", "0", "0", "1"];
  return [+m[0] / 255, +m[1] / 255, +m[2] / 255, m[3] == null ? 1 : +m[3]];
}
/** the colour of the card under the switch, which the lens bends along with the track */
function surfaceOf(el: HTMLElement): RGBA {
  for (let n = el.parentElement; n && n !== document.documentElement; n = n.parentElement) {
    const c = rgb(getComputedStyle(n).backgroundColor);
    if (c[3] > 0.5) return c;
  }
  return rgb(getComputedStyle(document.body).backgroundColor);
}

/* ---------- the glass, drawn per pixel (a software port of the original's lens shader, as the mock-up does) ---------- */
function draw(st: Live) {
  const W2 = st.cv.width, H2 = st.cv.height, s = st.s, d = st.img.data;
  const px = 1 / s; /* design units per device pixel */
  const press = st.press.x, p = Math.max(-0.12, Math.min(1.15, press)), pc = sat(press), clear = pc, frost = 1 - pc;
  const hx = lerp(KW / 2, (KW * LENS) / 2, p), hy = lerp(KH / 2, (KH * LENS) / 2, p);
  const r = Math.min(lerp(KH / 2, 999, pc), Math.min(hx, hy) - 1);
  const bevel = Math.max(lerp(KH * 0.42, OPT.bevelWidth * K, pc), 2);
  const refract = lerp(OPT.restRefraction * K, OPT.refraction, pc) * lerp(0.06, 1, clear);
  const disp = OPT.disp * clear * 0.35, rim = OPT.rim * lerp(0.04, 1, clear), caustic = OPT.caustic * clear;
  const inner = OPT.inner * clear, topRefl = OPT.topRefl * clear;
  const shOp = OPT.shOp * lerp(0.55, 1, pc) * clear + REST_SH * frost;
  const shSoft = OPT.shSoft * K * lerp(0.6, 1, pc), shOff = OPT.shOff * K * lerp(0.5, 1, pc);
  const fill = sat(st.pos.x);
  const tc = [lerp(st.off[0], st.acc[0], fill), lerp(st.off[1], st.acc[1], fill), lerp(st.off[2], st.acc[2], fill)];
  const sf = st.surf, acc = st.acc;
  const thx = st.tw / 2, tcx = MX + thx, tcy = MT + TH / 2;
  const kx = PAD + KW / 2 + st.pos.x * st.travel;
  const cx = st.rtl ? MX + st.tw - kx : MX + kx, cy = tcy;
  const rimW = Math.max(px * 1.1, 1), aa = px;
  /* the lens's box (with its shadow) in device pixels: everything else is only the track */
  const spread = shOp > 0 ? shSoft * 1.5 + 2 : 2;
  const gx0 = Math.max(0, Math.floor((cx - hx - spread) * s)), gx1 = Math.min(W2, Math.ceil((cx + hx + spread) * s));
  const gy0 = Math.max(0, Math.floor((cy - hy - 2) * s)), gy1 = Math.min(H2, Math.ceil((cy + hy + shOff * 1.6 + shSoft * 1.5) * s));
  const cwU = W2 / s, chU = H2 / s;

  const trackCov = (x: number, y: number) => sat(0.5 - sd(x - tcx, y - tcy, thx, TH / 2, TH / 2) * s);
  const smp = [0, 0, 0];
  const back = (x: number, y: number, ch: number) => {
    smp[ch] = lerp(sf[ch], tc[ch], trackCov(x, y));
  };

  for (let j = 0; j < H2; j++) {
    const y = (j + 0.5) / s;
    for (let i = 0; i < W2; i++) {
      const x = (i + 0.5) / s, o = (j * W2 + i) * 4;
      const cov = trackCov(x, y);
      let R = tc[0] * cov, G = tc[1] * cov, B = tc[2] * cov, A = cov; /* the backdrop, premultiplied */
      if (i >= gx0 && i < gx1 && j >= gy0 && j < gy1) {
        const lx = x - cx, ly = y - cy, dist = sd(lx, ly, hx, hy, r);
        /* the drop shadow under the lens */
        if (shOp > 0 && dist > -4) {
          const dn = sd(lx, ly - shOff, hx, hy, r), df = sd(lx, ly - shOff * 1.6, hx, hy, r);
          const sh = ((1 - smooth(-6, shSoft, dn)) * shOp + (1 - smooth(-10, shSoft * 1.5, df)) * shOp) * (smooth(-0.1, 0.9, ly / hy) * 0.92 + 0.08);
          const edgeFade = smooth(0, 10, Math.min(x, y, cwU - x, chU - y));
          const sx = Math.min(Math.max(sh, 0), 0.85) * smooth(-4, 14, dist) * edgeFade;
          const keep = Math.pow(sat(1 - sx), 0.4545);
          R *= keep; G *= keep; B *= keep; A = A + (1 - A) * (1 - keep);
        }
        if (dist < aa) {
          const t = sat(-dist / bevel), h = Math.sqrt(1 - Math.pow(1 - Math.pow(t, 0.7142857), 2)), depth = sat(1 - h);
          const edge = smooth(bevel * 0.35, 0, -dist);
          let gx = sd(lx + 1.25, ly, hx, hy, r) - dist, gy = sd(lx, ly + 1.25, hx, hy, r) - dist;
          const gl = Math.sqrt(gx * gx + gy * gy) || 1;
          gx /= gl; gy /= gl;
          const k = -refract * Math.pow(edge, 1.6), rx = gx * k, ry = gy * k;
          /* refraction, with a little colour dispersion */
          back(x + rx * (1 + disp), y + ry * (1 + disp), 0);
          back(x + rx, y + ry, 1);
          back(x + rx * (1 - disp), y + ry * (1 - disp), 2);
          let gr = smp[0], gg = smp[1], gb = smp[2];
          /* the top reflection */
          const nx = lx / hx, tr = smooth(0.75, -0.05, ly / hy) * (nx * -0.12 + 1) * topRefl * 0.6 + 0.02;
          gr *= Math.pow(sat(1 - tr), 0.4545); gg *= Math.pow(sat(1 - tr), 0.4545); gb *= Math.pow(sat(1 - tr * 0.72), 0.4545);
          /* the frosted resting state */
          if (frost > 0) {
            const dp = Math.pow(depth, 1.6);
            gr = lerp(gr, lerp(FROST_C[0], FROST_E[0], dp), frost);
            gg = lerp(gg, lerp(FROST_C[1], FROST_E[1], dp), frost);
            gb = lerp(gb, lerp(FROST_C[2], FROST_E[2], dp), frost);
          }
          const up = sat(-gy), left = sat(-gx), right = sat(gx), down = sat(gy);
          /* inner shading */
          if (inner > 0) {
            let m = Math.pow(sat(1 - smooth(bevel * -0.19, bevel * -0.024, dist) * (up + left * 0.6 + right * 0.3 + down * 0.15) * inner * 2.2), 0.4545);
            m *= Math.pow(sat(1 - smooth(bevel * -0.73, bevel * -0.13, dist) * left * inner * 2), 0.4545);
            const q = (dist + bevel * 0.45) / (bevel * 0.26);
            m *= Math.pow(sat(1 - Math.exp(-q * q) * (right * 0.9 + up * 0.5 + left * 0.4 + down * 0.3) * inner * 1.5), 0.4545);
            gr *= m; gg *= m; gb *= m;
          }
          /* the rim light: white, a touch of Lavender on the lower left, and a bounce of the accent colour (the original's is blue) */
          const warm = smooth(0.1, -0.5, nx), md = down * 0.6;
          let cr = lerp(1, lerp(0.96, 1.0, warm), md), cg = lerp(1, lerp(0.95, 0.9, warm), md), cb = lerp(1, lerp(0.94, 1.1, warm), md);
          const lb = left * 0.85;
          cr = lerp(cr, acc[0] * 1.25, lb); cg = lerp(cg, acc[1] * 1.25, lb); cb = lerp(cb, acc[2] * 1.25, lb);
          const rimA = smooth(rimW * 1.6, 0, Math.abs(dist + rimW * 1.8)) * (right * right * Math.exp(-(ly / 30) * (ly / 30)) * 0.9 + down * down * 0.2 + left * left * 0.55) * rim;
          gr += cr * rimA; gg += cg * rimA; gb += cb * rimA;
          /* the caustic */
          const ca = smooth(0.72, 0.98, depth) * down * caustic;
          gr += ca; gg += 0.92 * ca; gb += 0.86 * ca;
          const mask = smooth(aa, -aa, dist);
          R = lerp(R, sat(gr), mask); G = lerp(G, sat(gg), mask); B = lerp(B, sat(gb), mask); A = lerp(A, 1, mask);
        }
      }
      if (A > 0.0005) {
        d[o] = (R / A) * 255; d[o + 1] = (G / A) * 255; d[o + 2] = (B / A) * 255; d[o + 3] = A * 255;
      } else d[o + 3] = 0;
    }
  }
  st.ctx.putImageData(st.img, 0, 0);
}

const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** A drop-in on/off switch with the Liquid Glass look and motion. Inside is a real `<input type="checkbox"
    role="switch">` laid invisibly over the track, so forms, focus, Space and screen readers work as before. The ref is
    that input. Controlled (`checked`) or not (`defaultChecked`). */
export const Switch = forwardRef<HTMLInputElement, SwitchProps>(function Switch(
  { checked, defaultChecked = false, onCheckedChange, onChange, disabled = false, name, value, id, size = "md", className = "", title, children, ...aria },
  ref,
) {
  const [own, setOwn] = useState(defaultChecked);
  const on = checked ?? own;
  const onRef = useRef(on);
  onRef.current = on;

  const track = useRef<HTMLSpanElement>(null);
  const host = useRef<HTMLSpanElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => input.current as HTMLInputElement);

  const live = useRef<Live | null>(null);
  const raf = useRef(0);
  const last = useRef(0);
  /* the drag in progress, and the click a drag swallows (it ended where it began) or must make (no click came) */
  const drag = useRef<{ id: number; startX: number; startPos: number; moved: boolean; trail: { x: number; t: number }[] } | null>(null);
  const swallow = useRef(false);
  const clicked = useRef(false);

  const unmount = useCallback(() => {
    const st = live.current;
    live.current = null;
    if (st?.cv.parentNode) st.cv.parentNode.removeChild(st.cv);
    track.current?.classList.remove("dk-gs-live");
  }, []);

  /* lays the canvas over the track, starting from `fromOn` (the state before a change) */
  const mount = useCallback((fromOn?: boolean): Live | null => {
    if (live.current) return live.current;
    const el = track.current, box = host.current;
    if (!el || !box) return null;
    const h = el.offsetHeight, w = el.offsetWidth;
    if (!h || !w) return null;
    const cs = getComputedStyle(el), unit = h / TH, tw = w / unit, dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cv = document.createElement("canvas");
    cv.className = "dk-gs-cv";
    cv.setAttribute("aria-hidden", "true");
    const cwU = tw + MX * 2, chU = TH + MT + MB;
    cv.width = Math.round(cwU * unit * dpr);
    cv.height = Math.round(chU * unit * dpr);
    cv.style.cssText = `left:${-MX * unit}px;top:${-MT * unit}px;width:${cwU * unit}px;height:${chU * unit}px`;
    const ctx = cv.getContext("2d");
    if (!ctx) return null;
    const start = fromOn ?? onRef.current;
    const st: Live = {
      cv, ctx, img: ctx.createImageData(cv.width, cv.height),
      unit, s: cv.width / cwU, tw, travel: tw - KW - PAD * 2, rtl: cs.direction === "rtl",
      off: rgb(cs.getPropertyValue("--dk-gs-off")), acc: rgb(cs.getPropertyValue("--dk-gs-on")), surf: surfaceOf(el),
      pos: { x: start ? 1 : 0, v: 0 }, press: { x: 0, v: 0 }, pressed: false, dragPos: null,
    };
    box.appendChild(cv);
    el.classList.add("dk-gs-live");
    live.current = st;
    return st;
  }, []);

  const frame = useCallback((t: number) => {
    const dt = last.current ? Math.min((t - last.current) / 1000, 1 / 30) : 1 / 60;
    last.current = t;
    raf.current = 0;
    const st = live.current;
    if (!st) return;
    if (!track.current?.isConnected) return unmount();
    const target = st.dragPos ?? (onRef.current ? 1 : 0);
    /* the lens swells while the knob crosses the track, not only while held */
    const travelling = st.dragPos == null && Math.abs(st.pos.x - target) > 0.08;
    const a = st.dragPos != null ? spring(st.pos, target, DRAG.omega, DRAG.zeta, dt) : spring(st.pos, target, POS.omega, POS.zeta, dt);
    const b = spring(st.press, st.pressed || travelling ? 1 : 0, PRESS.omega, PRESS.zeta, dt);
    if (!a && !b && !st.pressed && st.dragPos == null) return unmount();
    draw(st);
    raf.current = requestAnimationFrame(frame);
  }, [unmount]);

  const kick = useCallback(() => {
    if (!raf.current) {
      last.current = 0;
      raf.current = requestAnimationFrame(frame);
    }
  }, [frame]);

  useEffect(() => () => {
    cancelAnimationFrame(raf.current);
    raf.current = 0;
    unmount();
  }, [unmount]);

  /* any change of state (a click, the keyboard, the page setting it) moves from the old state on the springs */
  const prev = useRef(on);
  useLayoutEffect(() => {
    if (prev.current === on) return;
    const was = prev.current;
    prev.current = on;
    if (reducedMotion()) return;
    const st = live.current ?? mount(was);
    if (!st) return;
    draw(st);
    kick();
  }, [on, mount, kick]);

  /* A drag that ends where it began must not toggle: its click is stopped here, on the input itself, before React's
     own listener (at the root) turns it into a change. Stopping the click also puts the box back as it was. */
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    const onClick = (e: MouseEvent) => {
      clicked.current = true;
      if (swallow.current) {
        swallow.current = false;
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    };
    el.addEventListener("click", onClick);
    return () => el.removeEventListener("click", onClick);
  }, []);

  const onPointerDown = (e: React.PointerEvent<HTMLInputElement>) => {
    if (e.button !== 0 || drag.current || disabled || reducedMotion()) return;
    const st = mount();
    if (!st) return;
    st.pressed = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* fine without */
    }
    drag.current = { id: e.pointerId, startX: e.clientX, startPos: onRef.current ? 1 : 0, moved: false, trail: [{ x: e.clientX, t: e.timeStamp }] };
    draw(st);
    kick();
  };
  const onPointerMove = (e: React.PointerEvent<HTMLInputElement>) => {
    const d = drag.current, st = live.current;
    if (!d || !st || e.pointerId !== d.id) return;
    d.trail.push({ x: e.clientX, t: e.timeStamp });
    while (d.trail.length > 2 && e.timeStamp - d.trail[0].t > FLICK.window) d.trail.shift();
    const dx = (e.clientX - d.startX) * (st.rtl ? -1 : 1);
    if (!d.moved && Math.abs(dx) < 3) return;
    d.moved = true;
    st.dragPos = sat(d.startPos + dx / (st.travel * st.unit));
    kick();
  };
  const release = (e: React.PointerEvent<HTMLInputElement>) => {
    const d = drag.current, st = live.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    if (!st) return;
    st.pressed = false;
    kick();
    if (e.type === "pointercancel") {
      st.dragPos = null;
      return;
    }
    if (!d.moved) return; /* a tap: the click that follows toggles it */
    /* a flick decides by its speed, a slow drag by which half the knob was let go in */
    const first = d.trail[0], span = e.timeStamp - first.t;
    const speed = span > 0 && span <= FLICK.window * 2 ? ((e.clientX - first.x) * (st.rtl ? -1 : 1)) / span : 0;
    const next = Math.abs(speed) >= FLICK.speed ? speed > 0 : (st.dragPos || 0) > 0.5;
    st.dragPos = null;
    const el = input.current;
    if (next === onRef.current) {
      swallow.current = true;
      setTimeout(() => (swallow.current = false), 0);
      return;
    }
    /* it should toggle: the click that follows does it; if none comes (the pointer left the page), click it */
    clicked.current = false;
    setTimeout(() => {
      if (!clicked.current && el?.isConnected && onRef.current !== next) el.click();
    }, 0);
  };

  const sw = (
    <span ref={track} className={`dk-gs${size === "lg" ? " dk-gs--lg" : ""}${children ? "" : ` ${className}`}`} data-on={on ? "" : undefined} data-disabled={disabled ? "" : undefined} title={children ? undefined : title}>
      <input
        ref={input}
        type="checkbox"
        role="switch"
        className="dk-gs-in"
        id={id}
        name={name}
        value={value}
        disabled={disabled}
        checked={on}
        aria-checked={on}
        onChange={(e) => {
          if (checked === undefined) setOwn(e.target.checked);
          onChange?.(e);
          onCheckedChange?.(e.target.checked);
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
        {...aria}
      />
      {/* the canvas goes in here while it moves; React never draws anything inside */}
      <span ref={host} aria-hidden="true" />
    </span>
  );

  if (!children) return sw;
  return (
    <label className={`dk-gs-row ${className}`} title={title}>
      {sw}
      <span className="min-w-0">{children}</span>
    </label>
  );
});
