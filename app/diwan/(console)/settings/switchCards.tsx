"use client";

import { useT } from "@/components/diwan/ui";
import { type Entry, OnOffSetting } from "./parts";

/* The cards that are one switch each, for every store */

/* Whether merchants can open and print an order's A4 invoice («الفاتورة» on an order). Off: the button is gone from every
   store's Orders page and an invoice already open closes without printing (components/InvoiceSheet.tsx OrderInvoice).
   Owner's rule (13 Dec 2026): every option the merchant has can be switched on and off here. */
export function InvoicePrinting({ e }: { e: Entry<"invoice_printing"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="invoice_printing"
      e={e}
      name={t("Invoice printing", "طباعة الفاتورة")}
      sub={t("Merchants open an order's A4 invoice from the order and print it, drawn with their invoice settings.", "يفتح التاجر فاتورة الطلب بحجم A4 من صفحة الطلب ويطبعها، بإعدادات فاتورته.")}
    />
  );
}

/* Whether merchants' invoices carry their watermark and stamp (the two pictures of «تخصيص الفواتير»). Off: the boxes are
   gone from the merchant's invoice settings, no invoice draws them, and a save keeps the pictures the server already has
   (server/invoiceMarks.ts). Owner's rule: every new feature has its switch here. */
export function InvoiceMarks({ e }: { e: Entry<"invoice_marks"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="invoice_marks"
      e={e}
      name={t("Invoice watermark and stamp", "العلامة المائية والختم في الفاتورة")}
      sub={t("Merchants upload a watermark and a stamp in their invoice settings, and both are printed on their A4 invoices.", "يرفع التاجر علامة مائية وختمًا من إعدادات الفاتورة، ويُطبعان على فواتيره بحجم A4.")}
    />
  );
}

/* Whether a merchant's dashboard pops up «طلب جديد #n» in the corner when a customer's order arrives while it is open
   (components/dash/Toast.tsx). Off: the order still reaches his bell and his Orders page, with no pop-up. */
export function NewOrderPopup({ e }: { e: Entry<"new_order_popup"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="new_order_popup"
      e={e}
      name={t("New order pop-up", "نافذة الطلب الجديد")}
      sub={t("While a merchant's dashboard is open, a new order pops up in the corner with the customer, the city and the total.", "أثناء فتح لوحة التاجر، يظهر الطلب الجديد في زاوية الشاشة مع اسم الزبون والمدينة والمجموع.")}
    />
  );
}

/* Whether a store opens to customers by itself when its merchant finishes the setup (the designer's first save). Off
   (owner, 15 Dec 2026): it is saved closed and waits for him to open it (his home page's «افتح متجرك», or the account
   menu's switch); the server keeps it closed on that save (components/store/design.ts). */
export function SetupAutoOpen({ e }: { e: Entry<"setup_auto_open"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="setup_auto_open"
      e={e}
      name={t("Open stores after setup", "فتح المتجر بعد الإعداد")}
      sub={t("On: a store opens to customers as soon as its merchant finishes the setup. Off: it stays closed until the merchant opens it himself from his dashboard.", "عند التفعيل: يُفتح المتجر للعملاء فور إنهاء التاجر للإعداد. عند الإيقاف: يبقى مغلقًا حتى يفتحه التاجر بنفسه من لوحة التحكم.")}
    />
  );
}

/* Whether a store's customer may give only his email at checkout, no phone, for an order nobody delivers (pickup,
   codes, services). On (owner, 15 Dec 2026). A delivered order always needs a phone for the courier; the server checks
   both (server/storeOrders.ts, components/safeOrder.ts checkCheckout). */
