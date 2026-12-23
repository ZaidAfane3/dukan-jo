"use client";

import { useRef, useState } from "react";
import type { Lang } from "./content";
import { arCount } from "./arCount";
import { CONTACT_REPLIES_MAX, CUSTOMER_MAIL_LIMITS } from "./customerMailRules";
import { DashModal } from "./DashModal";
import { toast } from "./dash/Toast";
import { demoOff, demoOffText } from "./demoSandbox";
import { useLeaveGuard } from "./leaveGuard";
import { merchantCall } from "./merchantApi";
import { accountHeader } from "./serverSync";
import { StatefulButton, useSaveState } from "./StatefulButton";

/* Writing to a store's customer through Bastah (owner, 19 Dec 2026; rules: components/customerMailRules.ts, sending:
   server/customerMail.ts). The merchant sees his customers' emails masked, so Bastah sends his words to the full address
   it keeps, from its own address under the store's name; the address never reaches this page.
   - OrderMessageDialog: «راسل العميل» / "Message customer" on an order (Orders.tsx): a subject and a message;
   - ContactReplyDialog: «رد» / "Reply" on a message from the store's contact form, opened from the bell
     (DashboardBar.tsx): the visitor's message, then his reply.
   In the tour nothing is sent: the Send button is off and says why. */

