/* The satin ribbon of the "your store is ready" card (components/StoreReadyCard.tsx), drawn on a canvas: pulled tight, cut,
   then its two halves fold and settle. Owner's art, 22 Dec 2026 (Bastah-store-open-light-prompt.md / -demo.html): the
   drawing is the owner's script with only types added. Its numbers are the shape of the folds and its colours are the
   art's own (a canvas can't read CSS variables): do not tidy, simplify or change any of them. */

const RB_CUT = 450, RB_END = 2700;           // when the ribbon is cut, when everything is still (ms)
const RB_W = 112, RB_STEP = 2.4;             // ribbon width, slice length
const RB_TONES = [[0, 58, 22, 128], [0.30, 109, 51, 214], [0.62, 160, 98, 255], [0.85, 199, 155, 255], [1, 251, 247, 255]];

function rbEase(x: number) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
// How each half is folded once it has settled (angle in depth along its length, 0 to 1).
function rbFoldA(s: number) { return 0.55 * Math.sin(s * 7.2 + 0.5) + 2.15 * rbEase((s - 0.42) / 0.16) * (1 - rbEase((s - 0.60) / 0.18)) + 0.35 * Math.sin(s * 15) * rbEase((s - 0.7) / 0.3); }
function rbFoldB(s: number) { return 0.60 * Math.sin(s * 6.4 + 2.4) + 2.25 * rbEase((s - 0.50) / 0.15) * (1 - rbEase((s - 0.68) / 0.16)) - 0.30 * Math.sin(s * 13) * rbEase((s - 0.75) / 0.25); }
// 0 = pulled tight, 1 = settled. Goes slightly past 1 and comes back, like cloth.
function rbSettle(t: number) { return t <= 0 ? 0 : 1 - Math.exp(-4 * t) * (Math.cos(6 * t) + 0.6 * Math.sin(6 * t)); }

function rbTone(q: number, side: number) {
  let nx = -Math.sin(q), nz = Math.cos(q);
  const back = nz < 0;
  if (back) { nx = -nx; nz = -nz; }
  let v = 0.12 + 0.66 * Math.max(0, nx * -0.42 * side + nz * 0.80) + 0.26 * Math.pow(Math.max(0, nx * -0.28 * side + nz * 0.96), 60);
  v = Math.max(0, Math.min(1, back ? v * 0.62 : v));
  let i = 1;
  for (; i < RB_TONES.length; i++) if (v <= RB_TONES[i][0]) break;
  const a = RB_TONES[i - 1], b = RB_TONES[i], k = (v - a[0]) / (b[0] - a[0]);
  return "rgb(" + [1, 2, 3].map((c) => Math.round(a[c] + (b[c] - a[c]) * k)).join() + ")";
}

type Point = [number, number];
type Half = { dir: number; x0: number; y0: number; cx: number; cy: number; len: number; rot: number; fold: (s: number) => number };

// h: x0,y0 fixed end; cx,cy where it is cut; len,rot,fold when settled; t: seconds since the cut; clock: seconds
function rbHalf(ctx: CanvasRenderingContext2D, h: Half, t: number, clock: number) {
  const k = rbSettle(t), k1 = Math.max(0, Math.min(1, k)), far = Math.hypot(h.cx - h.x0, h.cy - h.y0) + (t < 0 ? 1 : 0);
  const tight = Math.atan2(h.cy - h.y0, h.cx - h.x0);
  let turn = h.rot - tight;
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn < -Math.PI) turn += 2 * Math.PI;
  const rot = tight + turn * k, len = far + (h.len - far) * k1 * k1, n = Math.round(len / RB_STEP), st = len / n;
  const cr = Math.cos(rot), sr = Math.sin(rot), pts: [number, number, number][] = [];
  let x = 0, z = 0;
  for (let i = 0; i <= n; i++) {
    const s = i / n, gx = h.x0 + (h.cx - h.x0) * s;
    const wave = 0.24 * Math.sin(gx * 0.017 - clock * 5) * (h.dir > 0 ? 1 : -1);
    const ks = rbSettle(t - (1 - s) * 0.16), q = wave * (1 - Math.min(1, ks)) + h.fold(s) * ks;
    pts.push([x, z, q]); x += Math.cos(q) * st; z += Math.sin(q) * st;
  }
  const fit = 1 + (far / pts[n][0] - 1) * (1 - k1), pitch = 0.30 * k1, side = h.dir > 0 ? 1 : 2 * k1 - 1;
  const notch = 34 / st * k1, end = n - notch;
  function at(u: number, v: number): Point {
    u = Math.max(0, Math.min(n, u));
    const f = Math.floor(u), g = Math.min(n, f + 1), w = u - f;
    const X = (pts[f][0] * (1 - w) + pts[g][0] * w) * fit, Z = pts[f][1] * (1 - w) + pts[g][1] * w;
    const px = X - 0.16 * v * RB_W / 2, py = v * RB_W / 2 + 0.02 * k1 * X - pitch * Z;
    return [h.x0 + px * cr - py * sr, h.y0 + px * sr + py * cr];
  }
  function quad(a: Point, b: Point, c: Point, d: Point) { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.fill(); }
  // Far slices first, so folds that come forward cover the ones behind.
  const order = pts.slice(0, n).map((_, j) => j).sort((a, b) => pts[a][1] - pts[b][1] || a - b);
  order.forEach((i) => {
    ctx.fillStyle = rbTone((pts[i][2] + pts[i + 1][2]) / 2, side);
    const a = i - 0.35, b = i + 1.35;
    if (i + 1 <= end) {
      quad(at(a, -1), at(b, -1), at(b, 1), at(a, 1));
      [-0.9, 0.9].forEach((v) => { const p = at(i - 0.2, v), r = at(i + 1.2, v); ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(r[0], r[1]); ctx.stroke(); });
    } else {
      const va = Math.max(0, (a - end) / notch), vb = Math.min(1, (b - end) / notch);
      quad(at(a, -1), at(b, -1), at(b, -vb), at(a, -va));
      quad(at(a, 1), at(b, 1), at(b, vb), at(a, va));
    }
  });
}