export function EmailCheckout({ e }: { e: Entry<"email_checkout"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="email_checkout"
      e={e}
      name={t("Checkout with email only", "إتمام الطلب بالبريد الإلكتروني فقط")}
      sub={t("On: for pickup and for orders with nothing to deliver, the customer can give his email instead of a phone number. Delivered orders always need a phone, for the courier. Off: every order needs a phone number.", "عند التفعيل: في الاستلام من المتجر والطلبات التي لا تحتاج توصيلًا، يمكن للعميل أن يكتب بريده الإلكتروني بدل رقم الهاتف. طلبات التوصيل تحتاج رقم الهاتف دائمًا لشركة التوصيل. عند الإيقاف: كل طلب يحتاج رقم الهاتف.")}
    />
  );
}

/* Whether merchants may get their 2-step sign-in code by WhatsApp to a phone they verified, besides email (owner,
   15 Dec 2026). Off until WhatsApp is set up on the server; without it, the phone is not offered whatever this says
   (server/whatsapp.ts). Off: accounts that chose the phone get their codes by email (server/twoStep.ts). */
export function TwoStepPhone({ e }: { e: Entry<"two_step_phone"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="two_step_phone"
      e={e}
      name={t("2-step codes by WhatsApp", "رمز التحقق بخطوتين عبر واتساب")}
      sub={t("On: merchants can choose to get their 2-step sign-in code on WhatsApp, on a mobile they verify, instead of by email. It needs WhatsApp set up on the server (Meta's WhatsApp Business account and an approved code template): without it, WhatsApp is not offered even when this is on. Off: codes come by email only, also for merchants who chose WhatsApp.", "عند التفعيل: يستطيع التاجر أن يختار استلام رمز التحقق بخطوتين عبر واتساب على جوال يؤكّده، بدل البريد الإلكتروني. يحتاج ذلك إلى إعداد واتساب على الخادم (حساب واتساب للأعمال من Meta وقالب رمز معتمد): بدونه لا يظهر خيار واتساب حتى لو كان هذا مفعّلًا. عند الإيقاف: يصل الرمز بالبريد الإلكتروني فقط، حتى لمن اختار واتساب.")}
    />
  );
}

/* The Store link page's «اربط نطاقك الخاص» / "Connect your own domain" (owner, 16 Dec 2026; components/CustomDomainCard.tsx):
   on or off for every store (off: the card is gone and app/api/shop/domain refuses every call; domains already connected
   keep their rows). On as a sample, not decided. Serving a store at its domain needs the server's own setup
   (docs/ON-LAUNCH.md "Custom domains"). */
export function CustomDomains({ e }: { e: Entry<"custom_domains"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="custom_domains"
      e={e}
      name={t("Connect your own domain", "ربط نطاق خاص")}
      sub={t(
        "On: merchants can connect a domain they already own (like example.com, which opens at www.example.com too, or a sub-name like shop.example.com) from their Store link page, with DNS records that Bastah checks (an A record for the domain itself, a CNAME for www or the sub-name). Off: the card is hidden and nothing can be connected or checked. A domain only opens a store once the server's custom domain setup is done.",
        "عند التفعيل: يستطيع التاجر ربط نطاق يملكه (مثل example.com، ويفتح على www.example.com أيضًا، أو اسم فرعي مثل shop.example.com) من صفحة رابط المتجر، بسجلات DNS تتحقق منها بسطة (سجل A للنطاق نفسه، وسجل CNAME لـ www أو للاسم الفرعي). عند الإيقاف: تختفي البطاقة ولا يمكن ربط أي نطاق أو التحقق منه. لا يفتح النطاق المتجر إلا بعد إكمال إعداد النطاقات الخاصة على الخادم.",
      )}
    />
  );
}

/* A store's «لغة المتجر» / "Store language" (owner, 16 and 18 Dec 2026; components/storeEnglish.ts): on, each store is in
   the language its merchant chose (Arabic, English or both; a new store starts in Arabic), in the setup's Store identity
   step or the designer, and his forms ask his words in it only; off, the choice is hidden and every store is in both
   languages, as before. The store's page, its checkout and its emails follow it on the server (app/[slug],
   server/storeEnglish.ts). */