const words = {
  en: {
    orderTitle: (n: number | string) => `Message the customer of order #${n}`,
    orderIntro: "Bastah emails your message to the customer under your store's name. Their email stays hidden from you, and they can't reply to this email: they reach you from your store's page.",
    to: "To",
    subject: "Subject",
    message: "Message",
    replyTitle: "Reply to a message",
    replyIntro: "Bastah emails your reply to the visitor under your store's name, so their email stays hidden. They can't reply to it: they can write again from your store's contact form.",
    from: "From",
    theirMessage: "Their message",
    yourReply: "Your reply",
    send: "Send",
    sending: "Sending",
    sent: "Sent",
    cancel: "Cancel",
    close: "Close",
    sentToast: "Message sent",
    replied: (n: number) => (n === 1 ? "You replied to this message once." : `You replied to this message ${n} times.`),
    repliedEnough: `This message already has ${CONTACT_REPLIES_MAX} replies, the most it can get.`,
    noAddress: "This message came before replies went through Bastah, so it can't be answered here.",
    tour: "This is a demo: nothing is sent.",
    /* the email's "Reply in Bastah" link names a message this account can't open */
    linkMissing: "This message can't be found. It may belong to another account, or it's no longer kept.",
    linkOffline: "Couldn't open this message. Check your connection and open the link again.",
    errors: {
      invalid: "Write your message first.",
      invalidSubject: "Write a subject and a message.",
      "no-email": "This customer left no email.",
      "replied-enough": `This message already has ${CONTACT_REPLIES_MAX} replies, the most it can get.`,
      suspended: "Your store is suspended, so nothing can be sent.",
      "daily-limit": "Your store sent as many of these emails as it can today. Try again tomorrow.",
      "slow-down": "Too many messages in a short time. Wait a few minutes and try again.",
      "no-sender": "Sending emails isn't available right now.",
      "other-account": "You signed in to another account in another tab. Reload the page.",
      none: "This can't be found any more. Reload the page.",
      failed: "The message couldn't be sent. Try again.",
      offline: "Couldn't reach Bastah, so the message may not have gone. Check your connection and press Send again: it won't be sent twice.",
      /* the email service didn't answer in time: it may have gone (server/customerMail.ts "unsure") */
      unsure: "We couldn't confirm the message was sent: it may have gone. Press Send again without changing it, so it isn't sent twice.",
    } as Record<string, string>,
  },
  ar: {
    orderTitle: (n: number | string) => `راسل عميل الطلب #${n}`,
    orderIntro: "ترسل بسطة رسالتك إلى بريد العميل باسم متجرك. يبقى بريده مخفيًا عنك، ولا يستطيع الرد على هذا البريد: يتواصل معك من صفحة متجرك.",
    to: "إلى",
    subject: "الموضوع",
    message: "الرسالة",
    replyTitle: "الرد على رسالة",
    replyIntro: "ترسل بسطة ردّك إلى بريد الزائر باسم متجرك، فيبقى بريده مخفيًا. لا يستطيع الرد عليه: يمكنه الكتابة مجددًا من نموذج التواصل في متجرك.",
    from: "من",
    theirMessage: "رسالته",
    yourReply: "ردّك",
    send: "إرسال",
    sending: "جارٍ الإرسال",
    sent: "تم الإرسال",
    cancel: "إلغاء",
    close: "إغلاق",
    sentToast: "تم إرسال الرسالة",
    replied: (n: number) => `رددت على هذه الرسالة ${arCount(n, { one: "مرة واحدة", two: "مرتين", few: "مرات", many: "مرة" })}.`,
    repliedEnough: `لهذه الرسالة ${CONTACT_REPLIES_MAX} ردود، وهو أقصى عدد لها.`,
    noAddress: "وصلت هذه الرسالة قبل أن تصبح الردود عبر بسطة، فلا يمكن الرد عليها من هنا.",
    tour: "هذه تجربة: لا يُرسل شيء.",
    linkMissing: "تعذّر العثور على هذه الرسالة. ربما تخص حسابًا آخر، أو لم تعد محفوظة.",
    linkOffline: "تعذّر فتح هذه الرسالة. تحقّق من اتصالك وافتح الرابط مجددًا.",
    errors: {
      invalid: "اكتب رسالتك أولًا.",
      invalidSubject: "اكتب الموضوع والرسالة.",
      "no-email": "لم يترك هذا العميل بريدًا.",
      "replied-enough": `لهذه الرسالة ${CONTACT_REPLIES_MAX} ردود، وهو أقصى عدد لها.`,
      suspended: "متجرك موقوف، فلا يمكن إرسال شيء.",
      "daily-limit": "أرسل متجرك أقصى عدد من هذه الرسائل اليوم. حاول مجددًا غدًا.",
      "slow-down": "رسائل كثيرة في وقت قصير. انتظر بضع دقائق وحاول مجددًا.",
      "no-sender": "إرسال البريد غير متاح الآن.",
      "other-account": "سجّلت الدخول إلى حساب آخر في تبويب آخر. أعد تحميل الصفحة.",
      none: "لم يعد هذا موجودًا. أعد تحميل الصفحة.",
      failed: "تعذّر إرسال الرسالة. حاول مجددًا.",
      offline: "تعذّر الوصول إلى بسطة، فقد لا تكون الرسالة أُرسلت. تحقّق من اتصالك واضغط «إرسال» مجددًا: لن تُرسل مرتين.",
      unsure: "تعذّر التأكد من إرسال الرسالة، فربما أُرسلت. اضغط «إرسال» مجددًا دون تغييرها، حتى لا تُرسل مرتين.",
    } as Record<string, string>,
  },
};

const field = "w-full rounded-xl border border-control bg-card px-4 text-sm outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/25";
const label = "mb-1.5 block text-xs font-semibold text-muted";
const sendBtn = `inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-ink px-5 text-sm font-semibold text-onink transition hover:bg-deep ${demoOff}`;
const cancelBtn = "inline-flex h-11 items-center rounded-xl border border-fg/20 px-4 text-sm font-semibold transition hover:bg-soft disabled:cursor-not-allowed disabled:opacity-40";

/* a key for one message (server/onceKey.ts takes letters, digits, "-" and "_", 8 to 80) */
const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);

/* sends it and answers what to show: "" when it went, else the words of why not. Each message goes with a key, the
   same for every press of Send while the words stay the same (a new one once they change): an answer that got lost
   (offline) or "unsure" (the email service didn't answer in time: it may have gone) and Send pressed again with the
   same words never sends it twice (server/customerMail.ts); changed words are a new message. */
