"use client";

import { DISCOUNT_FEATURES, LIMITS, wholeIn, type DiscountFeature } from "@/components/diwan/platformSettings";
import { latin } from "@/components/digits";
import { countNum } from "@/components/arCount";
import { field, useT } from "@/components/diwan/ui";
import { type Entry, OnOffLine, Section, Switch, SwitchRow, useBox, useSaver } from "./parts";

/* The cards about a store's marketing: cart reminders, campaigns and discounts */

/* Automatic reminders of abandoned carts (Marketing > Automatic reminders; owner, 16 Dec 2026: automatic only, no button
   that sends to all): whether any store's reminders go out, and the limits every store's keep. The numbers are samples,
   not decided. The sweep that sends them reads these each time (server/storeCarts.ts); the merchant's page offers only
   the steps they allow. */
export function CartReminders({ e }: { e: Entry<"cart_reminders"> }) {
  const t = useT();
  const s = useSaver("cart_reminders", e);
  const v = s.value;
  const name = t("Automatic cart reminders", "التذكيرات التلقائية للسلات");
  /* the boxes keep what is typed; the saved values change only on Save */
  type K = "max" | "gapHours" | "storeDay" | "addressDay";
  const [typed, setTyped] = useBox(s, (x): Record<K, string> => ({ max: String(x.max), gapHours: String(x.gapHours), storeDay: String(x.storeDay), addressDay: String(x.addressDay) }));
  const range: Record<K, [number, number]> = { max: [1, LIMITS.cartRemindMax], gapHours: [LIMITS.cartGapHoursMin, LIMITS.cartGapHoursMax], storeDay: [1, LIMITS.cartStoreDayMax], addressDay: [1, LIMITS.cartAddressDayMax] };
  const num = (k: K) => wholeIn(typed[k], range[k][0], range[k][1]);
  const rows: { k: K; label: string }[] = [
    { k: "max", label: t("Most reminders a cart gets", "أكثر عدد من التذكيرات تحصل عليه السلة") },
    { k: "gapHours", label: t("Least hours between two reminders of a cart", "أقل عدد ساعات بين تذكيرين للسلة نفسها") },
    { k: "storeDay", label: t("Most reminders a store sends in 24 hours", "أكثر عدد من التذكيرات يرسله المتجر في 24 ساعة") },
    { k: "addressDay", label: t("Most reminders one email address gets in 24 hours, from all stores", "أكثر عدد من التذكيرات يصل بريدًا واحدًا في 24 ساعة، من كل المتاجر") },
  ];
  return (
    <Section
      title={name}
      sub={t(
        "Each store turns its own automatic reminders on and picks when they go and what they say (Marketing > Automatic reminders). Off: no reminder goes out from any store, and the merchant's page says they are off.",
        "يشغّل كل متجر تذكيراته التلقائية بنفسه ويختار موعدها ومحتواها (التسويق > التذكيرات التلقائية). عند الإيقاف لا يُرسل أي تذكير من أي متجر، وتقول صفحة التاجر إنها متوقفة.",
      )}
      s={s}
      /* a number that fails the rules is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save({ on: v.on, max: num("max") ?? NaN, gapHours: num("gapHours") ?? NaN, storeDay: num("storeDay") ?? NaN, addressDay: num("addressDay") ?? NaN })}
    >
      <OnOffLine on={v.on} name={name} onFlip={() => s.setValue({ ...v, on: !v.on })} />
      <div className="grid gap-3 sm:grid-cols-2">
        {rows.map((r) => {
          const bad = num(r.k) === null;
          return (
            <div key={r.k}>
              <label htmlFor={`cart-rem-${r.k}`} className="mb-1 block text-xs font-semibold text-muted">{r.label}</label>
              <input
                id={`cart-rem-${r.k}`}
                dir="ltr"
                type="text"
                inputMode="numeric"
                maxLength={6}
                className={`${field} w-32`}
                value={typed[r.k]}
                aria-invalid={bad}
                aria-describedby={bad ? `cart-rem-${r.k}-bad` : undefined}
                onChange={(x) => setTyped((o) => ({ ...o, [r.k]: latin(x.target.value) }))}
              />
              {bad && <p id={`cart-rem-${r.k}-bad`} className="mt-1 text-xs text-red-600">{t(`A whole number from ${range[r.k][0]} to ${countNum(range[r.k][1])}.`, `عدد صحيح من ${range[r.k][0]} إلى ${countNum(range[r.k][1])}.`)}</p>}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted">{t("Sample values, not decided yet.", "قيم مبدئية، لم تُحسم بعد.")}</p>
    </Section>
  );
}

/* How often a store may send campaigns (server/campaigns.ts): one campaign in this many days. 3 is the owner's number
   (22 Dec 2026). */
export function CampaignLimitsCard({ e }: { e: Entry<"campaign_limits"> }) {
  const t = useT();
  const s = useSaver("campaign_limits", e);
  /* the box keeps what is typed; the saved value changes only on Save */
  const [typed, setTyped] = useBox(s, (x) => String(x.gapDays));
  const days = wholeIn(typed, 1, LIMITS.campaignGapDaysMax);
  return (
    <Section
      title={t("Store campaigns: how often", "حملات المتاجر: كم مرة")}
      sub={t(
        "Stops stores spamming their customers: a store can start one campaign, then the next only after the days set here. The merchant sees when.",
        "يمنع المتاجر من إغراق عملائها بالرسائل: يبدأ المتجر حملة واحدة، ثم التالية بعد عدد الأيام المحدد هنا فقط. ويرى التاجر موعدها.",
      )}
      s={s}
      /* a number that fails the rules is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save({ gapDays: days ?? NaN })}
    >
      <div>
        <label htmlFor="campaign-limit-days" className="mb-1 block text-xs font-semibold text-muted">{t("Days between two campaigns of the same store", "عدد الأيام بين حملتين للمتجر نفسه")}</label>
        <input
          id="campaign-limit-days"
          dir="ltr"
          type="text"
          inputMode="numeric"
          maxLength={3}
          className={`${field} w-32`}
          value={typed}
          aria-invalid={days === null}
          aria-describedby={days === null ? "campaign-limit-days-bad" : undefined}
          onChange={(x) => setTyped(latin(x.target.value))}
        />
        {days === null && <p id="campaign-limit-days-bad" className="mt-1 text-xs text-red-600">{t(`A whole number from 1 to ${LIMITS.campaignGapDaysMax}.`, `عدد صحيح من 1 إلى ${LIMITS.campaignGapDaysMax}.`)}</p>}
      </div>
      <p className="text-xs text-muted">{t("3 days is the owner's number.", "3 أيام رقم المالك.")}</p>
    </Section>
  );
}

/* The limit on guessing stores' discount codes (owner, decision #36, 17 Dec 2026; server/couponGuesses.ts): only wrong
   codes count and a right code is never refused for others' guesses. 10 wrong codes and 2 hours are the owner's numbers;
   the store ceiling is a sample. Wrong codes are counted per visitor at each store, never across all stores (owner, 17 Dec
   2026). */
export function CouponGuesses({ e }: { e: Entry<"coupon_guesses"> }) {
  const t = useT();
  const s = useSaver("coupon_guesses", e);
  /* the boxes keep what is typed; the saved values change only on Save */
  type K = "visitor" | "visitorStore" | "blockHours" | "store";
  const asText = (x: typeof s.value): Record<K, string> => ({ visitor: String(x.visitor), visitorStore: String(x.visitorStore), blockHours: String(x.blockHours), store: String(x.store) });
  const [typed, setTyped] = useBox(s, asText);
  const range: Record<K, number> = { visitor: LIMITS.couponWrongMax, visitorStore: LIMITS.couponWrongMax, blockHours: LIMITS.couponBlockHoursMax, store: LIMITS.couponStoreMax };
  const num = (k: K) => wholeIn(typed[k], 1, range[k]);
  /* no box for `visitor` (wrong codes at all stores together): counted per store only since 17 Dec 2026 (owner: "count
     per stores"; mobile carriers put many customers behind one address); its saved number is sent back unchanged */
  const rows: { k: K; label: string }[] = [
    { k: "visitorStore", label: t("Wrong codes one visitor can try at one store", "عدد الأكواد الخاطئة التي يجرّبها الزائر الواحد في متجر واحد") },
    { k: "blockHours", label: t("Hours he can't try a code after that", "عدد الساعات التي لا يستطيع فيها تجربة كود بعد ذلك") },
    { k: "store", label: t("Wrong codes at one store from all visitors in 15 minutes", "عدد الأكواد الخاطئة في متجر واحد من كل الزوار خلال 15 دقيقة") },
  ];
  return (
    <Section
      title={t("Wrong discount codes", "أكواد الخصم الخاطئة")}
      sub={t(
        "Stops people guessing a store's discount codes. Only wrong codes count, and a right code always works. Wrong codes are counted for each store on its own: a visitor who types too many wrong codes at a store can't try any code there for a while, and other stores are not affected. Past the store's own number, each visitor's next wrong code there blocks him at that store at once.",
        "يمنع تخمين أكواد خصم المتاجر. تُحسب الأكواد الخاطئة فقط، والكود الصحيح يعمل دائمًا. تُحسب الأكواد الخاطئة لكل متجر وحده: الزائر الذي يكتب أكوادًا خاطئة كثيرة في متجر لا يستطيع تجربة أي كود فيه لفترة، ولا تتأثر المتاجر الأخرى. وبعد تجاوز رقم المتجر نفسه، يُوقَف كل زائر عن هذا المتجر فور أول كود خاطئ يكتبه فيه.",
      )}
      s={s}
      /* a number that fails the rules is still sent (NaN goes as null), so the server refuses it and the card says so */
      onSave={() => void s.save({ visitor: s.value.visitor, visitorStore: num("visitorStore") ?? NaN, blockHours: num("blockHours") ?? NaN, store: num("store") ?? NaN })}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {rows.map((r) => {
          const bad = num(r.k) === null;
          return (
            <div key={r.k}>
              <label htmlFor={`coupon-guess-${r.k}`} className="mb-1 block text-xs font-semibold text-muted">{r.label}</label>
              <input
                id={`coupon-guess-${r.k}`}
                dir="ltr"
                type="text"
                inputMode="numeric"
                maxLength={6}
                className={`${field} w-32`}
                value={typed[r.k]}
                aria-invalid={bad}
                aria-describedby={bad ? `coupon-guess-${r.k}-bad` : undefined}
                onChange={(x) => setTyped((o) => ({ ...o, [r.k]: latin(x.target.value) }))}
              />
              {bad && <p id={`coupon-guess-${r.k}-bad`} className="mt-1 text-xs text-red-600">{t(`A whole number from 1 to ${countNum(range[r.k])}.`, `عدد صحيح من 1 إلى ${countNum(range[r.k])}.`)}</p>}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted">{t("10 wrong codes and 2 hours are the owner's numbers; the store number is a sample.", "10 أكواد خاطئة وساعتان أرقام المالك؛ رقم المتجر قيمة مبدئية.")}</p>
    </Section>
  );
}

/* The merchant's Discounts page («الخصومات»): its four kinds and its options, each one on or off for every store (owner's
   rule, 13 Dec 2026: every option the merchant has can be switched on and off here). Off: merchants don't see it on the
   page, and a discount that uses it is applied at no checkout, the server refusing it too (components/discounts.ts
   discountAllowed). Every one starts on (a sample value). */
const DISCOUNT_SWITCHES: Record<DiscountFeature, [en: string, ar: string, enSub: string, arSub: string]> = {
  prod: ["Amount off products", "خصم على منتجات", "A discount on chosen products or categories.", "خصم على منتجات أو أقسام محددة."],
  bxgy: ["Buy X get Y", "اشترِ X واحصل على Y", "Buy a set amount, get products at a discount or free.", "عند شراء كمية معيّنة، يحصل العميل على منتجات بخصم أو مجانًا."],
  order: ["Amount off the order", "خصم على الطلب", "A discount on the order total (next-order coupons too).", "خصم من إجمالي الطلب (وكوبونات الطلب القادم)."],
  ship: ["Free delivery", "توصيل مجاني", "Free delivery on the order (the old free delivery offer too).", "توصيل مجاني للطلب (وعرض التوصيل المجاني القديم)."],
  auto: ["Automatic discounts", "الخصومات التلقائية", "Applied by themselves, with no code to type.", "تُطبَّق وحدها، بلا كود يكتبه العميل."],
  who: ["Who can use it", "من يستطيع استخدامه", "Only new customers, or only returning ones.", "للعملاء الجدد فقط، أو للعائدين فقط."],
  oneEach: ["Once per customer", "مرة واحدة لكل عميل", "Known by the mobile number or email used at checkout.", "يُعرف برقم الجوال أو البريد المستخدم عند الدفع."],
  combine: ["Combining discounts", "الجمع مع خصومات أخرى", "Off: a cart gets one discount only (the code, or the best automatic one).", "متوقف: تحصل السلة على خصم واحد فقط (الكود، أو أفضل خصم تلقائي)."],
  cities: ["Free delivery to chosen cities", "توصيل مجاني لمدن محددة", "Free delivery limited to some cities.", "توصيل مجاني محصور في مدن معيّنة."],
  cap: ["Free delivery up to a fee", "توصيل مجاني حتى مبلغ معيّن", "Delivery fees over a set amount are not covered.", "لا يشمل رسوم التوصيل التي تزيد على مبلغ معيّن."],
  minQty: ["Minimum number of pieces", "حد أدنى لعدد القطع", "A minimum quantity of items instead of an amount.", "حد أدنى لعدد القطع بدل المبلغ."],
};

export function DiscountSwitches({ e }: { e: Entry<"discount_features"> }) {
  const t = useT();
  const s = useSaver("discount_features", e);
  return (
    <Section
      title={t("Discounts", "الخصومات")}
      sub={t("The kinds and options merchants have on their Discounts page. Off: they don't see it, and no checkout applies a discount that uses it.", "الأنواع والخيارات المتاحة للتاجر في صفحة الخصومات. متوقف: لا يراه التاجر، ولا يُطبَّق عند الدفع أي خصم يستخدمه.")}
      s={s}
      onSave={() => void s.save()}
    >
      <div className="grid gap-x-8 gap-y-3 md:grid-cols-2">
        {DISCOUNT_FEATURES.map((k) => {
          const on = s.value[k] !== false;
          const [en, ar, enSub, arSub] = DISCOUNT_SWITCHES[k];
          return (
            <div key={k} className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{t(en, ar)}</p>
                <p className="text-xs text-muted">{t(enSub, arSub)}</p>
              </div>
              <Switch on={on} label={t(en, ar)} onFlip={() => s.setValue({ ...s.value, [k]: !on })} />
            </div>
          );
        })}
      </div>
    </Section>
  );
}

/* Whether store campaigns count who opened them and who pressed their button (server/campaigns.ts) */
export function CampaignTracking({ e }: { e: Entry<"campaign_tracking"> }) {
  const t = useT();
  const s = useSaver("campaign_tracking", e);
  return (
    <Section
      title={t("Campaign opens and clicks", "فتح الحملات والنقر عليها")}
      sub={t(
        "Store campaigns show how many readers opened them and pressed their button (counts only, never who). Off: campaigns started from now carry no counting, and merchants see no Opened / Clicked numbers.",
        "تُظهر حملات المتاجر كم قارئًا فتحها وضغط زرّها (أعداد فقط، دون أسماء). إن أوقفته: لا تحمل الحملات التي تبدأ بعدها أي عدّ، ولا يرى التجار أرقام الفتح والنقر.",
      )}
      s={s}
      onSave={() => void s.save()}
    >
      <SwitchRow
        id="campaign-tracking"
        on={s.value.on}
        onChange={(v) => s.setValue({ on: v })}
        title={t("Count opens and clicks", "عدّ الفتح والنقر")}
        sub={t("Each campaign email carries an invisible picture and sends its button through Bastah.", "تحمل كل رسالة حملة صورة غير مرئية، ويمرّ زرّها عبر بسطة.")}
      />
    </Section>
  );
}
