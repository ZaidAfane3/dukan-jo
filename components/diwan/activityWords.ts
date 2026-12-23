import { PAY_WORDS } from "../orderWords";
/* The activity log in plain words. Diwan's log keeps what staff changed and their sign-ins, never what they only looked
   at (but for a merchant's contacts shown, "shop.contacts", the one reading of private details that is logged): the old "opened a page" lines (any "….view") and the half-way "password right, waiting for the code" stay in the database,
   which allows no deleting, but are left out of every list (HIDDEN_ACTIONS, read by the routes). */

export const HIDDEN_ACTIONS = ["staff.password_ok"];
/** SQL that leaves the hidden lines out (any "….view", and HIDDEN_ACTIONS), for a WHERE on audit_log as `l` or `a` */
export const SHOWN_SQL = (alias: string) => `(${alias}.action NOT LIKE '%.view' AND ${alias}.action NOT IN (${HIDDEN_ACTIONS.map((a) => `'${a}'`).join(", ")}))`;

const W: Record<string, [en: string, ar: string]> = {
  /* signing in */
  "staff.login": ["Signed in", "سجّل الدخول"],
  "staff.logout": ["Signed out", "سجّل الخروج"],
  "staff.login_failed": ["Sign-in failed", "فشل تسجيل الدخول"],
  "staff.code_failed": ["Wrong 2-step code", "رمز تحقق خاطئ"],
  "staff.confirm_failed": ["Wrong password for a staff change", "كلمة مرور خاطئة لتغيير في الفريق"],
  /* the emailed sign-in code (since 2026-11-22) */
  "staff.email_confirmed": ["Confirmed their email with a sign-in code", "أكّد بريده برمز الدخول"],
  "staff.email_changed": ["Changed their email", "غيّر بريده الإلكتروني"],
  "staff.2step_on": ["Turned on 2-step sign-in", "فعّل التحقق بخطوتين"],
  "staff.password_changed": ["Changed their password", "غيّر كلمة المرور"],
  /* remembered browsers (since 2026-11-22): a sign-in there says so in its details (server/activityDetail.ts) */
  "staff.devices_forgotten": ["Made their other browsers ask for a code again", "جعل متصفحاته الأخرى تطلب الرمز من جديد"],
  "staff.setup": ["Created the first owner", "أنشأ المالك الأول"],
  "staff.setup_wrong_key": ["Wrong setup key", "مفتاح إعداد خاطئ"],
  "staff.password_again_failed": ["Typed a wrong password to confirm a change", "كتب كلمة مرور خاطئة لتأكيد تغيير"],
  /* the team */
  "staff.add": ["Added a team member", "أضاف عضوًا للفريق"],
  "staff.role": ["Changed a member's role", "غيّر دور عضو"],
  "staff.deactivate": ["Removed a member's access", "أوقف دخول عضو"],
  "staff.reactivate": ["Gave a member access again", "أعاد دخول عضو"],
  "staff.reset_2step": ["Reset a member's 2-step sign-in", "أعاد ضبط التحقق بخطوتين لعضو"],
  "staff.reset_password": ["Reset a member's password", "أعاد ضبط كلمة مرور عضو"],
  "staff.email_fixed": ["Corrected a member's email before they confirmed it", "صحّح بريد عضو قبل أن يؤكّده"],
  /* stores */
  "shop.suspend": ["Suspended a store", "أوقف متجرًا"],
  "shop.reactivate": ["Reopened a store", "أعاد تشغيل متجر"],
  "shop.note": ["Added an internal note about a store", "أضاف ملاحظة داخلية عن متجر"],
  "shop.payment": ["Marked a payment as received", "سجّل دفعة"],
  /* testing D-5: a recorded payment corrected (the values before are in the line's details) */
  "shop.payment_edit": ["Corrected a recorded payment", "صحّح دفعة مسجّلة"],
  /* its plan or "paid until" changed (app/api/diwan/shops/[id]/plan) */
  "shop.plan": ["Changed a store's plan", "غيّر باقة متجر"],
  "shop.totp.off": ["Turned off a merchant's 2-step sign-in", "أوقف التحقق بخطوتين لتاجر"],
  /* "Show contacts" (security F08): a merchant's email and mobile shown, after the staff member's password */
  "shop.contacts": ["Looked at a merchant's email and mobile", "اطّلع على بريد تاجر وجواله"],
  /* no longer written ("Log in as merchant" was removed on 2026-11-16); kept so older log lines still read in words */
  "shop.impersonate.start": ["Opened a store as its merchant", "دخل متجرًا كتاجر"],
  "shop.impersonate.end": ["Left a store opened as its merchant", "خرج من متجر دخله كتاجر"],
  "shops.export": ["Exported the store list", "صدّر قائمة المتاجر"],
  "payments.export": ["Exported payments", "صدّر المدفوعات"],
  /* no longer written either (the subscriptions list is gone); kept for older log lines */
  "subscriptions.export": ["Exported subscriptions", "صدّر الاشتراكات"],
  /* support */
  "ticket.reply": ["Replied to a ticket", "ردّ على تذكرة"],
  "ticket.note": ["Added a team note to a ticket", "أضاف ملاحظة داخلية لتذكرة"],
  "ticket.update": ["Changed a ticket", "عدّل تذكرة"],
  "tickets.canned.save": ["Saved the ready replies", "حفظ الردود الجاهزة"],
  "complaint.add": ["Added a store report", "أضاف بلاغًا عن متجر"],
  "complaint.update": ["Changed a store report", "عدّل بلاغًا عن متجر"],
  /* written by Bastah itself, not by staff: a store got more customer reports in an hour than are kept (app/api/store-reports) */
  "store_report.over_cap": ["Too many customer reports about this store in an hour: the ones after the first 30 were not kept", "بلاغات عملاء كثيرة عن هذا المتجر خلال ساعة: لم تُحفظ البلاغات بعد أول 30 بلاغًا"],
  /* written by Bastah itself too: a store took 1,000 orders in an hour, so customers were asked to try again shortly, and
     its merchant got a bell notice; at most once an hour per store (server/storeBusy.ts) */
  "store_order.over_cap": ["This store reached 1,000 orders in an hour: new customers were asked to try again shortly, and the merchant was told in their notifications", "وصل هذا المتجر إلى 1,000 طلب خلال ساعة: طُلب من العملاء الجدد المحاولة بعد قليل، وأُبلغ التاجر في إشعاراته"],
  "document.review": ["Reviewed a document", "راجع مستندًا"],
  /* marketing */
  "announcement.create": ["Created an announcement", "أنشأ إعلانًا"],
  "announcement.edit": ["Edited an announcement", "عدّل إعلانًا"],
  "announcement.end": ["Ended an announcement", "أنهى إعلانًا"],
  "announcement.restart": ["Started an announcement again", "شغّل إعلانًا مجددًا"],
  "announcement.delete": ["Deleted an announcement", "حذف إعلانًا"],
  "popup.create": ["Created a pop-up", "أنشأ نافذة منبثقة"],
  "popup.edit": ["Edited a pop-up", "عدّل نافذة منبثقة"],
  "popup.status": ["Changed a pop-up's status", "غيّر حالة نافذة منبثقة"],
  "popup.restart": ["Started a pop-up again", "شغّل نافذة منبثقة مجددًا"],
  "popup.delete": ["Deleted a pop-up", "حذف نافذة منبثقة"],
  /* a store's marketing campaign stopped while sending (Diwan > Campaigns) */
  "campaign.stop": ["Stopped a store's campaign", "أوقف حملة متجر"],
  /* Bastah's own campaigns to merchants (Diwan > Campaigns to merchants) */
  "merchant_campaign.create": ["Created a campaign to merchants", "أنشأ حملة للتجار"],
  "merchant_campaign.edit": ["Edited a campaign to merchants", "عدّل حملة للتجار"],
  "merchant_campaign.delete": ["Deleted a draft campaign to merchants", "حذف مسودة حملة للتجار"],
  "merchant_campaign.send": ["Sent a campaign to merchants", "أرسل حملة للتجار"],
  "merchant_campaign.stop": ["Stopped a campaign to merchants", "أوقف حملة للتجار"],
  "merchant_campaign.unsub_text": ["Changed the message of the page that stops Bastah's emails", "عدّل رسالة صفحة إيقاف رسائل بسطة"],
  "ship.order.mark":["Marked a Bastah Ship order", "علّم طلب شحن بسطة"],
  "page.create": ["Created a page", "أنشأ صفحة"],
  "page.edit": ["Edited a page", "عدّل صفحة"],
  "page.status": ["Changed a page's status", "غيّر حالة صفحة"],
  "page.delete": ["Deleted a page", "حذف صفحة"],
  /* Diwan's Website page was removed on 2026-11-16 (the website's copy now lives in code), so nothing writes these two
     any more. They stay so that the older lines in the activity log still read in plain words. */
  "website.change": ["Changed the website", "عدّل الموقع"],
  "website.reset": ["Reset part of the website", "أعاد جزءًا من الموقع لأصله"],
  /* theme store */
  "theme.create": ["Created a theme", "أنشأ ثيمًا"],
  "theme.edit": ["Edited a theme", "عدّل ثيمًا"],
  "theme.design": ["Changed a theme's design", "عدّل تصميم ثيم"],
  "theme.status": ["Changed a theme's status", "غيّر حالة ثيم"],
  "theme.delete": ["Deleted a theme", "حذف ثيمًا"],
  "marketplace.developer_add": ["Added a developer", "أضاف مطورًا"],
  "marketplace.developer_change": ["Changed a developer", "عدّل مطورًا"],
  "marketplace.item_add": ["Added a developer's item", "أضاف عملًا لمطور"],
  "marketplace.item_change": ["Changed a developer's item", "عدّل عملًا لمطور"],
  "marketplace.item_status": ["Changed a developer item's status", "غيّر حالة عمل لمطور"],
  /* platform */
  "settings.change": ["Changed platform settings", "عدّل إعدادات المنصة"],
  "settings.template": ["Changed the starter store", "عدّل المتجر المبدئي"],
  "settings.template_cleared": ["Cleared the starter store", "مسح المتجر المبدئي"],
  "media.takedown": ["Took a store file down", "أزال ملفًا من متجر"],
  "settings.legal_unlock": ["Unlocked the store legal pages", "فتح قفل الصفحات القانونية للمتاجر"],
  "settings.legal_unlock_failed": ["Failed to unlock the store legal pages", "فشل في فتح قفل الصفحات القانونية للمتاجر"],
  "flag.add": ["Added a feature flag", "أضاف ميزة"],
  "flag.change": ["Changed a feature flag", "عدّل ميزة"],
  "flag.remove": ["Removed a feature flag", "أزال ميزة"],
  /* the old plans table is gone (2026-11-16): these are no longer written, kept so older log lines still read in words */
  "plan.create": ["Created a plan", "أنشأ باقة"],
  "plan.update": ["Changed a plan", "عدّل باقة"],
  "plan.delete": ["Deleted a plan", "حذف باقة"],
};

