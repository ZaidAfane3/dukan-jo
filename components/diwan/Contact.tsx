"use client";

import { useState } from "react";
import { CopyGlyph, CopyStatus, CopyWords, copyWords, useCopyFeedback } from "../CopyButton";
import { Dialog, tell } from "./dialogs";
import { askOwnPassword, passwordAgainWords } from "./passwordAgain";
import { Btn, refusedWords, send, useT } from "./ui";

/* A merchant's contact details stay out of sight on Diwan's cards: a "Contact" button opens them in a small pop-up that
   only lists them; clicking one copies it (no separate write, call, WhatsApp or copy buttons: the owner's call,
   2026-11-19). No page loads the owner's email and mobile with it (security F08): the button asks for the staff member's
   own password and then for that one merchant's details (app/api/diwan/shops/[id]/contacts, which writes an activity-log
   line). The store's phone is the one its public page shows, so it comes with the page. */

export type ContactInfo = { owner?: string | null; email?: string | null; phone?: string | null; storePhone?: string | null };

/* the same number written two ways (07..., +9627...) is still one number */
const digits = (n: string | null | undefined) => {
  const d = (n ?? "").replace(/\D/g, "").replace(/^00/, "");
  return /^07\d{8}$/.test(d) ? `962${d.slice(1)}` : d;
};

