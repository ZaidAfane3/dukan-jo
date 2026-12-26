import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The sub pages of "Bayti" (see baytiTheme.ts): about, contact, questions, terms, delivery, returns, care, and the journal with
   its two articles. Each is built with the store designer's own elements. They belong to the theme's sample store: on a
   merchant's store a link to one goes to his own page of the same kind, or is left out (see mergeFooter and relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/bayti/${f}.jpg`;
const NONE = bi("", "");

/** The id of each page (9430 to 9439 belong to Bayti). They are fixed, so the links of the theme can point at them. */
export const baytiPageId = { about: 9430, contact: 9431, faq: 9432, terms: 9433, delivery: 9434, returns: 9435, care: 9436, journal: 9437, corner: 9438, table: 9439 } as const;
export type BaytiPage = keyof typeof baytiPageId;
export const baytiLink = (k: BaytiPage) => `page:${baytiPageId[k]}`;

/** The journal's cards, on the home page and on the journal's own page */
const read = bi("Read more", "اقرأ المزيد");
export const baytiReads = [
  { image: photo("read-1"), label: bi("A reading corner by the window", "ركن للقراءة قرب النافذة"), text: bi("One chair, one small table and the light of the day.", "كرسي وطاولة صغيرة وضوء النهار."), button: read, link: baytiLink("corner") },
  { image: photo("read-2"), label: bi("How many plates do you need?", "كم صحنًا تحتاج فعلًا؟"), text: bi("Count your guests first, then choose the set.", "احسب ضيوفك أولًا، ثم اختر الطقم."), button: read, link: baytiLink("table") },
  { image: photo("read-3"), label: bi("Make a candle last longer", "كيف تدوم الشمعة أطول؟"), text: bi("Small habits for candles, wood and fabric.", "عادات بسيطة للشموع والخشب والقماش."), button: read, link: baytiLink("care") },
];

/** Words beside a picture */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, more?: { button: Bi; link: string }): SectionConfig => ({
  id,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, ...more },
});
/** White boxes with an icon, a title and a line, as on the home page */
const boxes = (id: string, items: { icon: "truck" | "shield" | "returns" | "gift" | "clock" | "chat"; title: Bi; desc: Bi }[]): SectionConfig => ({
  id,
  type: "perks",
  visible: true,
  settings: { align: "center", cardBg: "#ffffff", border: "thin", borderColor: "#eeeeee", items },
});

/** The questions of the questions page */
const faqRows = [
  { q: bi("When does my order arrive?", "متى يصل طلبي؟"), a: bi("1 to 2 working days in Amman, 2 to 4 in the other cities. Sofas and tables take 5 to 7 days.", "من يوم إلى يومي عمل في عمّان، ومن يومين إلى أربعة في باقي المدن. الكنب والطاولات من خمسة إلى سبعة أيام.") },
  { q: bi("What if a plate arrives broken?", "ماذا لو وصل صحن مكسورًا؟"), a: bi("Send us a photo within two days and we replace it.", "أرسل لنا صورة خلال يومين ونستبدله لك.") },
  { q: bi("Do you put the furniture together?", "هل تركّبون الأثاث؟"), a: bi("Yes, in Amman, when we bring it. In the other cities it comes with a clear guide.", "نعم، في عمّان عند التوصيل. وفي باقي المدن يصل مع دليل واضح للتركيب.") },
  { q: bi("Can I return something?", "هل يمكنني إرجاع منتج؟"), a: bi("Yes, within 14 days, unused and in its box.", "نعم، خلال ١٤ يومًا، غير مستعمل وفي علبته.") },
  { q: bi("Can I pay in cash?", "هل يمكنني الدفع نقدًا؟"), a: bi("Yes, when the order reaches you.", "نعم، عند استلام الطلب.") },
];

