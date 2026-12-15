"use client";

/* Owner, 12 Dec: "pressing to add something and it gets below the current view ... I want it to auto let the page scroll
   down". On every dashboard page: after an "add" press (a button whose words, aria-label or title say add or new: +, Add,
   New, إضافة, أضف, جديد), if what it added landed outside what's on screen (in the page or in a scrolling panel such as
   the product editor), it scrolls gently into view (instantly with reduced motion). Nothing moves when it is already
   visible. The new thing is what wasn't in the page before the press; whole-page redraws (many new pieces), dialogs,
   menus, toasts and the dashboard's own header and sidebar are left alone. Mounted once by DashboardBar.
   Ported from the mock-up's reveal-added.js. */

import { useEffect } from "react";

const ADD = /^\s*[+＋]|(^|\s)(add|new)\b|إضاف|أضف|اضف|جديد/i;
/* not "added items": things that pop up over the page, and the bar around it */
const SKIP =
  "[role=dialog],[role=alertdialog],[aria-modal=true],[role=menu],[role=listbox],[role=tooltip],[role=status],[role=alert],[aria-live],[data-dash-header],[data-dash-side],.dsb-layer";
/* pieces a person works with: a new one of these is the added item rather than a line of text that came with it */
const WORK = "input,textarea,select,button,li,tr,[role=row]";

function isAdd(b: Element | null): b is HTMLElement {
  if (!b || (b as HTMLButtonElement).disabled) return false;
  /* a filter or a tab called "New" shows things, it doesn't add them */
  if (b.matches("[aria-pressed],[aria-checked],[role=tab],[aria-selected],[role=menuitemradio],[role=option],[role=radio],[role=switch]")) return false;
  const words = `${b.getAttribute("aria-label") ?? ""} ${b.textContent ?? ""} ${b.getAttribute("title") ?? ""}`;
  return ADD.test(words.trim());
}

export function RevealAdded() {
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const headerBottom = () => {
      const h = document.querySelector<HTMLElement>("[data-dash-header]");
      return h && getComputedStyle(h).position === "sticky" ? Math.max(0, h.getBoundingClientRect().bottom) : 0;
    };

    /* fully on screen: inside the window, below the sticky header, and inside every panel around it that scrolls */
    const visible = (el: HTMLElement, underHeader: boolean) => {
      const r = el.getBoundingClientRect();
      if (!r.height && !r.width) return true;
      let top = underHeader ? headerBottom() : 0;
      let bottom = window.innerHeight;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        if (/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 2) {
          const pr = p.getBoundingClientRect();
          top = Math.max(top, pr.top);
          bottom = Math.min(bottom, pr.bottom);
        }
      }
      return r.top >= top - 1 && r.bottom <= bottom + 1;
    };

    const onClick = (e: MouseEvent) => {
      const b = (e.target as Element | null)?.closest?.("button,[role=button],a:not([href])") ?? null;
      if (!isAdd(b) || !b.closest(".dash") || b.closest("[data-dash-side]")) return;
      /* inside a dialog, the dialog is the page; otherwise the dashboard page (its .dash wrapper) */
      const dialog = b.closest<HTMLElement>("[role=dialog],[role=alertdialog]");
      if (!dialog && b.closest(SKIP) && !b.closest("[data-dash-header]")) return;
      const root = dialog ?? (document.querySelector<HTMLElement>(".dash.min-h-screen") || document.body);
      const before = new WeakSet<Element>(root.querySelectorAll("*"));
      const skipped = (el: Element) => {
        const s = el.closest(SKIP);
        return !!s && s !== root && !s.contains(root);
      };

      const look = (last: boolean) => {
        if (!root.isConnected) return;
        /* the new pieces: elements that weren't there, counted from the top of each new part */
        const fresh: HTMLElement[] = [];
        root.querySelectorAll<HTMLElement>("*").forEach((el) => {
          if (before.has(el) || el instanceof SVGElement || b.contains(el) || skipped(el)) return;
          const parent = el.parentElement;
          if (parent && parent !== root && !before.has(parent) && root.contains(parent)) return;
          if (el.getBoundingClientRect().height < 4 || getComputedStyle(el).position === "fixed") return;
          fresh.push(el);
        });
        if (!fresh.length) {
          if (!last) timers.push(setTimeout(() => look(true), 500)); /* added after an answer from the server */
          return;
        }
        if (fresh.length > 6) return; /* a whole new page: leave the scroll alone */
        const work = fresh.filter((el) => el.matches(WORK) || el.querySelector(WORK));
        const el = (work.length ? work : fresh)[(work.length ? work : fresh).length - 1];
        const underHeader = !dialog;
        if (visible(el, underHeader)) return;
        const prev = { t: el.style.scrollMarginTop, b: el.style.scrollMarginBottom };
        el.style.scrollMarginTop = `${(underHeader ? headerBottom() : 0) + 16}px`;
        el.style.scrollMarginBottom = "24px";
        el.scrollIntoView({ block: "nearest", behavior: reduced() ? "auto" : "smooth" });
        timers.push(
          setTimeout(() => {
            el.style.scrollMarginTop = prev.t;
            el.style.scrollMarginBottom = prev.b;
          }, 1200),
        );
      };
      /* React has drawn the new item by the next task; a short wait lets an opening panel settle first */
      timers.push(setTimeout(() => look(false), 80));
    };

    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      timers.forEach(clearTimeout);
    };
  }, []);
  return null;
}