function useSend(lang: Lang) {
  const saving = useSaveState();
  const [problem, setProblem] = useState("");
  const attempt = useRef<{ key: string; words: string } | null>(null);
  const send = async (path: string, body: Record<string, string>, onSent: (data: Record<string, unknown>) => void, onClose: () => void) => {
    setProblem("");
    saving.start();
    const typed = JSON.stringify([path, body]);
    if (attempt.current?.words !== typed) attempt.current = { key: newKey(), words: typed };
    const r = await merchantCall(path, "POST", { ...body, key: attempt.current.key }, accountHeader());
    if (r?.status === 200) {
      saving.finish(true);
      toast({ title: words[lang].sentToast });
      onSent(r.data);
      return saving.afterSaved(onClose);
    }
    saving.finish(false);
    const e = words[lang].errors;
    const why = String(r?.data?.result ?? "");
    /* no answer at all (offline, or it took too long): it may have gone, so he is told to press Send again (safe: the
       same key) rather than nothing */
    setProblem(!r ? e.offline : why === "invalid" ? ("subject" in body ? e.invalidSubject : e.invalid) : (e[why] ?? e.failed));
  };
  return { saving, problem, setProblem, send };
}

/** Says why the email's "Reply in Bastah" link (/dashboard?reply=<id>) opened nothing: the message can't be found for
    this account, or the page couldn't reach the server (components/DashboardBar.tsx) */
export function contactLinkProblem(lang: Lang, offline: boolean) {
  toast({ key: "contact-reply-link", tone: "bad", title: offline ? words[lang].linkOffline : words[lang].linkMissing, closable: true });
}

/** «راسل العميل» on an order: `orderId` its id on the server, `number` its number, `email` the masked address shown */
export function OrderMessageDialog({ lang, orderId, number, email, tour, onClose }: { lang: Lang; orderId: string; number: number | string; email: string; tour: boolean; onClose: () => void }) {
  const w = words[lang];
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const { saving, problem, setProblem, send } = useSend(lang);
  /* on its way: the box stays until the answer, so what became of the message is always seen */
  const sending = saving.state === "loading";
  /* sent and about to close: nothing more is typed either, or it would be lost */
  const held = sending || saving.state === "success";
  const leave = useLeaveGuard(!tour && saving.state !== "success" && !!(subject.trim() || message.trim()), sending);
  const close = () => leave(onClose);
  const go = () => {
    if (tour || held) return;
    if (!subject.trim() || !message.trim()) return setProblem(w.errors.invalidSubject);
    void send(`/api/orders/${encodeURIComponent(orderId)}/email`, { subject, message }, () => {}, onClose);
  };
  const footer = (
    <>
      <StatefulButton type="button" onClick={go} state={saving.state} disabled={tour} title={tour ? demoOffText(lang) : undefined} loadingText={w.sending} successText={w.sent} className={sendBtn}>
        {w.send}
      </StatefulButton>
      <button type="button" onClick={close} disabled={sending} className={cancelBtn}>{w.cancel}</button>
    </>
  );
  return (
    <DashModal title={w.orderTitle(number)} onClose={close} locked={sending} footer={footer} labelId="order-message-title" closeLabel={w.close}>
      <div className="space-y-4">
        <p className="text-sm text-muted">{w.orderIntro}</p>
        {tour && <p className="rounded-xl bg-primary/10 px-4 py-3 text-sm text-primary">{w.tour}</p>}
        <p className="text-sm">
          <span className="font-semibold">{w.to}: </span>
          <bdi dir="ltr" className="text-muted">{email}</bdi>
        </p>
        <div>
          <label htmlFor="order-message-subject" className={label}>{w.subject}</label>
          <input id="order-message-subject" data-autofocus value={subject} readOnly={held} maxLength={CUSTOMER_MAIL_LIMITS.subject} onChange={(e) => (setSubject(e.target.value), saving.reset(), setProblem(""))} dir="auto" className={`${field} h-11`} />
        </div>
        <div>
          <label htmlFor="order-message-body" className={label}>{w.message}</label>
          <textarea id="order-message-body" value={message} readOnly={held} maxLength={CUSTOMER_MAIL_LIMITS.message} onChange={(e) => (setMessage(e.target.value), saving.reset(), setProblem(""))} rows={6} dir="auto" className={`${field} py-3`} />
        </div>
        {problem && <p role="alert" className="text-sm text-rose-600">{problem}</p>}
      </div>
    </DashModal>
  );
}