/** What a log line says happened, in plain words (an action without words shows as written) */
export const actionWords = (t: (en: string, ar: string) => string, action: string) => {
  const w = W[action];
  return w ? t(w[0], w[1]) : action;
};

/* Each platform setting's name (the target of a "settings.change" line), in the same words as its card on Diwan's
   Settings page (or its own page: Bastah Ship). The keys no longer used stay here too, so their old lines still read
   (components/diwan/platformSettings.ts says why each went). */
const SETTING: Record<string, [en: string, ar: string]> = {
  payment_methods: ["Payment methods", "طرق الدفع"],
  dukkan_ship: ["Bastah Ship", "شحن بسطة"],
  store_legal_templates: ["Store legal pages", "الصفحات القانونية للمتاجر"],
  support_contact: ["Support contact", "التواصل مع الدعم"],
  support_reply_hours: ["Support reply time", "مدة الرد على الدعم"],
  home_options: ["Merchant home page", "الصفحة الرئيسية للتاجر"],
  cart_reminders: ["Abandoned cart reminders", "تذكيرات السلات المتروكة"],
  store_qr: ["Store QR code", "رمز QR للمتجر"],
  email_checkout: ["Checkout with email only", "إتمام الطلب بالبريد الإلكتروني فقط"],
  info_pages: ["Info pages editor", "محرر الصفحات التعريفية"],
  order_notices: ["Customer notifications", "إشعارات العملاء"],
  campaign_tracking: ["Campaign opens and clicks", "فتح الحملات والنقر عليها"],
  reports_features: ["Merchant reports", "تقارير التاجر"],
  order_archive: ["Order archive", "أرشيف الطلبات"],
  order_returns: ["Return requests", "طلبات الإرجاع"],
  discount_features: ["Discounts", "الخصومات"],
  bastah_card: ["Bastah Cards", "بطاقات بسطة"],
  invoice_printing: ["Invoice printing", "طباعة الفاتورة"],
  invoice_marks: ["Invoice watermark and stamp", "العلامة المائية والختم في الفاتورة"],
  invoice_emails: ["Invoice emails", "إرسال الفواتير بالبريد"],
  new_order_popup: ["New order pop-up", "نافذة الطلب الجديد"],
  product_alerts: ["Product alerts", "إشعارات المنتجات"],
  merchant_campaign_opens: ["Count email opens", "عدّ فتح الإيميلات"],
  setup_auto_open: ["Open stores after setup", "فتح المتجر بعد الإعداد"],
  heard_about: ["“How did you hear about Bastah?”", "«كيف سمعت عن بسطة؟»"],
  two_step_phone: ["2-step codes by WhatsApp", "رمز التحقق بخطوتين عبر واتساب"],
  sms_daily_cap: ["WhatsApp messages a day", "رسائل واتساب في اليوم"],
  coupon_guesses: ["Wrong discount codes limit", "حد أكواد الخصم الخاطئة"],
  campaign_limits: ["Store campaign limits", "حدود حملات المتاجر"],
  sales_tax: ["Sales tax rates", "نسب ضريبة المبيعات"],
  plans: ["Plans", "الباقات"],
  instagram_import: ["Import from Instagram", "الاستيراد من إنستغرام"],
  custom_domains: ["Connect your own domain", "ربط نطاق خاص"],
  store_english: ["Store language", "لغة المتجر"],
  product_colours: ["Product colours", "ألوان المنتجات"],
  mega_menu: ["Mega menu and category links", "القائمة الكبيرة والروابط للتصنيفات"],
  best_selling: ["“Best selling” sort in stores", "ترتيب «الأكثر مبيعًا» في المتاجر"],
  starter_template: ["Starter store", "المتجر المبدئي"],
  domain_prices: ["Domain prices", "أسعار النطاقات"],
  trial_days: ["Free trial days", "أيام التجربة المجانية"],
  shipping_companies: ["Delivery companies", "شركات التوصيل"],
  default_themes: ["Default themes", "الثيمات الافتراضية"],
  seo_defaults: ["Search engine defaults", "إعدادات محركات البحث الافتراضية"],
};

