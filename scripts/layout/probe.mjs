/* What the layout check (scripts/check-layout.mjs) measures inside a page. installProbe is sent to the browser as text
   before each page's own code, so it uses nothing from outside itself. It leaves window.__layout:
   - quiet(): waits until the page stops changing;
   - look(only): the problems on screen now (only: just what appeared since the last mark());
   - mark(): remembers what is on screen, so the next look(true) is about what a press opened (mark(true): inside what
     another press opened, until unmark());
   - openers(): what on the page can be pressed to open something; press(o) presses one. */
export function installProbe() {
  if (window.__layout) return;
  const AR = /[\u0620-\u064a]/;
  const LATIN = /[A-Za-z]/;
  const PRESS = 'a[href],button,input:not([type="hidden"]),select,textarea,summary,[role="button"],[role="tab"],[role="menuitem"],[role="option"],[role="switch"],[role="checkbox"],[role="radio"]';
  const LAYER = '[role="dialog"],[role="alertdialog"],[aria-modal="true"],[role="menu"],[role="listbox"]';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const drawn = () => new Promise((r) => { const late = setTimeout(r, 300); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(late); r(); })); });
  const css = (e) => getComputedStyle(e);
  const parentOf = (e) => e.parentElement ?? (e.getRootNode() instanceof ShadowRoot ? e.getRootNode().host : null);
  let seen = new WeakSet();

  const words = (e) => (e.getAttribute?.("aria-label") || e.textContent || e.getAttribute?.("placeholder") || "").replace(/\s+/g, " ").trim().slice(0, 40);
  const name = (e) => {
    const cls = String(e.className?.baseVal ?? e.className ?? "").split(/\s+/).filter((c) => c && !/[:[\]]/.test(c)).slice(0, 3).join(".");
    return `${e.tagName.toLowerCase()}${e.id && !/[:«»\d]/.test(e.id) ? `#${e.id}` : ""}${cls ? `.${cls}` : ""}`;
  };
  /* the nearest part of the page with a name of its own, to find the spot in the code */
  const place = (e) => {
    for (let p = parentOf(e), n = 0; p && n < 12; p = parentOf(p), n++) {
      const own = p.getAttribute("data-spot") || p.getAttribute("role") || (/^(HEADER|FOOTER|NAV|FORM|TABLE|DIALOG)$/.test(p.tagName) ? p.tagName.toLowerCase() : "") || (p.id && !/[:«»\d]/.test(p.id) ? `#${p.id}` : "");
      if (own) return ` in ${own}`;
    }
    return "";
  };

  const shown = (e) => {
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })) return false;
    const r = e.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };
  /* the boxes that can cut an element, nearest first: what really holds it (an absolute element leaves the boxes between
     it and the one it is placed in, a fixed one leaves them all). x, y: "cut", "scroll" or "" */
  const HOLDS = (s) => s.transform !== "none" || s.filter !== "none" || s.perspective !== "none" || /paint|layout|strict|content/.test(s.contain) || s.backdropFilter !== "none" && s.backdropFilter !== undefined || /transform|filter/.test(s.willChange);
  const clips = new Map();
  function clippers(e) {
    const known = clips.get(e);
    if (known) return known;
    const out = [];
    let pos = css(e).position;
    for (let p = parentOf(e); p; p = parentOf(p)) {
      const s = css(p);
      const holds = s.position !== "static" || HOLDS(s);
      if (pos === "fixed" && !HOLDS(s)) continue;
      if (pos === "absolute" && !holds) continue;
      if (p !== document.body && p !== document.documentElement) {
        const kind = (v) => (v === "hidden" || v === "clip" ? "cut" : v === "auto" || v === "scroll" ? "scroll" : "");
        const x = kind(s.overflowX), y = kind(s.overflowY);
        if (x || y || s.clipPath !== "none") out.push({ e: p, x, y, moved: s.transform !== "none" || s.animationName !== "none" });
      }
      pos = s.position;
      if (pos === "static" || pos === "relative") pos = "";
    }
    clips.set(e, out);
    return out;
  }
  const inner = (e) => {
    const r = e.getBoundingClientRect();
    return { left: r.left + e.clientLeft, top: r.top + e.clientTop, right: r.left + e.clientLeft + e.clientWidth, bottom: r.top + e.clientTop + e.clientHeight };
  };
  /* the part of a box that can be seen (null: none of it) */
  function seenPart(e, r, self) {
    let { left, top, right, bottom } = r;
    const list = self ? [self, ...clippers(e)] : clippers(e);
    for (const c of list) {
      const b = inner(c.e);
      if (c.x) { left = Math.max(left, b.left); right = Math.min(right, b.right); }
      if (c.y) { top = Math.max(top, b.top); bottom = Math.min(bottom, b.bottom); }
      if (right - left < 1 || bottom - top < 1) return null;
    }
    return { left, top, right, bottom };
  }
  const selfClip = (e) => {
    const s = css(e);
    const kind = (v) => (v === "hidden" || v === "clip" ? "cut" : v === "auto" || v === "scroll" ? "scroll" : "");
    const x = kind(s.overflowX), y = kind(s.overflowY);
    return x || y ? { e, x, y } : null;
  };
  const slides = (e, till) => {
    for (let p = e; p && p !== till; p = parentOf(p)) {
      const s = css(p);
      if (s.animationName !== "none" || (s.transform !== "none" && !/^matrix\(1, 0, 0, 1, 0, 0\)$/.test(s.transform)) || s.translate !== "none") return true;
    }
    return false;
  };

  /* every line of text on screen: its words' box, and the part of it that can be seen */
  function linesOf(root, only) {
    const out = [];
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const okay = new Map();
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const text = n.nodeValue;
      if (!text.trim()) continue;
      const e = n.parentElement;
      if (!e || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION|TITLE)$/.test(e.tagName)) continue;
      if (!okay.has(e)) okay.set(e, shown(e) && css(e).color !== "rgba(0, 0, 0, 0)" && parseFloat(css(e).fontSize) >= 5);
      if (!okay.get(e) || (only && seen.has(e))) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const rows = [], bits = [];
      for (const r of range.getClientRects()) {
        if (r.width < 1 || r.height < 1) continue;
        bits.push(r);
        const row = rows.find((x) => Math.abs((x.top + x.bottom) / 2 - (r.top + r.bottom) / 2) < r.height * 0.4);
        if (row) { row.left = Math.min(row.left, r.left); row.right = Math.max(row.right, r.right); } else rows.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
      }
      if (rows.length) out.push({ n, e, text, rows, bits });
    }
    return out;
  }

  /* a block's words in its own direction: not what has a direction of its own inside it (a name in <bdi>, another box) */
  function ownWords(b) {
    let out = "";
    for (const c of b.childNodes) {
      if (c.nodeType === 3) out += c.nodeValue;
      else if (c.nodeType === 1) {
        const s = css(c);
        if (s.display === "contents" || (s.display === "inline" && s.unicodeBidi === "normal")) out += ownWords(c);
        else if (s.display !== "none") out += " ";
      }
    }
    return out;
  }

  async function look(only = false) {
    clips.clear();
    const W = document.documentElement.clientWidth;
    const lang = document.documentElement.lang === "en" ? "en" : "ar";
    const found = new Map();
    const say = (kind, what, e) => {
      const at = e ? `${name(e)}${place(e)}` : "";
      found.set(`${kind}|${what}|${at}`, { kind, what, at });
    };
    const modals = [...document.querySelectorAll('[aria-modal="true"]')].filter(shown);
    const root = modals.at(-1) ?? document.body;

    /* the page wider than the screen */
    const wide = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
    /* (then what sticks out of it is that same problem, not one of its own) */
    const pageWide = wide > W + 1;
    if (pageWide) {
      const by = [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && (r.right > W + 1.5 || r.left < -1.5) && shown(e) && !clippers(e).some((c) => c.x); }).at(-1);
      say("wide", `the page is ${wide - W}px wider than the screen`, by);
    }

    /* pressable things past the screen's sides, or with something over them */
    const presses = [...document.querySelectorAll(PRESS)].filter((e) => (!only || !seen.has(e)) && shown(e) && !e.closest("[inert]"));
    for (const e of presses) {
      const r = e.getBoundingClientRect();
      const cl = clippers(e);
      if (cl.some((c) => c.x === "scroll")) continue;
      const p = seenPart(e, r);
      if (!p || p.right <= 0 || p.left >= W) continue;
      if (p.left < -3 || p.right > W + 3) {
        if (!pageWide) say("off", `«${words(e)}» goes ${Math.round(Math.max(-p.left, p.right - W))}px past the screen's side`, e);
      } else if (css(e).display !== "inline" && r.width - (p.right - p.left) > 4 && r.width - (p.right - p.left) > r.width * 0.15 && !slides(e, cl.find((c) => c.x)?.e)) say("off", `«${words(e)}» is cut at its side (${Math.round(r.width - (p.right - p.left))}px of ${Math.round(r.width)})`, e);
    }
    const back = [scrollX, scrollY];
    const stays = (e) => { for (let p = e; p; p = parentOf(p)) if (/^(fixed|sticky)$/.test(css(p).position)) return true; return false; };
    /* a message that goes by itself is over the page only for a moment; over a bar or a window it is a problem.
       (The tour's own bar is one that stays.) */
    const message = (e) => { for (let p = e; p; p = parentOf(p)) if (css(p).position === "fixed" && !p.matches(".demo-pill") && (p.matches('[role="status"],.tst-stack') || p.querySelector(":scope > [role=status]"))) return true; return false; };
    const inFixed = (e) => { for (let p = e; p; p = parentOf(p)) if (css(p).position === "fixed") return true; return false; };
    for (const e of presses) {
      if (e.disabled || e.tabIndex < 0 && e.tagName !== "BUTTON" || !root.contains(e) && modals.length || css(e).pointerEvents === "none") continue;
      if (/^(checkbox|radio|file|range|color)$/.test(e.type) && parseFloat(css(e).opacity) < 0.1) continue;
      let r = e.getBoundingClientRect();
      if ((r.top < 0 || r.bottom > innerHeight || clippers(e).some((c) => c.x === "scroll" || c.y === "scroll")) && !(inFixed(e) && !clippers(e).some((c) => c.y === "scroll"))) {
        e.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
        r = e.getBoundingClientRect();
      }
      const p = seenPart(e, r);
      if (!p) continue;
      /* a link over two lines: the longest line of it that shows */
      const box = css(e).display === "inline" ? [...e.getClientRects()].map((q) => seenPart(e, q)).filter(Boolean).sort((a, b) => (b.right - b.left) * (b.bottom - b.top) - (a.right - a.left) * (a.bottom - a.top))[0] ?? p : p;
      const x = (box.left + box.right) / 2, y = (box.top + box.bottom) / 2;
      if (x < 0 || y < 0 || x >= W || y >= innerHeight) continue;
      /* a dark sheet behind a panel, or another thing the size of the screen: any free corner will do */
      if ((box.right - box.left) * (box.bottom - box.top) > W * innerHeight * 0.3 && [[6, 6], [-6, 6], [6, -6], [-6, -6]].some(([a, b]) => {
        const h = document.elementFromPoint((a > 0 ? Math.max(0, box.left) : Math.min(W, box.right)) + a, (b > 0 ? Math.max(0, box.top) : Math.min(innerHeight, box.bottom)) + b);
        return h && e.contains(h);
      })) continue;
      const passing = (hit) => !stays(e) && message(hit);
      const over = (x, y) => {
        let hit = document.elementFromPoint(x, y);
        while (hit?.shadowRoot?.elementFromPoint(x, y) && hit.shadowRoot.elementFromPoint(x, y) !== hit) hit = hit.shadowRoot.elementFromPoint(x, y);
        return !hit || e.contains(hit) || hit.contains(e) || e.labels && [...e.labels].some((l) => l.contains(hit)) || hit.closest("label")?.contains(e) || passing(hit) ? null : hit;
      };
      let hit = over(x, y);
      if (!hit) continue;
      /* once more when the page has drawn itself at this place (a header that shrinks, what hangs under it) */
      await drawn();
      const at = seenPart(e, e.getBoundingClientRect());
      if (!at) continue;
      if (css(e).display !== "inline") hit = over((at.left + at.right) / 2, (at.top + at.bottom) / 2);
      if (!hit) continue;
      /* a bar or a message that stays while the page moves under it: fine when some place of the page is free of it */
      if (stays(hit) && !stays(e) && ["start", "end", "center", "nearest"].some((block) => {
        e.scrollIntoView({ block, inline: "nearest", behavior: "instant" });
        for (const by of [0, -90, 90]) {
          if (by) scrollBy({ top: by, behavior: "instant" });
          const c = seenPart(e, e.getBoundingClientRect());
          if (c && c.bottom > 0 && c.top < innerHeight && !over((c.left + c.right) / 2, (c.top + c.bottom) / 2)) return true;
        }
        return false;
      })) continue;
      /* its own box's parts: a field with its button or its icon over it */
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) && hit.closest("label,div") === e.parentElement) continue;
      say("covered", `«${words(e)}» has «${words(hit) || "a box"}» (${name(hit)}) over it`, e);
    }
    if (scrollX !== back[0] || scrollY !== back[1]) scrollTo({ left: back[0], top: back[1], behavior: "instant" });

    const lines = linesOf(document.body, only);
    const placed = [];
    for (const { n, e, text, rows, bits } of lines) {
      const bare = text.replace(/\s+/g, " ").trim();
      const s = css(e);
      const self = selfClip(e);
      const size = parseFloat(s.fontSize);
      /* code words on screen */
      const odd = /(^|[\s:([«"])(undefined|NaN|null|\[object Object\]|Invalid Date)(?=$|[\s.,:)\]»"%])/.exec(text);
      if (odd) say("code", `"${odd[2]}" on screen: «${bare.slice(0, 50)}»`, e);

      /* the box whose text ends with "…" or is held to some lines */
      let dots = null;
      for (let p = e, i = 0; p && i < 4; p = parentOf(p), i++) {
        const q = css(p);
        if (q.textOverflow === "ellipsis" && q.overflowX !== "visible") { dots = { e: p, clamp: false }; break; }
        if (q.webkitLineClamp !== "none" && q.overflowY !== "visible") { dots = { e: p, clamp: true }; break; }
        if (!/^inline/.test(q.display) && p !== e && css(p).display !== "contents" && i > 1) break;
      }
      if (dots && !dots.clamp && dots.e.scrollWidth > dots.e.clientWidth + 1 && bare.length > 3) {
        const b = inner(dots.e);
        const r = document.createRange();
        const from = text.search(/\S/);
        r.setStart(n, from);
        r.setEnd(n, Math.min(text.length, from + 3));
        const w = r.getBoundingClientRect();
        const need = w.width + size * 0.6;
        if (seenPart(dots.e, dots.e.getBoundingClientRect()) && (dots.e.clientWidth < need || w.left < b.left - 1 || w.right > b.right + 1)) say("cut", `«${bare.slice(0, 40)}» ${dots.e.clientWidth < need ? "is cut to under 3 letters" : "is cut at its start, not its end"}`, e);
      }
      const cl = self ? [self, ...clippers(e)] : clippers(e);
      let part = false;
      for (const r of bits) {
        const p = seenPart(e, r, self);
        if (p) placed.push({ n, e, r: p, size, text: bare, base: (r.top + r.bottom) / 2 });
      }
      rows.forEach((r) => {
        const p = seenPart(e, r, self);
        if (!p) return;
        if (part) return;
        for (const c of cl) {
          if (c.x === "scroll" && c.y === "scroll") break;
          const b = inner(c.e);
          if (c.x === "cut" && !dots && (r.right > b.right + 2.5 || r.left < b.left - 2.5) && !slides(e, c.e) && !c.moved) {
            /* spaces at a line's end are not words */
            say("cut", `«${bare.slice(0, 40)}» is cut at its side with no "…"`, e);
            part = true;
            break;
          }
          const over = Math.max(r.bottom - b.bottom, b.top - r.top);
          if (c.y === "cut" && !dots && over > size * 0.45 && !slides(e, c.e) && !c.moved) {
            say("cut", `«${bare.slice(0, 40)}» is cut across its letters`, e);
            part = true;
            break;
          }
          if (c.x === "scroll" || c.y === "scroll") break;
        }
        if (!part && !pageWide && (p.right > W + 2 || p.left < -2) && p.left < W && p.right > 0 && !cl.some((c) => c.x === "scroll") && !slides(e, null)) {
          say("off", `«${bare.slice(0, 40)}» runs ${Math.round(Math.max(-p.left, p.right - W))}px past the screen's side`, e);
          part = true;
        }
      });

      /* a word broken in the middle */
      if (rows.length > 1 && text.length < 4000) {
        for (const m of text.matchAll(/[\p{L}\p{M}\p{N}\u0640]{3,24}/gu)) {
          const r = document.createRange();
          r.setStart(n, m.index);
          r.setEnd(n, m.index + m[0].length);
          const b = r.getClientRects();
          if (b.length > 1 && Math.abs(b[b.length - 1].top - b[0].top) > b[0].height * 0.6 && seenPart(e, b[0], self) && (!dots || seenPart(e, b[b.length - 1], self))) {
            /* part of an address, a code or an email: no space to break at */
            const token = /\S*$/.exec(text.slice(0, m.index))[0] + /^\S*/.exec(text.slice(m.index))[0];
            if (token.length > 24 || /[@/\\_=]|\w\.\w/.test(token)) continue;
            say("broken", `«${m[0]}» is broken over two lines`, e);
            break;
          }
        }
      }

      /* the wrong direction for its language: a sentence that starts in one language and is laid out as the other */
      if (/[A-Za-z\u0620-\u064a]/.test(text) && !e.closest("[contenteditable],code,pre")) {
        const block = (() => { let p = e; while (p && (css(p).display === "contents" || css(p).display === "inline" && css(p).unicodeBidi === "normal")) p = parentOf(p); return p ?? e; })();
        const whole = ownWords(block).replace(/\s+/g, " ").trim();
        const start = /[A-Za-z\u0620-\u064a]/.exec(whole)?.[0] ?? "";
        const dir = css(block).direction;
        const arWords = (whole.match(/[\u0620-\u064a]{2,}/g) ?? []).length, enWords = (whole.match(/[A-Za-z]{2,}/g) ?? []).length;
        /* words of one language alone read the same either way: it shows when something else is among them or at an end */
        const shows = (letters, other) => other.test(whole) || !letters.test(whole.at(0)) || !letters.test(whole.at(-1));
        if (css(block).unicodeBidi === "plaintext") continue;
        if (AR.test(start) && arWords >= 3 && arWords > enWords * 2 && dir === "ltr" && shows(/[\u0620-\u064a]/, LATIN)) say("direction", `Arabic laid out left to right: «${bare.slice(0, 40)}»`, e);
        if (LATIN.test(start) && enWords >= 4 && enWords > arWords * 2 && dir === "rtl" && shows(LATIN, AR)) say("direction", `English laid out right to left: «${bare.slice(0, 40)}»`, e);
      }
    }

    /* text over text: the letters of two lines on the same spot, with nothing solid between them */
    placed.sort((a, b) => a.r.top - b.r.top);
    const ink = (t) => ({ left: t.r.left + 1, right: t.r.right - 1, top: Math.max(t.r.top, t.base - t.size * 0.36), bottom: Math.min(t.r.bottom, t.base + t.size * 0.36) });
    const pairs = [];
    for (let i = 0; i < placed.length && pairs.length < 60; i++) {
      const a = ink(placed[i]);
      for (let j = i + 1; j < placed.length; j++) {
        if (placed[j].r.top > placed[i].r.bottom) break;
        if (placed[j].n === placed[i].n) continue;
        const b = ink(placed[j]);
        const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (x > 4 && y > Math.min(placed[i].size, placed[j].size) * 0.25) pairs.push([placed[i], placed[j], Math.max(a.left, b.left) + x / 2, Math.max(a.top, b.top) + y / 2]);
      }
    }
    if (pairs.length) {
      const all = document.createElement("style");
      all.textContent = "*{pointer-events:auto!important}";
      document.head.append(all);
      const solid = (e) => {
        if (/^(IMG|VIDEO|CANVAS|IFRAME)$/.test(e.tagName)) return true;
        const s = css(e);
        const a = /rgba?\([^)]*?(?:,\s*([\d.]+))?\)$/.exec(s.backgroundColor);
        const alpha = s.backgroundColor.startsWith("rgba") ? Number(a?.[1] ?? 1) : s.backgroundColor === "transparent" ? 0 : 1;
        return s.backgroundImage !== "none" || alpha > 0.6 || (s.backdropFilter ?? "none") !== "none";
      };
      for (const [a, b, x, y0] of pairs) {
        const dy = y0 < 0 || y0 >= innerHeight ? y0 - innerHeight / 2 : 0;
        const from = scrollY;
        if (dy) scrollTo({ top: scrollY + dy, behavior: "instant" });
        const y = y0 - (scrollY - from);
        const stack = document.elementsFromPoint(x, y);
        const at = (t) => stack.findIndex((e) => e === t.e || t.e.contains(e) || e.contains(t.e));
        const own = (t) => stack.indexOf(t.e);
        const [i, j] = [own(a), own(b)];
        if (i >= 0 && j >= 0 && at(a) >= 0) {
          const [top, low] = i < j ? [i, j] : [j, i];
          if (!stack.slice(top, low).some(solid) && !stack.slice(0, top).some((e) => solid(e) && !e.contains(stack[top]))) {
            const under = stack[low];
            if (!under.closest('[aria-hidden="true"]') && !stack[top].closest('[aria-hidden="true"]')) say("over", `«${a.text.slice(0, 30)}» and «${b.text.slice(0, 30)}» are written over each other`, stack[top]);
          }
        }
        if (dy) scrollTo({ top: from, behavior: "instant" });
      }
      all.remove();
    }

    /* pictures that did not load, and code words in labels */
    for (const i of document.images) if (i.complete && !i.naturalWidth && (i.currentSrc || i.getAttribute("src")) && shown(i) && (!only || !seen.has(i))) say("picture", `a picture did not load: ${(i.currentSrc || i.src).slice(0, 90)}`, i);
    for (const e of document.querySelectorAll("[aria-label],[title],[placeholder],input,textarea")) {
      if (only && seen.has(e)) continue;
      for (const v of [e.getAttribute("aria-label"), e.getAttribute("title"), e.getAttribute("placeholder"), /^(INPUT|TEXTAREA)$/.test(e.tagName) && e.type !== "hidden" ? e.value : ""])
        if (v && /(^|\s)(undefined|NaN|null|\[object Object\])($|\s)/.test(v) && shown(e)) say("code", `"${v.slice(0, 50)}" in a label or a box`, e);
    }

    if (!only) {
      const dir = document.documentElement.dir || css(document.documentElement).direction;
      if (dir !== (lang === "ar" ? "rtl" : "ltr")) say("direction", `the page is lang=${lang} and dir=${dir}`);
    }
    return { issues: [...found.values()], lang, title: document.title, chars: document.body.innerText.length, modal: modals.length > 0 };
  }

  /* what is on screen now, so look(true) is about what comes after */
  const before = [];
  function mark(inside = false) {
    if (inside) before.push(seen);
    else before.length = 0;
    seen = new WeakSet();
    for (const e of document.querySelectorAll("body *")) if (shown(e)) seen.add(e);
  }
  /** Back to what mark() held before mark(true) */
  function unmark() {
    seen = before.pop() ?? seen;
  }
  const fresh = () => {
    let n = 0;
    for (const e of document.querySelectorAll("body *")) if (!seen.has(e) && shown(e)) n++;
    return n;
  };

  const WAITING = '[aria-busy="true"],.animate-pulse,[data-skeleton]';
  async function quiet(most = 1500, still = 120) {
    const start = performance.now();
    let changed = performance.now();
    const o = new MutationObserver(() => (changed = performance.now()));
    o.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden", "open", "aria-expanded"] });
    let last = -1;
    while (performance.now() - start < most) {
      await sleep(40);
      const n = document.querySelectorAll("*").length;
      if (n !== last) { last = n; changed = Math.max(changed, performance.now() - still / 2); }
      if (performance.now() - changed >= still) break;
    }
    o.disconnect();
    return { waiting: [...document.querySelectorAll(WAITING)].some(shown), ms: Math.round(performance.now() - start) };
  }

  /* what can be pressed without leaving the page, one of each kind (a list's rows have the same buttons) */
  const kindOf = (e) => {
    const icon = e.querySelector("svg path, svg use, svg rect, svg circle");
    const cls = String(e.className?.baseVal ?? e.className ?? "").replace(/\b(on|active|open|sel|selected|is-[a-z-]+)\b/g, "").trim();
    return [e.tagName, e.getAttribute("role") ?? "", e.type ?? "", cls, e.getAttribute("aria-haspopup") ?? "", icon?.getAttribute("d")?.slice(0, 40) ?? icon?.tagName ?? "", e.getAttribute("role") === "tab" ? words(e) : ""].join("~");
  };
  const OPENS = 'button,summary,[role="button"],[role="tab"],[role="combobox"],[role="switch"],[role="checkbox"],[aria-haspopup],[aria-expanded="false"],input[type="checkbox"]';
  function openers(within, most, skip) {
    const re = skip ? new RegExp(skip, "i") : null;
    const out = [];
    const kinds = new Map();
    const modal = [...document.querySelectorAll('[aria-modal="true"]')].filter(shown).at(-1);
    const list = [...(modal ?? document).querySelectorAll(OPENS)].filter((e) => !e.disabled && e.getAttribute("aria-disabled") !== "true" && shown(e) && !e.closest("[inert]") && !e.matches("a[href]") && (!within || !seen.has(e)));
    /* the ones that say they open something first */
    list.sort((a, b) => Number(b.matches("[aria-haspopup],[aria-expanded],[role=combobox],[role=tab]")) - Number(a.matches("[aria-haspopup],[aria-expanded],[role=combobox],[role=tab]")));
    for (const e of list) {
      const w = words(e);
      if (re?.test(w)) continue;
      const k = kindOf(e);
      if (kinds.has(k)) continue;
      kinds.set(k, 1);
      out.push({ kind: k, words: w });
      if (out.length >= most) break;
    }
    return out;
  }
  function press(o) {
    const e = [...document.querySelectorAll(OPENS)].find((x) => shown(x) && !x.disabled && kindOf(x) === o.kind);
    if (!e) return false;
    const r = e.getBoundingClientRect();
    if (r.top < 60 || r.bottom > innerHeight - 60) e.scrollIntoView({ block: "center", behavior: "instant" });
    const b = e.getBoundingClientRect();
    const at = { bubbles: true, cancelable: true, composed: true, clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, button: 0, pointerId: 1, pointerType: "mouse", isPrimary: true, view: window };
    e.dispatchEvent(new PointerEvent("pointerdown", { ...at, buttons: 1 }));
    e.dispatchEvent(new MouseEvent("mousedown", { ...at, buttons: 1 }));
    e.focus?.({ preventScroll: true });
    e.dispatchEvent(new PointerEvent("pointerup", at));
    e.dispatchEvent(new MouseEvent("mouseup", at));
    e.click();
    return true;
  }
  const layers = () => [...document.querySelectorAll(LAYER)].filter((e) => shown(e) && !seen.has(e)).length;
  /* closes what a press opened, the way a visitor does. closed: no window of it is left; left: how much new is still there */
  async function shut() {
    const esc = () => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
    for (let i = 0; i < 2 && fresh() > 0; i++) { esc(); await quiet(500, 60); }
    if (fresh() > 0) {
      for (const t of ["pointerdown", "mousedown", "mouseup", "click"]) document.body.dispatchEvent(new MouseEvent(t, { bubbles: true, clientX: 1, clientY: 1 }));
      await quiet(400, 60);
    }
    return { closed: layers() === 0, left: fresh() };
  }
  window.__layout = { quiet, look, mark, unmark, fresh, openers, press, shut, layers };
}