/** «رد» on a message from the store's contact form. `noticeId`: the bell's id of it on the server ("" in the tour);
    `canReply`: Bastah keeps the visitor's address; `replied`: replies it has had */
export function ContactReplyDialog({ lang, noticeId, name, contact, message, canReply, replied, tour, onClose, onReplied }: {
  lang: Lang; noticeId: string; name: string; contact: string; message: string; canReply: boolean; replied: number; tour: boolean; onClose: () => void; onReplied: (n: number) => void;
}) {
  const w = words[lang];
  const [reply, setReply] = useState("");
  const { saving, problem, setProblem, send } = useSend(lang);
  const full = replied >= CONTACT_REPLIES_MAX;
  const off = tour || !canReply || full;
  const sending = saving.state === "loading";
  /* sent and about to close: nothing more is typed either, or it would be lost */
  const held = sending || saving.state === "success";
  const leave = useLeaveGuard(!off && saving.state !== "success" && !!reply.trim(), sending);
  const close = () => leave(onClose);
  const go = () => {
    if (off || held) return;
    if (!reply.trim()) return setProblem(w.errors.invalid);
    void send(`/api/notifications/${encodeURIComponent(noticeId)}/reply`, { message: reply }, (d) => onReplied(Number(d.replied) || replied + 1), onClose);
  };
  const footer = (
    <>
      {canReply && !full && (
        <StatefulButton type="button" onClick={go} state={saving.state} disabled={tour} title={tour ? demoOffText(lang) : undefined} loadingText={w.sending} successText={w.sent} className={sendBtn}>
          {w.send}
        </StatefulButton>
      )}
      <button type="button" onClick={close} disabled={sending} className={cancelBtn}>{canReply && !full ? w.cancel : w.close}</button>
    </>
  );
  return (
    <DashModal title={w.replyTitle} onClose={close} locked={sending} footer={footer} labelId="contact-reply-title" closeLabel={w.close}>
      <div className="space-y-4">
        <div className="rounded-xl bg-soft px-4 py-3">
          <p className="text-sm">
            <span className="font-semibold">{w.from}: </span>
            <bdi dir="auto">{name}</bdi>
            {contact && (
              <>
                {" · "}
                <bdi dir="ltr" className="text-muted">{contact}</bdi>
              </>
            )}
          </p>
          <p className="mt-2 text-xs font-semibold text-muted">{w.theirMessage}</p>
          <p dir="auto" className="mt-1 whitespace-pre-line break-words text-sm">{message}</p>
        </div>
        {!canReply ? (
          <p className="text-sm text-muted">{w.noAddress}</p>
        ) : full ? (
          <p className="text-sm text-muted">{w.repliedEnough}</p>
        ) : (
          <>
            <p className="text-sm text-muted">{w.replyIntro}</p>
            {tour && <p className="rounded-xl bg-primary/10 px-4 py-3 text-sm text-primary">{w.tour}</p>}
            {replied > 0 && <p className="text-sm font-semibold text-success">{w.replied(replied)}</p>}
            <div>
              <label htmlFor="contact-reply-body" className={label}>{w.yourReply}</label>
              <textarea id="contact-reply-body" data-autofocus value={reply} readOnly={held} maxLength={CUSTOMER_MAIL_LIMITS.message} onChange={(e) => (setReply(e.target.value), saving.reset(), setProblem(""))} rows={6} dir="auto" className={`${field} py-3`} />
            </div>
            {problem && <p role="alert" className="text-sm text-rose-600">{problem}</p>}
          </>
        )}
      </div>
    </DashModal>
  );
}