/** A platform setting's name in words (one without words reads as its key, with spaces) */
export const settingWords = (t: (en: string, ar: string) => string, key: string) => {
  const w = SETTING[key];
  return w ? t(w[0], w[1]) : key.replace(/_/g, " ");
};

/* The parts of each platform setting, as its card on the Settings page (or the Bastah Ship page) names them: a log line
   says which changed. Every part of every setting has its words here (server/activityDetail.test.ts checks it). */
const SETTING_PART: Record<string, Record<string, [en: string, ar: string]>> = {
  payment_methods: { cod: [PAY_WORDS.cash.en, PAY_WORDS.cash.ar], cliq: [PAY_WORDS.cliq.en, PAY_WORDS.cliq.ar], card: [PAY_WORDS.card.en, PAY_WORDS.card.ar] },
  dukkan_ship: {
    price: ["price", "السعر"], cities: ["cities", "المدن"], policy: ["short line", "السطر القصير"], features: ["features", "المزايا"],
    levels: ["delivery speeds", "سرعات التوصيل"], rules: ["free delivery and own courier options", "خيارات التوصيل المجاني والمندوب الخاص"], former: ["old city names", "أسماء المدن السابقة"],
  },
  store_legal_templates: { returns: ["return policy", "سياسة الاسترجاع"], terms: ["terms", "الشروط والأحكام"], privacy: ["privacy policy", "سياسة الخصوصية"] },
  support_contact: { phone: ["phone", "الهاتف"], whatsapp: ["WhatsApp", "واتساب"], email: ["email", "البريد"] },
  bastah_card: { silver: ["Silver card", "البطاقة الفضية"], gold: ["Gold card", "البطاقة الذهبية"], black: ["Royal card", "البطاقة الملكية"] },
  info_pages: { rich: ["formatting bar", "شريط التنسيق"], auto: ["automated policy", "السياسة التلقائية"], ownPolicies: ["new policies", "السياسات الجديدة"] },
  order_notices: {
    received: ["order received", "وصلنا طلبك"], confirmed: ["order confirmed", "تأكيد الطلب"], shipping: ["out for delivery", "خرج للتوصيل"],
    delivered: ["delivered and review", "تم التوصيل والتقييم"], refund: ["refund", "استرجاع المبلغ"], perDay: ["most emails a store sends in a day", "أكثر عدد من الرسائل يرسله المتجر في اليوم"],
  },
  reports_features: { activity: ["store activity", "نشاط المتجر"], files: ["reports to download", "تقارير للتنزيل"] },
  order_archive: { hours: ["time before an order is archived", "المدة قبل أرشفة الطلب"] },
  order_returns: { ask: ["customers can ask in a new store", "السماح للعملاء بالطلب في المتجر الجديد"], days: ["days to ask after delivery", "أيام الطلب بعد التوصيل"] },
  discount_features: {
    prod: ["amount off products", "خصم على منتجات"], bxgy: ["buy X get Y", "اشترِ X واحصل على Y"], order: ["amount off the order", "خصم على الطلب"], ship: ["free delivery", "توصيل مجاني"],
    auto: ["automatic discounts", "الخصومات التلقائية"], who: ["who can use it", "من يستطيع استخدامه"], oneEach: ["once per customer", "مرة واحدة لكل عميل"], combine: ["combining discounts", "الجمع مع خصومات أخرى"],
    cities: ["free delivery to chosen cities", "توصيل مجاني لمدن محددة"], cap: ["free delivery up to a fee", "توصيل مجاني حتى مبلغ معيّن"], minQty: ["minimum number of pieces", "حد أدنى لعدد القطع"],
  },
  invoice_emails: { days: ["days an invoice link works", "أيام عمل رابط الفاتورة"] },
  home_options: { goalColor: ["goal bar colour", "لون شريط الهدف"], changeBadges: ["change badges", "شارات التغيّر"] },
  cart_reminders: {
    max: ["most reminders for one cart", "أكثر عدد من التذكيرات للسلة الواحدة"], gapHours: ["least hours between two reminders", "أقل عدد ساعات بين تذكيرين"],
    storeDay: ["most reminders a store sends in 24 hours", "أكثر عدد من التذكيرات يرسله المتجر في 24 ساعة"], addressDay: ["most reminders one email gets in 24 hours", "أكثر عدد من التذكيرات يصل بريدًا واحدًا في 24 ساعة"],
  },
  coupon_guesses: {
    visitor: ["wrong codes for one visitor in all stores", "الأكواد الخاطئة للزائر الواحد في كل المتاجر"], visitorStore: ["wrong codes for one visitor in one store", "الأكواد الخاطئة للزائر الواحد في متجر واحد"],
    blockHours: ["hours without trying codes after that", "ساعات منع تجربة الأكواد بعد ذلك"], store: ["wrong codes in one store from all visitors", "الأكواد الخاطئة في متجر واحد من كل الزوار"],
  },
  campaign_limits: { gapDays: ["days between two campaigns", "الأيام بين حملتين"] },
  plans: {
    plans: ["prices and limits", "الأسعار والحدود"], fallback: ["features with no plan", "المزايا بلا باقة"], features: ["the plan each feature starts from", "الباقة التي تبدأ منها كل ميزة"],
    freeOrders: ["free orders for a new store", "الطلبات المجانية للمتجر الجديد"], chooseDays: ["days to choose a plan", "أيام اختيار باقة"], overdue: ["what happens when a plan ends", "ما يحدث عند انتهاء الباقة"],
    warnDays: ["days of reminders before a plan ends", "أيام التذكير قبل انتهاء الباقة"], graceDays: ["days the store keeps selling after it ends", "أيام يبيع فيها المتجر بعد انتهائها"],
  },
  sales_tax: { rates: ["rates", "النسب"], standard: ["standard rate", "النسبة الأساسية"] },
  heard_about: { choices: ["choices", "الخيارات"], other: ["“Other” choice", "خيار «أخرى»"] },
  sms_daily_cap: { perDay: ["most messages in a day", "أكثر عدد من الرسائل في اليوم"] },
  instagram_import: { maxPosts: ["most posts to import", "أكثر عدد من المنشورات للاستيراد"] },
};
/** A part of a platform setting in words; `on` is the setting's own switch. A part no longer there: "other details" */
export const settingPartWords = (t: (en: string, ar: string) => string, key: string, part: string) => {
  const w = SETTING_PART[key]?.[part] ?? (part === "on" ? (["the switch", "التشغيل"] as const) : null);
  return w ? t(w[0], w[1]) : t("other details", "تفاصيل أخرى");
};
/** Whether a part of a setting has words of its own (for the test) */
export const settingPartKnown = (key: string, part: string) => part === "on" || !!SETTING_PART[key]?.[part];

/* A document's kind, in the same words as the cards on Diwan's Documents page, so a log line and its card match */
const DOCUMENT_KIND: Record<string, [en: string, ar: string]> = {
  courier_proof: ["Proof of delivery", "إثبات التوصيل"],
  commercial_registration: ["Commercial registration", "السجل التجاري"],
  other: ["Other document", "مستند آخر"],
};

/** A document's kind in words (a kind without words reads as "Document") */
export const documentKindWords = (t: (en: string, ar: string) => string, kind: string) => {
  const w = DOCUMENT_KIND[kind];
  return w ? t(w[0], w[1]) : t("Document", "مستند");
};

/** A document's number among its store's documents of its kind, as the cards show it ("#002") */
export const documentNumber = (seq: number) => `#${String(seq).padStart(3, "0")}`;

/** Sign-in lines, for the "Sign-ins only" filter */
export const SIGN_IN_ACTIONS = ["staff.login", "staff.logout", "staff.login_failed", "staff.code_failed", "staff.email_confirmed", "staff.setup_wrong_key", "staff.devices_forgotten"];
