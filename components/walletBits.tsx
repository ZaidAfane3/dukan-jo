import { BastahLogo } from "./BastahLogo";
import { dateLocale } from "./content";
import { merchantMoney } from "./moneyText";
import { StackToast, ToastHost } from "./dash/Toast";

/* The Wallet's small shared pieces (components/Wallet.tsx and its objection pop-up, components/WalletObjection.tsx): the
   amounts as the mock-up writes them, the two-tone icons, the pop-ups' grow-and-shrink motion, the pay-by time and the
   paper slip's zig-zag edge. */

export type Lang = "ar" | "en";

/** An amount on the Wallet and its objection page: to the fils, as every merchant page writes it (moneyText.ts
    merchantMoney: "2,459.92", "22.00", "0.234", never cut to 2 decimals), thousands with commas, Latin digits, so the
    commission shown is exactly what is owed and matches Reports and the statement file (R24) */
export const money = (n: number) => merchantMoney(Number(n || 0));

/* ---------- two-tone icons (the icon rule: Dark line, one Lavender-tint shape; tokens in wallet.css) ---------- */
/** `tint`: the one filled shape, drawn first; `d`: the lines */
export function TT({ tint, d, size = 24 }: { tint?: string; d: string[]; size?: number }) {
  return (
    <svg className="wl-tt" viewBox="0 0 24 24" width={size} height={size} aria-hidden focusable="false">
      {tint && <path className="tn" d={tint} />}
      <g className="ln" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        {d.map((p) => (
          <path key={p} d={p} />
        ))}
      </g>
    </svg>
  );
}
export const CIRCLE = "M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0Z";
export const IC = {
  /* a card (Keyline credit-card) */
  pay: { tint: "M2 9H22V17C22 18.6569 20.6569 20 19 20H5C3.3431 20 2 18.6569 2 17Z", d: ["M2 9H22M2 7C2 5.3431 3.3431 4 5 4H19C20.6569 4 22 5.3431 22 7V17C22 18.6569 20.6569 20 19 20H5C3.3431 20 2 18.6569 2 17V7Z"] },
  cash: { tint: "M14 12C14 13.1046 13.1046 14 12 14C10.8954 14 10 13.1046 10 12C10 10.8954 10.8954 10 12 10C13.1046 10 14 10.8954 14 12Z", d: ["M22 17L22 7C22 5.8954 21.1046 5 20 5L4 5C2.8954 5 2 5.8954 2 7L2 17C2 18.1046 2.8954 19 4 19L20 19C21.1046 19 22 18.1046 22 17ZM14 12C14 13.1046 13.1046 14 12 14C10.8954 14 10 13.1046 10 12C10 10.8954 10.8954 10 12 10C13.1046 10 14 10.8954 14 12ZM17 9L18 9M7 15L6 15"] },
  paid: { tint: CIRCLE, d: [CIRCLE, "M8 12.2l2.7 2.8L16 9.5"] },
  wait: { tint: CIRCLE, d: [CIRCLE, "M12 7.5V12l3 2"] },
  now: { tint: CIRCLE, d: [CIRCLE, "M12 7.5V12l3 2"] },
  bell: { tint: "M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z", d: ["M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z", "M10 20.5a2 2 0 0 0 4 0"] },
  pause: { tint: CIRCLE, d: [CIRCLE, "M10 9v6M14 9v6"] },
  court: { tint: "M3.5 9.5L12 4l8.5 5.5Z", d: ["M3.5 9.5L12 4l8.5 5.5Z", "M6 12.5v5M10 12.5v5M14 12.5v5M18 12.5v5M3.5 20h17"] },
  safe: { tint: "M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5c-4.3-1.5-7.5-5-7.5-9.5V6Z", d: ["M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5c-4.3-1.5-7.5-5-7.5-9.5V6Z", "M8.8 12.2l2.2 2.3L15.4 10"] },
  check: { tint: "M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z", d: ["M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z", "M8 12L10.6667 15L16 9"] },
  lock: { tint: "M5 11C5 9.8954 5.8954 9 7 9H17C18.1046 9 19 9.8954 19 11V19C19 20.1046 18.1046 21 17 21H7C5.8954 21 5 20.1046 5 19V11Z", d: ["M5 11C5 9.8954 5.8954 9 7 9H17C18.1046 9 19 9.8954 19 11V19C19 20.1046 18.1046 21 17 21H7C5.8954 21 5 20.1046 5 19V11Z", "M8 9V7C8 4.7909 9.7909 3 12 3C14.2091 3 16 4.7909 16 7V9"] },
} as const;
/** an icon's name: one of IC's, or "dk", Bastah's B alone (components/BastahLogo.tsx: Purple on light; a logo is never
    redrawn as a two-tone line icon) */
