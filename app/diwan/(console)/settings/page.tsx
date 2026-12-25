"use client";

import { useState } from "react";
import { LIMITS, okLevels, okSupportEmail, wholeIn, okSupportNumber, type PlatformSettings, type SettingKey, type SupportContact } from "@/components/diwan/platformSettings";
import { replyWithin, supportLinks } from "@/components/platformPublic";
import { latin } from "@/components/digits";
import { typedMoney } from "@/components/records";
import { askConfirm } from "@/components/diwan/dialogs";
import { countNum } from "@/components/arCount";
import { Btn, card, field, Loaded, PageHead, send, useApi, useFmt, useT } from "@/components/diwan/ui";
import { SettingsSkeleton } from "@/components/diwan/skeletons";
import { saveFail, saveFailWords } from "@/components/diwan/saveFail";
import MediaTakedown from "@/components/diwan/MediaTakedown";
import { Payments } from "./Payments";
import { PlansCard } from "./PlansCard";
import { LegalTemplates } from "./LegalTemplates";
import { CampaignLimitsCard, CampaignTracking, CartReminders, CouponGuesses, DiscountSwitches } from "./marketingCards";
import { InvoiceEmails, OrderArchive, OrderNotices, OrderReturnsCard } from "./orderCards";
import { type Entry, OnOffLine, Section, Switch, useBox, useSaver } from "./parts";
import { BestSellingSetting, CampaignOpens, CustomDomains, EmailCheckout, InvoiceMarks, InvoicePrinting, MegaMenuSetting, NewOrderPopup, ProductAlerts, ProductColours, SetupAutoOpen, StoreEnglish, StoreQr, TwoStepPhone } from "./switchCards";

/* Platform settings (owners): the ways to pay, how merchants reach Bastah support, the policy templates (the text of every automated policy; locked: see LegalTemplates), the info pages editor's switches and the
   starter template (edited in the store designer). Each setting has its own form and its own Save, checked again by the
   server, and every save is written to the activity log with what it was before. Bastah Ship has its own page
   (/diwan/ship); the free themes and the search engine defaults are set in the code (components/platformDefaults.ts).
   The merchant pages and the stores read them (components/platformPublic.ts; the server re-checks prices and ways to pay),
   so a save here reaches them: open pages pick it up within a minute or when their tab comes back into view. */

type Data = {
  settings: { [K in SettingKey]: Entry<K> };
  template: { updatedAt: string; by: string | null; version: string } | null;
  /* whether the signed-in staff member could unlock the legal pages: an owner, with a password of his own */
  legal: { owner: boolean; hasPassword: boolean };
};

export default function SettingsPage() {
  const t = useT();
  const s = useApi<Data>("/api/diwan/settings");
  return (
    <div>
      <PageHead title={t("Platform settings", "إعدادات المنصة")} sub={t("What every store on Bastah starts with and can choose from.", "ما تبدأ به كل المتاجر في بسطة وما تستطيع الاختيار منه.")} />
      <Loaded s={s} skeleton={<SettingsSkeleton />}>
        {(d) => (
          <div className="grid items-start gap-6 xl:grid-cols-2">
            {/* the ways to pay take the whole width: three cards side by side, each with room for its two notes */}
            <div className="xl:col-span-2">
              <Payments e={d.settings.payment_methods} />
            </div>
            <TemplateCard info={d.template} onChange={s.reload} />
            {/* how merchants reach support and how soon it answers, one above the other */}
            <div className="grid items-start gap-6">
              <Support e={d.settings.support_contact} />
              <ReplyTime e={d.settings.support_reply_hours} />
              {/* the merchants' order archive: on or off, and the time delivered orders leave the board by default */}
              <OrderArchive e={d.settings.order_archive} />
              <OrderReturnsCard e={d.settings.order_returns} />
              <InvoicePrinting e={d.settings.invoice_printing} />
              <InvoiceMarks e={d.settings.invoice_marks} />
              <InvoiceEmails e={d.settings.invoice_emails} />
              <NewOrderPopup e={d.settings.new_order_popup} />
              <EmailCheckout e={d.settings.email_checkout} />
              <ProductAlerts e={d.settings.product_alerts} />
              <StoreQr e={d.settings.store_qr} />
              <SetupAutoOpen e={d.settings.setup_auto_open} />
              <TwoStepPhone e={d.settings.two_step_phone} />
              <SmsDailyCap e={d.settings.sms_daily_cap} />
              <InstagramImport e={d.settings.instagram_import} />
              <CustomDomains e={d.settings.custom_domains} />
              <StoreEnglish e={d.settings.store_english} />
              <ProductColours e={d.settings.product_colours} />
              <MegaMenuSetting e={d.settings.mega_menu} />
              <BestSellingSetting e={d.settings.best_selling} />
              <InfoPagesEditor e={d.settings.info_pages} />
              <CampaignOpens e={d.settings.merchant_campaign_opens} />
              <HeardAboutCard e={d.settings.heard_about} />
            </div>
            {/* the delivered orders each Bastah Card needs, the same for every store */}
            <BastahCards e={d.settings.bastah_card} />
            {/* what the merchant's home page offers on top of its figures: his own goal colour, the change badges */}
            <HomeOptions e={d.settings.home_options} />
            {/* the emails a store's customer gets after each step of his order, and whether campaigns count opens and
                clicks: each its own switch, for every store (merchants see only what is on here) */}
            <OrderNotices e={d.settings.order_notices} />
            <CampaignTracking e={d.settings.campaign_tracking} />
            {/* how many campaigns a store can start in a day, and the days between two to the same customer */}
            {/* the three plans: their prices and limits, the free start and what happens after "paid until" */}
            <div id="plans" className="min-w-0 scroll-mt-24 xl:col-span-2">
              <PlansCard e={d.settings.plans} />
            </div>
            <CampaignLimitsCard e={d.settings.campaign_limits} />
            {/* the sales tax rates merchants registered for sales tax choose for their products, and the standard one */}
            <SalesTaxCard e={d.settings.sales_tax} />
            {/* the merchant Reports page's newer parts, each on or off for every store */}
            <ReportsSwitches e={d.settings.reports_features} />
            {/* the Discounts page's kinds and options, each on or off for every store */}
            <div className="xl:col-span-2">
              <DiscountSwitches e={d.settings.discount_features} />
            </div>
            <div className="xl:col-span-2">
              <LegalTemplates e={d.settings.store_legal_templates} legal={d.legal} />
            </div>
            {/* whether merchants can email reminders of abandoned carts, and the page's «remind all» button */}
            <CartReminders e={d.settings.cart_reminders} />
            {/* how many wrong discount codes a visitor can try before he is blocked for a while */}
            <CouponGuesses e={d.settings.coupon_guesses} />
            {/* one store file taken down for good (an ID card uploaded by mistake): components/diwan/MediaTakedown.tsx */}
            <MediaTakedown />
          </div>
        )}
      </Loaded>
    </div>
  );
}

