"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { decideTab, subscribeTab, tabState, tabTaking, takeThisTab, type TabState } from "./oneTab";
import { usePrefs } from "./Prefs";

const words = {
  en: {
    title: "Bastah is open in another tab",
    body: "You can use Bastah in one tab at a time, so your changes are never lost.",
    use: "Use here",
    taking: "Opening here…",
    close: "Or close this tab.",
  },
  ar: {
    title: "بسطة مفتوحة في تبويب آخر",
    body: "يمكنك استخدام بسطة في تبويب واحد فقط في كل مرة، حتى لا تضيع تعديلاتك أبدًا.",
    use: "استخدمه هنا",
    taking: "جارٍ الفتح هنا…",
    close: "أو أغلق هذا التبويب.",
  },
};

/** A message over the whole page, with one button: everything behind it is made inert. Also OtherDeviceScreen.tsx. */
export function CoverScreen({ id, icon, title, children, button, busy, onPress, foot }: { id: string; icon: ReactNode; title: string; children: ReactNode; button: string; busy?: boolean; onPress: () => void; foot: string }) {
  const box = useRef<HTMLDivElement>(null);

  /* nothing behind the screen can be reached, by mouse or keyboard, and the page under it does not scroll */
  useEffect(() => {
    const others = Array.from(document.body.children).filter((el) => el !== box.current) as HTMLElement[];
    others.forEach((el) => el.setAttribute("inert", ""));
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      others.forEach((el) => el.removeAttribute("inert"));
      document.body.style.overflow = overflow;
    };
  }, []);

  return createPortal(
    <div ref={box} role="dialog" aria-modal="true" aria-labelledby={id} className="dash fixed inset-0 z-[200] grid place-items-center overflow-y-auto bg-page p-4 text-fg">
      <div className="w-full max-w-sm rounded-3xl bg-card p-6 text-center shadow-2xl ring-1 ring-fg/10 sm:p-7">
        <span aria-hidden className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-primary/10 text-primary ring-8 ring-primary/5">
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            {icon}
          </svg>
        </span>
        <h2 id={id} className="mt-4 text-lg font-bold">{title}</h2>
        {children}
        <button
          type="button"
          autoFocus
          disabled={busy}
          onClick={onPress}
          className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-xl bg-ink px-4 text-sm font-bold text-onink shadow-sm transition hover:bg-deep disabled:cursor-wait disabled:opacity-70"
        >
          {button}
        </button>
        <p className="mt-3 text-xs text-muted">{foot}</p>
      </div>
    </div>,
    document.body,
  );
}

/** Covers the whole page while another tab of this account is the active one (oneTab.ts). Mounted once, by DemoBoot,
    on every page: it shows nothing anywhere else. Decided before the page is first painted, so a normal single tab never
    sees it flash. */
export function OtherTabScreen() {
  const { lang } = usePrefs();
  const pathname = usePathname();
  const [state, setState] = useState<TabState>("off");
  const [taking, setTaking] = useState(false);

  /* before the first paint, and again after moving to another page */
  useLayoutEffect(() => {
    decideTab();
    const sync = () => {
      setState(tabState());
      setTaking(tabTaking());
    };
    sync();
    return subscribeTab(sync);
  }, [pathname]);

  if (state !== "inactive") return null;
  const w = words[lang];
  return (
    <CoverScreen
      id="other-tab-title"
      icon={
        <>
          <rect x="3" y="4" width="13" height="11" rx="2" />
          <path d="M8 19h11a2 2 0 0 0 2-2V9" />
        </>
      }
      title={w.title}
      button={taking ? w.taking : w.use}
      busy={taking}
      onPress={() => void takeThisTab()}
      /* a tab the merchant opened himself can't be closed by the page: only said */
      foot={w.close}
    >
      <p className="mt-1.5 text-sm leading-relaxed text-muted">{w.body}</p>
    </CoverScreen>
  );
}