// ms: time since the entrance began. Pass Infinity for the finished picture.
function rbDraw(c: HTMLCanvasElement, ms: number) {
  const w = c.clientWidth, h = c.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
  if (!w || !h) return;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  /* the width the words keep free in the middle (storeReadyCard.css), so the ribbon never touches them */
  const room = parseFloat(getComputedStyle(c).getPropertyValue("--rb-room")) || 0;
  const k = Math.min(0.9, (w - room) / 805, h / 325), W = w / k, top = h / k / 2 - 238;
  const ctx = c.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.setTransform(dpr * k, 0, 0, dpr * k, 0, top * dpr * k);
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 1.2;
  const ax = -70, ay = 138, bx = W + 70, by = 176, cx = W * 0.5, cy = ay + (by - ay) * (cx - ax) / (bx - ax);
  const t = ms === Infinity ? 99 : (ms - RB_CUT) / 1000, clock = ms === Infinity ? 0 : ms / 1000, deg = Math.PI / 180;
  rbHalf(ctx, { dir: -1, x0: bx, y0: by, cx: cx, cy: cy, len: 720, rot: 161 * deg, fold: rbFoldB }, t, clock);
  rbHalf(ctx, { dir: 1, x0: ax, y0: ay, cx: cx, cy: cy, len: 560, rot: 13 * deg, fold: rbFoldA }, t, clock);
  if (t > -0.09 && t < 0.13) {               // the glint of the blade
    ctx.strokeStyle = "rgba(255,255,255," + (t < 0 ? 1 : 1 - t / 0.13) + ")";
    ctx.lineWidth = 3;
    const g = rbEase((t + 0.09) / 0.09), y0 = cy - 86, y1 = y0 + 172 * g;
    ctx.beginPath(); ctx.moveTo(cx + 14, y0); ctx.lineTo(cx + 14 - 28 * g, y1); ctx.stroke();
  }
}

/** Plays the entrance once, the first time the card is on screen (`onPlayed` is told once it has
    played to its end, so leaving half-way does not count; `still`: already played before, so
    the finished picture shows at once), then only redraws when its size changes (so it is
    always sharp). With reduced motion the finished picture shows at once. Returns the clean-up. The classes is-waiting
    and is-playing bring the words in (storeReadyCard.css). */
export function watchRibbon(card: HTMLElement, canvas: HTMLCanvasElement, { still, onPlayed }: { still: boolean; onPlayed: () => void }) {
  let waiting = !still && !matchMedia("(prefers-reduced-motion: reduce)").matches && "IntersectionObserver" in window;
  let frame = 0;
  let seen: IntersectionObserver | null = null;

  const play = () => {
    void card.offsetWidth;
    card.classList.remove("is-waiting");
    card.classList.add("is-playing");
    const from = performance.now();
    const step = (now: number) => {
      const ms = now - from;
      if (ms >= RB_END) {
        card.classList.remove("is-playing");
        frame = 0;
        rbDraw(canvas, Infinity);
        onPlayed();
        return;
      }
      rbDraw(canvas, ms);
      frame = requestAnimationFrame(step);
    };
    step(from);
  };

  if (waiting) card.classList.add("is-waiting");
  const size = new ResizeObserver(() => {
    if (!frame) rbDraw(canvas, waiting ? 0 : Infinity);
  });
  size.observe(canvas);
  if (waiting) {
    seen = new IntersectionObserver(
      (entries) => {
        if (!waiting || !entries.some((e) => e.isIntersecting)) return;
        seen?.disconnect();
        waiting = false;
        play();
      },
      { threshold: 0.35 },
    );
    seen.observe(card);
  }
  return () => {
    size.disconnect();
    seen?.disconnect();
    cancelAnimationFrame(frame);
    card.classList.remove("is-waiting", "is-playing");
  };
}