/* Bastah support's phone, WhatsApp and email: the one copy the suspended-store page and the website's contact lines show
   (they read it from /api/platform/settings on each visit). An empty field hides that way everywhere; the preview below
   is what a suspended merchant sees with what is typed now. */
function Support({ e }: { e: Entry<"support_contact"> }) {
  const t = useT();
  const s = useSaver("support_contact", e);
  const set = (part: Partial<SupportContact>) => s.setValue({ ...s.value, ...part });
  const bad = { phone: !okSupportNumber(s.value.phone), whatsapp: !okSupportNumber(s.value.whatsapp), email: !okSupportEmail(s.value.email) };
  /* only what would pass the server's check is previewed */
  const v = s.value;
  const shown = supportLinks({ support_contact: { phone: bad.phone ? "" : v.phone, whatsapp: bad.whatsapp ? "" : v.whatsapp, email: bad.email ? "" : v.email.trim() } });
  const fields = [
    ["phone", t("Phone", "الهاتف"), "+962 6 500 0000", t("8 to 15 digits; spaces and + are fine.", "من 8 إلى 15 رقمًا؛ يمكن استخدام المسافات و+.")],
    ["whatsapp", t("WhatsApp", "واتساب"), "+962 79 000 0000", t("8 to 15 digits; spaces and + are fine.", "من 8 إلى 15 رقمًا؛ يمكن استخدام المسافات و+.")],
    ["email", t("Email", "البريد الإلكتروني"), "support@example.com", t("That is not an email address.", "هذا ليس عنوان بريد إلكتروني.")],
  ] as const;
  const chip = "inline-flex h-9 items-center rounded-lg px-3 text-xs font-semibold";
  return (
    <Section
      title={t("Support contact", "التواصل مع الدعم")}
      sub={t("How merchants reach Bastah's team: on the suspended-store page and in the website's contact lines. Leave one empty to hide it.", "كيف يصل التجار إلى فريق بسطة: في صفحة المتجر الموقوف وفي بيانات التواصل على الموقع. اترك أيًّا منها فارغًا لإخفائه.")}
      s={s}
      onSave={() => s.save()}
    >
      {fields.map(([k, label, example, problem]) => (
        <div key={k}>
          <label htmlFor={`support-${k}`} className="mb-1 block text-xs font-semibold text-muted">{label}</label>
          <input
            id={`support-${k}`}
            dir="ltr"
            type={k === "email" ? "email" : "tel"}
            inputMode={k === "email" ? "email" : "tel"}
            className={field}
            maxLength={k === "email" ? LIMITS.supportEmail : LIMITS.supportNumber}
            placeholder={example}
            value={s.value[k]}
            aria-invalid={bad[k]}
            aria-describedby={bad[k] ? `support-${k}-bad` : undefined}
            onChange={(x) => set({ [k]: x.target.value })}
          />
          {bad[k] && <p id={`support-${k}-bad`} className="mt-1 text-xs text-red-600">{problem}</p>}
        </div>
      ))}
      {/* what the suspended-store page shows with these values */}
      <div className="rounded-xl bg-soft/70 p-3">
        <p className="text-xs font-semibold text-muted">{t("A suspended merchant sees", "يرى التاجر الموقوف متجره")}</p>
        {shown.tel || shown.whatsapp || shown.mailto ? (
          <div className="mt-2 flex flex-wrap gap-2">
            {shown.tel && <span className={`${chip} bg-ink text-onink`}>{t("Call", "اتصال")}&nbsp;<span dir="ltr">{shown.phone}</span></span>}
            {/* WhatsApp's own green #25D366 (a third-party colour, owner 16 Dec 2026) with Dark words: 8.5:1, where white would be 2:1 */}
            {shown.whatsapp && <span className={`${chip} bg-[#25D366] text-fg`}>{t("WhatsApp", "واتساب")}</span>}
            {shown.mailto && <span className={`${chip} ring-1 ring-fg/15`} dir="ltr">{shown.email}</span>}
          </div>
        ) : (
          <p className="mt-1 text-sm">{t("No way to reach support: only “To sort this out, contact Bastah's support team.”", "لا توجد طريقة للتواصل مع الدعم: تظهر فقط عبارة «لحلّ الأمر تواصل مع فريق دعم بسطة.»")}</p>
        )}
      </div>
    </Section>
  );
}