export function StoreEnglish({ e }: { e: Entry<"store_english"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="store_english"
      e={e}
      name={t("Store language", "لغة المتجر")}
      sub={t(
        "On: each merchant picks his store's language (Arabic, English, or Arabic and English) in the setup's Store identity step or the designer; a new store starts in Arabic. A store in one language shows only that language to every visitor, with no language button, and its forms ask the texts in that language only. With both, a language button shows and he is told to write every text in both languages. Off: the choice is hidden and every store shows in both languages, in the visitor's language, as before.",
        "عند التفعيل: يختار كل تاجر «لغة المتجر» (العربية أو الإنجليزية أو العربية والإنجليزية) من خطوة «هوية المتجر» في الإعداد أو من المصمم، ويبدأ كل متجر جديد بالعربية. المتجر بلغة واحدة يظهر بها فقط لكل زائر دون زر لتغيير اللغة، وتطلب نماذجه النصوص بهذه اللغة فقط. ومع اللغتين يظهر زر اللغة ويُنبَّه التاجر إلى أن يكتب كل نص باللغتين. عند الإيقاف: يختفي هذا الخيار ويظهر كل متجر باللغتين بلغة الزائر كما كان سابقًا.",
      )}
    />
  );
}

/* Product colours (owner, 16 Dec 2026): on, a merchant can give a product colours (each with its swatch, its own pictures
   and its own stock) and customers pick one; off, the form hides them and every store sells its products as having no
   colours (server-enforced), while the colours already saved stay as they are for when it is back on. */
export function ProductColours({ e }: { e: Entry<"product_colours"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="product_colours"
      e={e}
      name={t("Product colours", "ألوان المنتجات")}
      sub={t(
        "On: merchants can add colours inside a product (a swatch, an optional picture and stock for each colour, per size for clothing and shoes), and customers choose a colour in the store. Off: the product form hides colours and every store sells its products without colours. Colours already saved are kept for when it is back on.",
        "عند التفعيل: يستطيع التاجر إضافة ألوان داخل المنتج الواحد (لون وصورة اختيارية ومخزون لكل لون، ولكل مقاس في الملابس والأحذية)، ويختار العميل اللون في المتجر. عند الإيقاف: تختفي الألوان من نموذج المنتج وتبيع المتاجر منتجاتها بلا ألوان، وتبقى الألوان المحفوظة كما هي لحين إعادة التفعيل.",
      )}
    />
  );
}

/* «القائمة الكبيرة والروابط للتصنيفات» / "Mega menu and category links" (owner, 16 Dec 2026; components/storefront/categoryLinks.ts):
   on, a header link can be a dropdown and any link can lead to a category; off, the designer hides both and every store
   draws such links as plain ones (server/publicStore.ts), while what merchants saved stays for when it is back on. */
export function MegaMenuSetting({ e }: { e: Entry<"mega_menu"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="mega_menu"
      e={e}
      name={t("Mega menu and category links", "القائمة الكبيرة والروابط للتصنيفات")}
      sub={t(
        "On: in the designer a header link can be a dropdown menu (all the store's categories with pictures, or links the merchant picks), and any link can lead to a category of the store. Off: these choices are hidden and every store shows such links as plain links to its products. What merchants saved is kept for when it is back on.",
        "عند التفعيل: يستطيع التاجر في المصمم جعل رابط في رأس المتجر قائمة منسدلة (كل تصنيفات المتجر بصورها، أو روابط يختارها)، وأن يجعل أي رابط يؤدي إلى تصنيف من تصنيفات متجره. عند الإيقاف: تختفي هذه الخيارات وتظهر هذه الروابط في كل المتجر روابطَ عادية إلى المنتجات. ويبقى ما حفظه التجار كما هو لحين إعادة التفعيل.",
      )}
    />
  );
}