export function baytiPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: BaytiPage, title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: baytiPageId[k], type: k === "returns" ? 1 : 0, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", bi("About the store", "عن المتجر"), bi("A home store for the table, the kitchen and the living room: plates and cups, candles and vases, chairs, sofas and lamps.", "متجر للبيت: للمائدة والمطبخ وغرفة الجلوس. صحون وأكواب، وشموع ومزهريات، وكراسي وكنب وإضاءة."), [
      beside("bayti-about-start", "room-dining", "start", bi("How we choose", "كيف نختار"), bi("We use a piece at home before we sell it. We wash it, move it, sit on it and leave it in the sun for a while.", "نستعمل القطعة في بيوتنا قبل أن نبيعها. نغسلها وننقلها ونجلس عليها ونتركها في الشمس مدة."), { button: bi("See the products", "شاهد المنتجات"), link: "products" }),
      boxes("bayti-about-points", [
        { icon: "shield", title: bi("Used before it is sold", "مجرّبة قبل بيعها"), desc: bi("At home, not in a warehouse", "في البيت، لا في المستودع") },
        { icon: "gift", title: bi("Packed for the road", "تغليف يتحمل الطريق"), desc: bi("Every plate on its own", "كل صحن وحده") },
        { icon: "chat", title: bi("Help with sizes", "مساعدة في القياسات"), desc: bi("Send us your room's measurements", "أرسل لنا قياسات غرفتك") },
      ]),
    ]),
    page("contact", bi("Contact us", "تواصل معنا"), bi("Ask about a size, a color or an order. We answer every day except Friday.", "اسأل عن قياس أو لون أو طلب. نرد كل يوم ما عدا الجمعة."), [
      { id: "bayti-contact-form", type: "contact", visible: true, settings: { title: bi("Send a message", "أرسل رسالة"), text: NONE, button: bi("Send the message", "إرسال الرسالة"), thanks: bi("Thank you. We will write back soon.", "شكرًا لك. سنكتب إليك قريبًا."), phone: true } },
      boxes("bayti-contact-points", [
        { icon: "clock", title: bi("Hours", "أوقات الرد"), desc: bi("Saturday to Thursday, 10 to 7", "من السبت إلى الخميس، ١٠ إلى ٧") },
        { icon: "chat", title: bi("Sizes", "القياسات"), desc: bi("Tell us the length of the wall or the table", "اكتب لنا طول الجدار أو الطاولة") },
        { icon: "shield", title: bi("Your order", "طلبك"), desc: bi("Keep the order number at hand", "جهّز رقم الطلب") },
      ]),
    ]),
    page("faq", bi("Questions", "الأسئلة الشائعة"), bi("Short answers to what we are asked most.", "إجابات قصيرة لأكثر ما نُسأل عنه."), [{ id: "bayti-faq-rows", type: "faq", visible: true, settings: { title: NONE, firstOpen: true, items: faqRows } }]),
    page(
      "terms",
      bi("Terms of use", "سياسة الاستخدام"),
      bi(
        "Prices are in Jordanian dinars and include tax.\nWe confirm an order by message before we send it.\nIf a piece runs out after you order it, we tell you and return what you paid.\nColors can differ a little from one screen to another.\nWe use your number and address for your order only.",
        "الأسعار بالدينار الأردني وتشمل الضريبة.\nنؤكد الطلب برسالة قبل إرساله.\nإن نفدت قطعة بعد طلبها نخبرك ونعيد لك ما دفعته.\nقد تختلف الألوان قليلًا من شاشة إلى أخرى.\nنستعمل رقمك وعنوانك لطلبك فقط.",
      ),
    ),
    page("delivery", bi("Delivery", "التوصيل"), bi("We prepare your order within one working day. It reaches Amman in 1 to 2 working days, and the other cities in 2 to 4. Large pieces take 5 to 7 days, and we call you before we come.", "نجهّز طلبك خلال يوم عمل واحد. يصل إلى عمّان خلال يوم إلى يومي عمل، وإلى باقي المدن خلال يومين إلى أربعة. القطع الكبيرة من خمسة إلى سبعة أيام، ونتصل بك قبل الوصول."), [
      beside("bayti-delivery-photo", "read-2", "start", bi("Nothing arrives chipped", "لا شيء يصل مكسورًا"), bi("Each plate and cup is wrapped on its own, and the box is marked as fragile.", "نغلّف كل صحن وكوب وحده، ونضع على العلبة علامة قابل للكسر.")),
    ]),
    page("returns", bi("Returns", "الاسترجاع"), bi("Return an unused piece in its box within 14 days of receiving it. Send us your order number and we arrange the pick-up.", "أعد القطعة غير المستعملة في علبتها خلال ١٤ يومًا من استلامها. أرسل لنا رقم طلبك ونرتب موعد الاستلام."), [
      beside("bayti-returns-photo", "pair-1", "end", bi("Try it in its place first", "جرّبها في مكانها أولًا"), bi("Put it where it will stay for a day or two before you throw the box away.", "ضعها في مكانها يومًا أو يومين قبل أن ترمي العلبة."), { button: bi("Ask for a return", "اطلب الاسترجاع"), link: baytiLink("contact") }),
    ]),
    page("care", bi("Care guide", "العناية بالقطع"), bi("Let a candle melt to its edge the first time, and trim the wick before each use.\nWash wooden spoons by hand and dry them standing up.\nWipe leather with a dry cloth and keep it out of the sun.\nPainted bowls last longer on the top rack of the dishwasher.", "اترك الشمعة تذوب حتى حافتها في المرة الأولى، وقص الفتيل قبل كل استعمال.\nاغسل ملاعق الخشب باليد وجففها واقفة.\nامسح الجلد بقطعة جافة وأبعده عن الشمس.\nالزبديات المزخرفة تدوم أطول في الرف العلوي من الجلاية."), [
      beside("bayti-care-photo", "read-3", "start", bi("Keep the lid", "احتفظ بالغطاء"), bi("It keeps dust off the wax, and the jar is useful after the candle is gone.", "يحمي الشمع من الغبار، والمرطبان مفيد بعد انتهاء الشمعة.")),
    ]),
    page("journal", bi("Journal", "المدونة"), bi("Short notes on arranging and looking after a home.", "ملاحظات قصيرة عن ترتيب البيت والعناية به."), [
      { id: "bayti-journal-list", type: "tiles", visible: true, settings: { title: NONE, columns: 3, style: "classic", nameLook: "under", items: baytiReads } },
    ]),
    page(
      "corner",
      bi("A reading corner by the window", "ركن للقراءة قرب النافذة"),
      bi("Put the chair beside the window, not in front of it, so the light falls on the page.\nA table as high as the arm of the chair is easy to reach.\nLeave a hand's width between the chair and the wall.", "ضع الكرسي بجانب النافذة لا أمامها، ليقع الضوء على الصفحة.\nطاولة بارتفاع ذراع الكرسي يسهل الوصول إليها.\nاترك مسافة كف بين الكرسي والجدار."),
      [beside("bayti-corner-photo", "read-1", "start", bi("Start with one chair", "ابدأ بكرسي واحد"), bi("Sit on it for a week, then decide whether the corner needs a lamp or a rug.", "اجلس عليه أسبوعًا، ثم قرر إن كان الركن يحتاج مصباحًا أو سجادة."), { button: bi("Shop now", "تسوّق الآن"), link: "products" })],
    ),
    page(
      "table",
      bi("How many plates do you need?", "كم صحنًا تحتاج فعلًا؟"),
      bi("Count the people who eat at home, then add two.\nFor guests, bowls are used more than flat plates.\nPlain white mixes with anything you buy later.", "احسب من يأكلون في البيت، ثم أضف اثنين.\nللضيوف، تُستعمل الزبديات أكثر من الصحون المسطحة.\nالأبيض السادة يناسب كل ما ستشتريه لاحقًا."),
      [beside("bayti-table-photo", "read-2", "end", bi("Measure the shelf", "قِس الرف"), bi("Stacked plates need about 30 centimeters of height.", "الصحون المرصوصة تحتاج نحو ٣٠ سنتيمترًا من الارتفاع."), { button: bi("Shop now", "تسوّق الآن"), link: "products" })],
    ),
  ];
}