const icon = { viewBox: "0 0 24 24", className: "h-4 w-4 shrink-0", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

type T = (en: string, ar: string) => string;

/** Asks for the staff member's own password, then for one merchant's email and mobile. Resolves to them with what the page
    already knew (`known`: the owner's name, the store's phone), or null when cancelled or refused (said in a pop-up). */
export async function askShopContacts(t: T, shopId: string, known: ContactInfo = {}): Promise<ContactInfo | null> {
  const myPassword = await askOwnPassword(t, {
    title: t("Show contacts", "إظهار بيانات التواصل"),
    body: t("The merchant's email and mobile are shown after your own password. The activity log keeps that you looked.", "يظهر بريد التاجر وجواله بعد كتابة كلمة مرورك. يحفظ سجل النشاط أنك اطّلعت عليهما."),
    confirm: t("Show", "إظهار"),
  });
  if (myPassword === null) return null;
  const r = await send(`/api/diwan/shops/${encodeURIComponent(shopId)}/contacts`, "POST", { myPassword }, { fresh: true });
  if (r.ok && r.data?.result === "ok") return { ...known, owner: known.owner || r.data.owner, email: r.data.email, phone: r.data.phone };
  if (r.status !== 401)
    await tell({
      title: t("Contacts not shown", "لم تظهر بيانات التواصل"),
      body:
        passwordAgainWords(t, r.data, { showing: true }) ??
        (r.status === 404 ? t("This store was not found.", "لم يُعثر على هذا المتجر.") : (refusedWords(t, r) ?? t("That did not work. Try again.", "لم ينجح ذلك. حاول مجددًا."))),
    });
  return null;
}

/** The "Contact" button and its pop-up. With `shopId` the owner's email and mobile are asked for (askShopContacts) when it is
    pressed; `info` is what the page already has (the owner's name, the store's phone). */
export function ContactButton({ info, shopId, className = "", label }: { info: ContactInfo; shopId?: string; className?: string; label?: string }) {
  const t = useT();
  const [open, setOpen] = useState<ContactInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const has = !!(shopId || info.email || info.phone || info.storePhone);
  const press = async () => {
    if (!shopId) return setOpen(info);
    setBusy(true);
    const got = await askShopContacts(t, shopId, info);
    setBusy(false);
    if (got) setOpen(got);
  };
  return (
    <>
      <Btn kind="ghost" type="button" className={`h-9 px-3 ${className}`} disabled={!has || busy} onClick={() => void press()} aria-haspopup="dialog">
        <svg {...icon}>
          <path d="M4 6h16v12H4z" />
          <path d="m4 7 8 6 8-6" />
        </svg>
        {label ?? t("Contact", "تواصل")}
      </Btn>
      {open && <ContactDialog info={open} onClose={() => setOpen(null)} />}
    </>
  );
}

/** The pop-up itself, for pages that open it from their own button */
export function ContactDialog({ info, onClose }: { info: ContactInfo; onClose: () => void }) {
  const t = useT();
  /* when the browser refuses, the row says so and the text can still be selected by hand */
  const copied = useCopyFeedback();
  const stateOf = (key: string) => (copied.activeKey === key ? copied.state : "idle");
  const email = (info.email ?? "").trim();
  const phone = (info.phone ?? "").trim();
  const storePhone = (info.storePhone ?? "").trim();
  /* one detail: the whole row is the button that copies it, with the big copy look in its corner (a glyph and its
     word, components/CopyButton.tsx) */
  const row = (key: string, label: string, value: string) => (
    <button
      type="button"
      onClick={() => void copied.copy(value, key)}
      title={t("Click to copy", "انقر للنسخ")}
      className="block w-full rounded-xl bg-fg/[0.03] p-3 text-start ring-1 ring-fg/[0.06] transition hover:bg-fg/[0.06] hover:ring-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <span className="flex items-center justify-between gap-3 text-xs font-medium text-muted">
        {label}
        <span className={`inline-flex items-center gap-1.5 ${stateOf(key) === "idle" ? "" : "font-semibold text-fg"}`}>
          <CopyWords state={stateOf(key)} idle={t("Click to copy", "انقر للنسخ")} copied={t("Copied", "نُسخ")} failed={t(copyWords.en.failed, copyWords.ar.failed)} className="justify-items-end" />
          <CopyGlyph state={stateOf(key)} pulse={copied.pulse} size={18} />
        </span>
      </span>
      <span dir="ltr" className="mt-0.5 block break-all text-start font-semibold [unicode-bidi:plaintext]">
        {value}
      </span>
    </button>
  );
  return (
    <Dialog
      title={t("Contact the merchant", "التواصل مع التاجر")}
      body={info.owner ? <bdi>{info.owner}</bdi> : undefined}
      onClose={onClose}
      footer={
        <Btn type="button" kind="ghost" onClick={onClose} data-autofocus>
          {t("Close", "إغلاق")}
        </Btn>
      }
    >
      <div className="space-y-3">
        {email && row("email", t("Email", "البريد"), email)}
        {phone && row("phone", t("Mobile", "الجوال"), phone)}
        {storePhone && digits(storePhone) !== digits(phone) && row("store", t("Store phone", "هاتف المتجر"), storePhone)}
      </div>
      <CopyStatus state={copied.state} copied={t("Copied", "نُسخ")} failed={t(copyWords.en.couldNot, copyWords.ar.couldNot)} />
    </Dialog>
  );
}

/** The contact in a store row (the redesign mock-up's «التواصل» column, html:1312): the mobile hidden as «07••• ••••»
    under a dashed line. A click asks for the staff member's own password (security F08: no list loads a merchant's
    mobile), then shows the number in its place and copies it, the mock-up's click-to-copy. The row's own click (which
    opens the store) is not triggered. */
export function ContactCell({ shopId, owner }: { shopId: string; owner?: string | null }) {
  const t = useT();
  const copied = useCopyFeedback();
  const [shown, setShown] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const press = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (shown) return void copied.copy(shown);
    setBusy(true);
    const got = await askShopContacts(t, shopId, { owner });
    setBusy(false);
    const value = (got?.phone || got?.email || "").trim();
    if (!value) return;
    setShown(value);
    void copied.copy(value);
  };
  return (
    <button
      type="button"
      onClick={(e) => void press(e)}
      disabled={busy}
      title={shown ? t("Click to copy", "انقر للنسخ") : t("Full number after your password", "يظهر الرقم كاملًا بعد كلمة المرور")}
      className="inline-flex items-center gap-1.5 border-b border-dashed border-dk-muted text-start [cursor:copy] disabled:opacity-60"
    >
      <span dir="ltr">{shown ?? "07••• ••••"}</span>
      {copied.state !== "idle" && (
        <span className="text-[11px] font-semibold text-dk-good">{copied.state === "copied" ? t("Copied", "تم النسخ") : t(copyWords.en.failed, copyWords.ar.failed)}</span>
      )}
    </button>
  );
}