/* How soon Bastah's support usually answers a ticket, in hours: the merchant Support page says "We usually reply within N
   hours." (components/platformPublic.ts replyWithin, previewed here with the same words). The server refuses anything
   but a whole number from 1 to 168. */
function ReplyTime({ e }: { e: Entry<"support_reply_hours"> }) {
  const t = useT();
  const s = useSaver("support_reply_hours", e);
  /* the box keeps what is typed (even half written); the saved value changes only on Save */
  const [text, setText] = useBox(s, String);
  const typed = latin(text).trim();
  const n = /^\d{1,3}$/.test(typed) ? Number(typed) : NaN;
  const ok = Number.isInteger(n) && n >= LIMITS.replyHoursMin && n <= LIMITS.replyHoursMax;
  return (
    <Section
      title={t("Support reply time", "مدة الرد على الدعم")}
      sub={t("How soon Bastah's team usually answers a ticket. Merchants see it at the top of their Support page.", "المدة التي يرد خلالها فريق بسطة عادةً على التذكرة. يراها التاجر أعلى صفحة الدعم.")}
      s={s}
      /* a value that fails the rules is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save(ok ? n : NaN)}
    >
      <div>
        <label htmlFor="support-reply-hours" className="mb-1 block text-xs font-semibold text-muted">{t("Hours", "الساعات")}</label>
        <input
          id="support-reply-hours"
          dir="ltr"
          type="text"
          inputMode="numeric"
          maxLength={3}
          className={`${field} w-32`}
          value={text}
          aria-invalid={!ok}
          aria-describedby={ok ? undefined : "support-reply-hours-bad"}
          onChange={(x) => setText(x.target.value)}
        />
        {!ok && <p id="support-reply-hours-bad" className="mt-1 text-xs text-red-600">{t("A whole number of hours from 1 to 168 (one week).", "عدد ساعات صحيح من 1 إلى 168 (أسبوع).")}</p>}
      </div>
      <div className="rounded-xl bg-soft/70 p-3">
        <p className="text-xs font-semibold text-muted">{t("Merchants see", "يرى التاجر")}</p>
        <p className="mt-1 text-sm" dir="ltr">{replyWithin(ok ? n : s.value, "en")}</p>
        <p className="mt-0.5 text-sm" dir="rtl">{replyWithin(ok ? n : s.value, "ar")}</p>
      </div>
    </Section>
  );
}

/* Sales tax (VAT) rates (owner, 19 Dec 2026; components/reportFacts.ts): the rates a merchant registered for sales tax
   can choose for a product, and the standard one a product has while he chose none. Each order line keeps its rate when
   it is sold, so a change here reaches only lines sold after it. Sample values: the owner confirms them with an
   accountant. */
function SalesTaxCard({ e }: { e: Entry<"sales_tax"> }) {
  const t = useT();
  const s = useSaver("sales_tax", e);
  /* rates are typed as percents ("16, 8, 0"), kept in hundredths of a percent */
  const pct = (bp: number) => String(bp / 100);
  const bpOf = (x: string): number | null => {
    const m = latin(x).trim();
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(m)) return null;
    const bp = Math.round(Number(m) * 100);
    return bp <= 10_000 ? bp : null;
  };
  const asText = (x: typeof s.value) => ({ rates: x.rates.map(pct).join(", "), standard: pct(x.standard) });
  const [typed, setTyped] = useBox(s, asText);
  const parts = typed.rates.split(/[,،]/).map((x) => x.trim()).filter(Boolean);
  const rates = parts.map(bpOf);
  const ratesBad = !parts.length || parts.length > LIMITS.taxRates || rates.some((r) => r === null) || new Set(rates).size !== rates.length;
  const standard = bpOf(typed.standard);
  const standardBad = standard === null || (!ratesBad && !rates.includes(standard));
  return (
    <Section
      title={t("Sales tax (VAT) rates", "نسب ضريبة المبيعات")}
      sub={t(
        "Only stores registered for sales tax (a tax number in their invoice settings) use these. Prices include the tax. Each product can have one of the rates; a product with none chosen has the standard rate. An order line keeps its rate when it is sold, so a change here only reaches what is sold after it.",
        "تستخدمها فقط المتاجر المسجّلة في ضريبة المبيعات (رقم ضريبي في إعدادات فواتيرها). الأسعار شاملة الضريبة. لكل منتج نسبة من هذه النسب، والمنتج الذي لم تُختر له نسبة يأخذ النسبة الأساسية. يحفظ كل سطر في الطلب نسبته عند البيع، فلا يصل التغيير هنا إلا إلى ما يُباع بعده.",
      )}
      s={s}
      /* a value that fails the rules is still sent, so the server refuses it and the card says so */
      onSave={() => void s.save({ rates: rates.map((r) => r ?? NaN), standard: standard ?? NaN })}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="sales-tax-rates" className="mb-1 block text-xs font-semibold text-muted">{t("Rates (%), separated by commas", "النسب (%)، تفصل بينها فواصل")}</label>
          <input
            id="sales-tax-rates"
            dir="ltr"
            type="text"
            inputMode="decimal"
            maxLength={80}
            className={`${field} w-full`}
            value={typed.rates}
            aria-invalid={ratesBad}
            aria-describedby={ratesBad ? "sales-tax-rates-bad" : undefined}
            onChange={(x) => setTyped((o) => ({ ...o, rates: latin(x.target.value) }))}
          />
          {ratesBad && <p id="sales-tax-rates-bad" className="mt-1 text-xs text-red-600">{t(`1 to ${LIMITS.taxRates} different percents from 0 to 100, up to two decimals.`, `من 1 إلى ${LIMITS.taxRates} نسبة مختلفة من 0 إلى 100، حتى منزلتين عشريتين.`)}</p>}
        </div>
        <div>
          <label htmlFor="sales-tax-standard" className="mb-1 block text-xs font-semibold text-muted">{t("Standard rate (%)", "النسبة الأساسية (%)")}</label>
          <input
            id="sales-tax-standard"
            dir="ltr"
            type="text"
            inputMode="decimal"
            className={`${field} w-32`}
            value={typed.standard}
            aria-invalid={standardBad}
            aria-describedby={standardBad ? "sales-tax-standard-bad" : undefined}
            onChange={(x) => setTyped((o) => ({ ...o, standard: typedMoney(x.target.value, 2) }))}
          />
          {standardBad && <p id="sales-tax-standard-bad" className="mt-1 text-xs text-red-600">{t("One of the rates above.", "إحدى النسب أعلاه.")}</p>}
        </div>
      </div>
      <p className="text-xs text-muted">{t("Sample rates (16% standard): confirm them with an accountant.", "نسب للتجربة (16% أساسية): تأكد منها مع محاسب.")}</p>
    </Section>
  );
}

/* The most WhatsApp messages Bastah sends in a day, all stores and accounts together (server/whatsapp.ts counts every
   one), so nobody can spend the WhatsApp credit by asking for code after code. Its setting keeps its first key,
   sms_daily_cap. Past it, a 2-step code goes to the account's email
   instead (server/twoStep.ts). A sample number, not decided. */
function SmsDailyCap({ e }: { e: Entry<"sms_daily_cap"> }) {
  const t = useT();
  const s = useSaver("sms_daily_cap", e);
  /* the box keeps what is typed; the saved value changes only on Save */
  const [text, setText] = useBox(s, (x) => String(x.perDay));
  const typed = latin(text).trim();
  const n = /^\d{1,6}$/.test(typed) ? Number(typed) : NaN;
  const ok = Number.isInteger(n) && n >= 1 && n <= LIMITS.smsPerDayMax;
  return (
    <Section
      title={t("WhatsApp messages a day", "رسائل واتساب في اليوم")}
      sub={t(
        "The most WhatsApp messages Bastah sends in a day, for all stores together, so nobody can run up the WhatsApp bill by asking for code after code. Past it, no WhatsApp message goes out that day: a 2-step code goes to the merchant's email instead.",
        "أكثر عدد من رسائل واتساب ترسله بسطة في اليوم لكل المتاجر معًا، حتى لا يستطيع أحد رفع تكلفة واتساب بطلب رمز بعد رمز. بعده لا تُرسل أي رسالة واتساب في ذلك اليوم: يصل رمز التحقق بخطوتين إلى البريد الإلكتروني للتاجر بدلها.",
      )}
      s={s}
      /* a number that fails the rules is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save({ perDay: ok ? n : NaN })}
    >
      <div>
        <label htmlFor="sms-per-day" className="mb-1 block text-xs font-semibold text-muted">{t("Most WhatsApp messages in a day", "أكثر عدد من رسائل واتساب في اليوم")}</label>
        <input
          id="sms-per-day"
          dir="ltr"
          type="text"
          inputMode="numeric"
          maxLength={6}
          className={`${field} w-32`}
          value={text}
          aria-invalid={!ok}
          aria-describedby={ok ? undefined : "sms-per-day-bad"}
          onChange={(x) => setText(x.target.value)}
        />
        {!ok && <p id="sms-per-day-bad" className="mt-1 text-xs text-red-600">{t(`A whole number from 1 to ${countNum(LIMITS.smsPerDayMax)}.`, `عدد صحيح من 1 إلى ${countNum(LIMITS.smsPerDayMax)}.`)}</p>}
        <p className="mt-1 text-xs text-muted">{t("A sample value, not decided yet.", "قيمة مبدئية، لم تُحسم بعد.")}</p>
      </div>
    </Section>
  );
}

/* The Products page's «استيراد من إنستغرام» / "Import from Instagram" (owner, 15 Dec 2026; components/InstagramImport.tsx):
   on or off for every store (off: the button is gone and app/api/instagram refuses every call), and the most posts read
   from a merchant's account to pick from, which is also the most one import adds. A sample number, not decided. */
function InstagramImport({ e }: { e: Entry<"instagram_import"> }) {
  const t = useT();
  const s = useSaver("instagram_import", e);
  const v = s.value;
  const name = t("Import from Instagram", "الاستيراد من إنستغرام");
  /* the box keeps what is typed; the saved value changes only on Save */
  const [posts, setPosts] = useBox(s, (x) => String(x.maxPosts));
  const n = wholeIn(posts, 1, LIMITS.instagramPostsMax);
  return (
    <Section
      title={name}
      sub={t(
        "Merchants connect their Instagram business or creator account with an access token, pick from their posts and add them as hidden products in one go: the caption's first line becomes the name, the rest the description, the post's pictures the product's pictures.",
        "يربط التاجر حساب إنستغرام التجاري أو حساب صانع المحتوى برمز وصول، ويختار من منشوراته ويضيفها منتجات مخفية دفعة واحدة: السطر الأول من الوصف يصبح اسم المنتج، والباقي وصفه، وصور المنشور صور المنتج.",
      )}
      s={s}
      /* a number that fails the rules is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save({ on: v.on, maxPosts: n ?? NaN })}
    >
      <OnOffLine on={v.on} name={name} onFlip={() => s.setValue({ ...v, on: !v.on })} />
      <div>
        <label htmlFor="instagram-max-posts" className="mb-1 block text-xs font-semibold text-muted">
          {t("Most posts shown and imported at a time", "أكثر عدد من المنشورات يُعرض ويُستورد في المرة الواحدة")}
        </label>
        <input
          id="instagram-max-posts"
          dir="ltr"
          type="text"
          inputMode="numeric"
          maxLength={5}
          className={`${field} w-32`}
          value={posts}
          aria-invalid={n === null}
          aria-describedby={n === null ? "instagram-max-posts-bad" : undefined}
          onChange={(x) => setPosts(latin(x.target.value))}
        />
        {n === null && <p id="instagram-max-posts-bad" className="mt-1 text-xs text-red-600">{t(`A whole number from 1 to ${countNum(LIMITS.instagramPostsMax)}.`, `عدد صحيح من 1 إلى ${countNum(LIMITS.instagramPostsMax)}.`)}</p>}
        <p className="mt-1 text-xs text-muted">{t("The newest posts first. A sample value, not decided yet.", "الأحدث أولًا. قيمة مبدئية، لم تُحسم بعد.")}</p>
      </div>
    </Section>
  );
}

/* The merchant's info pages editor («السياسات» / «الصفحات», components/InfoPages.tsx), one switch per part (owner's rule,
   13 Dec 2026: every new option can be switched off here). Each is kept by the server too (server/infoPages.ts on a save,
   platformSettings.ts pagesForShow when a store shows its pages), so switching one off takes it away everywhere at once:
   - the formatting bar: off, merchants write plain text and every store page shows its plain text
   - «استخدم السياسة التلقائية»: off, the switch is gone and each policy shows the text it has saved
   - «+ سياسة جديدة»: off, the button is gone and a policy of his own is listed as an ordinary page */
function InfoPagesEditor({ e }: { e: Entry<"info_pages"> }) {
  const t = useT();
  const s = useSaver("info_pages", e);
  const rows: { k: keyof PlatformSettings["info_pages"]; name: string; sub: string }[] = [
    { k: "rich", name: t("Formatting bar", "شريط التنسيق"), sub: t("Headings, bold, links and lists in a page's text.", "العناوين والخط العريض والروابط والقوائم في نص الصفحة.") },
    { k: "auto", name: t("Use automated policy", "استخدم السياسة التلقائية"), sub: t("The return, terms and privacy policies can follow the templates below.", "تتبع سياسات الاسترجاع والشروط والخصوصية القوالب أدناه.") },
    { k: "ownPolicies", name: t("New policy", "سياسة جديدة"), sub: t("Merchants add policies of their own beside the three.", "يضيف التاجر سياسات خاصة به بجانب السياسات الثلاث.") },
  ];
  return (
    <Section
      title={t("Info pages editor", "محرر الصفحات التعريفية")}
      sub={t("What merchants can use when they write their policies and pages.", "ما يستطيع التاجر استخدامه عندما يكتب سياساته وصفحاته.")}
      s={s}
      onSave={() => void s.save()}
    >
      <div className="divide-y divide-fg/10">
        {rows.map((r) => {
          const on = s.value[r.k];
          return (
            <div key={r.k} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{r.name}</p>
                <p className="text-xs text-muted">{r.sub}</p>
              </div>
              <Switch on={on} label={r.name} onFlip={() => s.setValue({ ...s.value, [r.k]: !on })} />
            </div>
          );
        })}
      </div>
    </Section>
  );
}

/* The «كيف سمعت عن بسطة؟» / "How did you hear about Bastah?" pop-up a new merchant gets once after he is signed in
   (components/HeardAbout.tsx, owner 15 Dec 2026): on or off (the server refuses answers while off), the choices he can
   tap (each keeps its id, so answers stay counted under it when its words change; a removed choice's answers still count
   on the Funnel page, by id), and the «أخرى» choice with his own short line. The answers: Funnel page, and each store's
   page. */
function HeardAboutCard({ e }: { e: Entry<"heard_about"> }) {
  const t = useT();
  const s = useSaver("heard_about", e);
  const v = s.value;
  const name = t("“How did you hear about Bastah?”", "«كيف سمعت عن بسطة؟»");
  const set = (part: Partial<typeof v>) => s.setValue({ ...v, ...part });
  /* a new choice gets an id of its own now; empty rows are left out when saved */
  const add = () => set({ choices: [...v.choices, { id: `c-${Date.now().toString(36)}`, en: "", ar: "" }] });
  const save = () => void s.save({ ...v, choices: v.choices.filter((c) => c.en.trim() || c.ar.trim()) });
  return (
    <Section
      title={name}
      sub={t(
        "A short question a new merchant gets once, right after signing in, before the 2-step sign-in ask. One tap answers, and he can skip it. Accounts made before it are never asked. The answers are on the Funnel page and each store's page.",
        "سؤال قصير يظهر للتاجر الجديد مرة واحدة بعد تسجيل دخوله، قبل طلب التحقق بخطوتين. يجيب بلمسة واحدة ويستطيع تخطيه. لا يُسأل أصحاب الحسابات الأقدم منه. الإجابات في صفحة مراحل البدء وفي صفحة كل متجر.",
      )}
      s={s}
      onSave={save}
    >
      <OnOffLine on={v.on} name={name} onFlip={() => set({ on: !v.on })} />
      <div>
        <p className="mb-1 text-xs text-muted">{t("The choices, in order (English, Arabic)", "الخيارات بالترتيب (إنجليزي، عربي)")}</p>
        <div className="space-y-2">
          {v.choices.map((c, i) => (
            <div key={c.id} className="flex items-center gap-2">
              <input aria-label={`${t("Choice", "خيار")} ${i + 1} (${t("English", "إنجليزي")})`} dir="ltr" className={field} maxLength={LIMITS.heardChoice} value={c.en} onChange={(x) => set({ choices: v.choices.map((y, j) => (j === i ? { ...y, en: x.target.value } : y)) })} />
              <input aria-label={`${t("Choice", "خيار")} ${i + 1} (${t("Arabic", "عربي")})`} dir="rtl" className={field} maxLength={LIMITS.heardChoice} value={c.ar} onChange={(x) => set({ choices: v.choices.map((y, j) => (j === i ? { ...y, ar: x.target.value } : y)) })} />
              {v.choices.length > 1 && (
                <button type="button" onClick={() => set({ choices: v.choices.filter((_, j) => j !== i) })} className="shrink-0 text-sm text-red-600 hover:underline">
                  {t("Remove", "حذف")}
                </button>
              )}
            </div>
          ))}
          {v.choices.length < LIMITS.heardChoices && (
            <button type="button" onClick={add} className="text-sm font-semibold text-primary hover:underline">
              {t("+ Add a choice", "+ إضافة خيار")}
            </button>
          )}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <p className="flex-1 text-sm">
          <span className="font-semibold">{t("«Other» with his own words", "«أخرى» مع كتابة ما يريد")}</span>
          <span className="block text-xs text-muted">{t("Last in the list; the line he writes is optional.", "في آخر القائمة، وكتابة السطر اختيارية.")}</span>
        </p>
        <Switch on={v.other} label={t("«Other» with his own words", "«أخرى» مع كتابة ما يريد")} onFlip={() => set({ other: !v.other })} />
      </div>
    </Section>
  );
}

function TemplateCard({ info, onChange }: { info: Data["template"]; onChange: () => void }) {
  const t = useT();
  const f = useFmt();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const reset = async () => {
    const yes = await askConfirm({
      title: t("Back to the original design", "العودة إلى التصميم الأصلي"),
      body: t("New stores will start from Bastah's original design again. Continue?", "ستبدأ المتاجر الجديدة من تصميم بسطة الأصلي مجددًا. متابعة؟"),
    });
    if (!yes) return;
    setBusy(true);
    setErr("");
    const r = await send("/api/diwan/settings/template", "DELETE", { was: info?.version });
    setBusy(false);
    if (!r.ok)
      setErr(
        r.data?.result === "changed"
          ? t("Not done: another staff member saved a newer starter template meanwhile.", "لم يتم ذلك: حفظ أحد أعضاء الفريق قالبًا أساسيًا أحدث في هذه الأثناء.")
          : saveFailWords(t, saveFail(r)),
      );
    onChange();
  };
  return (
    <section className={card}>
      <h2 className="text-base font-bold">{t("Starter template", "القالب الأساسي")}</h2>
      <p className="mt-0.5 text-sm text-muted">{t("The design every new store begins with. It opens in the store designer, with sample products.", "التصميم الذي يبدأ به كل متجر جديد. يُفتح في مصمّم المتجر مع منتجات تجريبية.")}</p>
      <p className="mt-3 text-sm">
        {info ? t(`Saved ${f.dateTime(info.updatedAt)}${info.by ? ` by ${info.by}` : ""}.`, `حُفظ ${f.dateTime(info.updatedAt)}${info.by ? ` بواسطة ${info.by}` : ""}.`) : t("Not made yet: new stores start from the original design.", "لم يُعدّ بعد: تبدأ المتاجر الجديدة من التصميم الأصلي.")}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <a href="/design?template=1" target="_blank" rel="noreferrer" className="inline-flex h-10 items-center justify-center rounded-xl bg-ink px-4 text-sm font-semibold text-onink transition hover:bg-deep">
          {t("Edit the starter template", "تعديل القالب الأساسي")}
        </a>
        {info && <Btn kind="ghost" disabled={busy} onClick={reset}>{t("Back to the original design", "العودة إلى التصميم الأصلي")}</Btn>}
        {err && <p role="alert" className="w-full text-sm text-red-600">{err}</p>}
      </div>
    </section>
  );
}

/* The delivered orders each Bastah Card needs, the same for every store
   (owner, 14 Dec 2026) */
function BastahCards({ e }: { e: Entry<"bastah_card"> }) {
  const t = useT();
  const s = useSaver("bastah_card", e);
  const asText = (v: typeof e.value) => ({ silver: String(v.silver), gold: String(v.gold), black: String(v.black) });
  const [text, setText] = useBox(s, asText);
  const silver = wholeIn(text.silver, 1, LIMITS.levelMax);
  const gold = wholeIn(text.gold, 1, LIMITS.levelMax);
  const black = wholeIn(text.black, 1, LIMITS.levelMax);
  const levelsOk = silver !== null && gold !== null && black !== null && okLevels(silver, gold, black);
  const box = (k: keyof typeof text, label: string, bad: boolean, hint: string) => (
    <div>
      <label htmlFor={`card-${k}`} className="mb-1 block text-xs font-semibold text-muted">{label}</label>
      <input
        id={`card-${k}`}
        dir="ltr"
        type="text"
        inputMode="numeric"
        maxLength={6}
        className={`${field} w-32`}
        value={text[k]}
        aria-invalid={bad}
        onChange={(x) => setText((o) => ({ ...o, [k]: latin(x.target.value) }))}
      />
      {bad && <p className="mt-1 text-xs text-red-600">{hint}</p>}
    </div>
  );
  return (
    <Section
      title={t("Bastah Cards", "بطاقات بسطة")}
      sub={t(
        "The delivered orders each Bastah Card needs, the same for every store.",
        "الطلبات المُسلَّمة التي تحتاجها كل بطاقة من بطاقات بسطة، وهي واحدة لكل المتاجر.",
      )}
      s={s}
      /* numbers that fail the rules are still sent (NaN goes as null), so the server refuses them and the card says so */
      onSave={() => void s.save(levelsOk ? { silver, gold, black } : { silver: NaN, gold: NaN, black: NaN })}
    >
      <div className="flex flex-wrap gap-4">
        {box("silver", t("Silver card at", "البطاقة الفضية عند"), silver === null || !levelsOk, t("Silver below Gold below Royal.", "الفضية قبل الذهبية قبل الملكية."))}
        {box("gold", t("Gold card at", "البطاقة الذهبية عند"), gold === null, t("A whole number of orders.", "عدد طلبات صحيح."))}
        {box("black", t("Royal card at", "البطاقة الملكية عند"), black === null, t("A whole number of orders.", "عدد طلبات صحيح."))}
      </div>
      <p className="text-xs text-muted">
        {t(
          "The Purple card is the start. Perks soon.",
          "البطاقة البنفسجية هي البداية. مزايا قريبًا.",
        )}
      </p>
    </Section>
  );
}

/* The merchant home page's extras (components/Dashboard.tsx), each on or off: his own colour for the monthly goal's bar
   (off: no colour box, every bar Dark to Royal, and the server keeps no colour) and the change badges on the month's
   figures (off: no badges). */
function HomeOptions({ e }: { e: Entry<"home_options"> }) {
  const t = useT();
  const s = useSaver("home_options", e);
  const v = s.value;
  const rows: { k: keyof typeof v; title: string; sub: string }[] = [
    {
      k: "changeBadges",
      title: t("Change badges", "شارات التغيّر"),
      sub: t("Each figure of the month summary shows its rise or fall from the same days of last month.", "يُظهر كل رقم في ملخص الشهر ارتفاعه أو انخفاضه عن الأيام نفسها من الشهر الماضي."),
    },
  ];
  return (
    <Section
      title={t("Merchant home page", "الصفحة الرئيسية للتاجر")}
      sub={t("What a merchant's home page offers besides its figures.", "ما تقدّمه الصفحة الرئيسية للتاجر إلى جانب أرقامه.")}
      s={s}
      onSave={() => void s.save(v)}
    >
      {rows.map((r) => (
        <div key={r.k} className="flex items-center justify-between gap-3 rounded-xl bg-soft/70 p-3">
          <span>
            <span className="block text-sm font-semibold">{r.title}</span>
            <span className="block text-xs text-muted">{r.sub}</span>
            <span className={`text-xs font-semibold ${v[r.k] ? "text-success" : "text-muted"}`}>{v[r.k] ? t("On", "مفعّل") : t("Off", "متوقف")}</span>
          </span>
          {/* from the value as it is now, so two quick clicks on the two switches both count */}
          <Switch on={v[r.k]} label={r.title} onFlip={() => s.setValue((now) => ({ ...now, [r.k]: !now[r.k] }))} />
        </div>
      ))}
    </Section>
  );
}

/* The merchant Reports page's newer parts (components/Reports.tsx), each on or off for every store. Off: the merchant
   doesn't see it, and the server refuses it (GET /api/visits leaves out the visits by hour; server/store/rules/reports.ts keeps no
   saved report list) */
function ReportsSwitches({ e }: { e: Entry<"reports_features"> }) {
  const t = useT();
  const s = useSaver("reports_features", e);
  const rows: { k: keyof PlatformSettings["reports_features"]; name: string; sub: string }[] = [
    {
      k: "activity",
      name: t("Your store's activity", "نشاط متجرك"),
      sub: t("The calendar and busiest times of orders, sales and visits.", "تقويم الطلبات والمبيعات والزيارات وأوقات الذروة."),
    },
    {
      k: "files",
      name: t("Create and manage reports", "إنشاء التقارير وإدارتها"),
      sub: t("Reports the merchant downloads as Excel (CSV) or PDF, kept to download again.", "تقارير ينزّلها التاجر بصيغة Excel (CSV) أو PDF، وتُحفظ لتنزيلها مرة أخرى."),
    },
  ];
  return (
    <Section
      title={t("Merchant reports", "تقارير التاجر")}
      sub={t("Switch a part of the merchants' Reports page on or off for every store.", "شغّل جزءًا من صفحة تقارير التاجر أو أوقفه لكل المتاجر.")}
      s={s}
      onSave={() => void s.save()}
    >
      {rows.map(({ k, name, sub }) => {
        const on = s.value[k];
        return (
          <div key={k} className={`flex items-center gap-3 rounded-2xl p-4 ring-1 transition ${on ? "bg-card ring-primary/40" : "bg-soft/60 ring-fg/10"}`}>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{name}</p>
              <p className="text-xs text-muted">{sub}</p>
              <p className={`mt-1 text-xs font-semibold ${on ? "text-success" : "text-muted"}`}>{on ? t("On", "مفعّل") : t("Off", "متوقف")}</p>
            </div>
            <Switch on={on} label={name} onFlip={() => s.setValue({ ...s.value, [k]: !on })} />
          </div>
        );
      })}
    </Section>
  );
}