/* «الأكثر مبيعًا» / "Best selling" (owner, decision #24, 17 Dec 2026; server/publicStore.ts): on, a store's category pages and
   search results can be sorted by what sells most; the server sends each product only its place in the store's sales,
   never how many sold. Off: no places are sent and the sort is not offered. */
export function BestSellingSetting({ e }: { e: Entry<"best_selling"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="best_selling"
      e={e}
      name={t("“Best selling” sort in stores", "ترتيب «الأكثر مبيعًا» في المتاجر")}
      sub={t(
        "On: shoppers can sort a store's category pages and search results by “Best selling”, once the store has sold something online. Each product's place in the order comes from the store's online sales; how many were sold is never shown or sent, but the order itself shows what sells most. Off: the choice is gone from every store.",
        "عند التفعيل: يستطيع العملاء ترتيب صفحات التصنيفات ونتائج البحث في المتجر حسب «الأكثر مبيعًا»، بعد أن يبيع المتجر شيئًا عبر الإنترنت. يأتي ترتيب كل منتج من مبيعات المتجر عبر الإنترنت، ولا يُعرض عدد المبيعات ولا يُرسل أبدًا، لكن الترتيب نفسه يكشف الأكثر مبيعًا. عند الإيقاف: يختفي هذا الخيار من كل المتاجر.",
      )}
    />
  );
}

/* The product editor's Alerts section (Products.tsx): on, merchants set when they are warned of low stock and how
   customers hear it is back; off, the section is gone and the server keeps the alert values each product already has
   (components/store/products.ts). Owner's rule (13 Dec 2026): every new option has a switch here. */
export function ProductAlerts({ e }: { e: Entry<"product_alerts"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="product_alerts"
      e={e}
      name={t("Product alerts", "إشعارات المنتجات")}
      sub={t("The «Alerts» section of the merchant's product editor: the low-stock warning and the back-in-stock notice to customers.", "قسم «الإشعارات» في محرّر المنتج لدى التاجر: تنبيه قرب نفاد الكمية وإشعار العملاء عند توفرها.")}
    />
  );
}

/* Whether merchants have the QR code card on their Store link page (their logo in the middle, black or purple, PNG or SVG
   download: components/StoreQrCard.tsx). Off: the card is gone from every store's Store link page, and a save of the
   card's choices is refused by the server (server/store/rules/settings.ts). Owner's rule (13 Dec 2026): every new
   option can be switched on and off here. */
export function StoreQr({ e }: { e: Entry<"store_qr"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="store_qr"
      e={e}
      name={t("Store QR code", "رمز QR للمتجر")}
      sub={t("Merchants get their store link's QR code on the Store link page: their logo in the middle or not, black or purple, as PNG or SVG.", "يجد التاجر رمز QR لرابط متجره في صفحة «رابط المتجر»: بشعاره في الوسط أو بدونه، أسود أو بنفسجي، بصيغة PNG أو SVG.")}
      feminine={false}
    />
  );
}

/* Whether Bastah's campaigns to merchants count opens (Campaigns to merchants, the «فتح» column). On: each email of a
   campaign started from now carries a tiny picture that counts one open per merchant (counts only, never who). Off: new
   campaigns go without it and opens that come in are not counted (app/api/mc-open). Owner's rule (13 Dec 2026): every
   feature can be switched on and off here. */
export function CampaignOpens({ e }: { e: Entry<"merchant_campaign_opens"> }) {
  const t = useT();
  return (
    <OnOffSetting
      k="merchant_campaign_opens"
      e={e}
      name={t("Count email opens", "عدّ فتح الإيميلات")}
      sub={t(
        "Campaigns to merchants show how many opened them. Counts only: Diwan never sees who opened one. Some mail apps open every email by themselves, so the share is a rough guide.",
        "تُظهر حملات التجار كم منهم فتحها. أعداد فقط: لا يرى الديوان من فتحها. بعض تطبيقات البريد تفتح كل رسالة وحدها، فالنسبة تقريبية.",
      )}
      feminine={false}
    />
  );
}