export type IconKey = keyof typeof IC | "dk";
export const Icon = ({ k, size = 24 }: { k: IconKey; size?: number }) =>
  k === "dk" ? <BastahLogo variant="mark" height={size} hidden /> : <TT tint={IC[k].tint} d={[...IC[k].d]} size={size} />;

/** A one-line icon in the text colour (the small controls: close, copy, upload) */
export const Line = ({ d, size = 18, width = 1.9 }: { d: string; size?: number; width?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
    <path d={d} />
  </svg>
);
export const X_PATH = "M7 7l10 10M17 7L7 17";
export const TICK = "M5 12.5l4.2 4L19 7";
/* a small bank (pediment and columns), two-tone */
export const Bank = () => <TT tint="M3.5 9.5L12 4l8.5 5.5Z" d={["M3.5 9.5L12 4l8.5 5.5Z", "M6 12.5v5M10 12.5v5M14 12.5v5M18 12.5v5M3.5 20h17"]} />;

/* ---------- motion: a dialog grows out of the control that opened it and shrinks back into it ---------- */
export const reduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export function fromTo(box: Element, btn: Element) {
  const r = box.getBoundingClientRect();
  const b = btn.getBoundingClientRect();
  return `translate(${b.left + b.width / 2 - (r.left + r.width / 2)}px,${b.top + b.height / 2 - (r.top + r.height / 2)}px) scale(.06)`;
}
export function growIn(bd: HTMLElement, box: HTMLElement, btn: HTMLElement | null) {
  bd.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: "ease" });
  if (reduced() || !btn?.isConnected) return void box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
  box.animate([{ transform: fromTo(box, btn), opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: "none", opacity: 1 }], { duration: 640, easing: "cubic-bezier(.3,1.18,.5,1)" });
}
export async function shrinkOut(bd: HTMLElement, box: HTMLElement, btn: HTMLElement | null, ms = 300) {
  bd.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: "ease", fill: "forwards" });
  if (!reduced() && btn?.isConnected)
    box.animate([{ transform: "none", opacity: 1 }, { opacity: 1, offset: 0.6 }, { transform: fromTo(box, btn), opacity: 0 }], { duration: ms, easing: "cubic-bezier(.55,0,.8,.3)", fill: "forwards" });
  await wait(ms + 10);
}

/** "Mon 14 Dec, 10:00 AM" / «الاثنين 14 ديسمبر، 10:00 ص», Jordan time */
export function payByText(ms: number, lang: Lang) {
  const loc = dateLocale(lang);
  /* the mock-up's form: «الاثنين 14 ديسمبر، 10:00 ص» / "Mon 14 Dec, 10:00 AM" (no comma after the weekday, AM in capitals) */
  const at = new Date(ms);
  const one = (o: Intl.DateTimeFormatOptions) => at.toLocaleDateString(loc, { ...o, timeZone: "Asia/Amman" });
  const ar = lang === "ar";
  const day = `${one({ weekday: ar ? "long" : "short" })} ${one({ day: "numeric" })} ${one({ month: ar ? "long" : "short" })}`;
  const time = at.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Amman" });
  return `${day}${ar ? "، " : ", "}${ar ? time : time.toUpperCase()}`;
}

/* ---------- the printer's paper ---------- */
export const FILE_MAX = 5 * 1024 * 1024;
export const ZIG_POINTS = "0,0 5,10 10,0 15,10 20,0 25,10 30,0 35,10 40,0 45,10 50,0 55,10 60,0 65,10 70,0 75,10 80,0 85,10 90,0 95,10 100,0";

/* ---------- the page head's eyebrow chip («المحفظة» with the Wallet's own icon, as in the side menu) ---------- */
/* PARITY: use PageHead (the shared page head, branch build-shared-2026-12-13) once it is merged */
export const WalletGlyph = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
    <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17a1 1 0 0 1 1 1v2M4 7.5V17a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H6.5A2.5 2.5 0 0 1 4 7.5ZM16 13.5h.01" />
  </svg>
);

/* ---------- a short toast: a line and a smaller one under it (a switch flipped, an objection raised) ---------- */
export type WalletToastMsg = { title: string; sub: string; bad?: boolean };
/** The toast, in the shared toast stack (components/dash/Toast.tsx): its live region stays on the page, so a screen
    reader hears each new message; a new message comes in as a new toast */
export function WalletToast({ msg }: { msg: WalletToastMsg | null }) {
  return msg ? <StackToast tone={msg.bad ? "bad" : "good"} title={msg.title} sub={<span dir="auto">{msg.sub}</span>} version={toastNumber(msg)} /> : <ToastHost />;
}
/* each message the page says is its own toast, even with the same words as one before (a switch flipped back and forth) */
const toastNumbers = new WeakMap<WalletToastMsg, number>();
let lastToastNumber = 0;
const toastNumber = (m: WalletToastMsg) => {
  let n = toastNumbers.get(m);
  if (n === undefined) toastNumbers.set(m, (n = ++lastToastNumber));
  return n;
};
