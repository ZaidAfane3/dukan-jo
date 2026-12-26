import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig, Tile } from "./config";

/* The info pages of "Masar": lookbook, about, stories, stores, contact, questions, returns, privacy and terms, built with the
   store designer's own elements. They belong to the theme's sample store: on a merchant's store a link to one goes to his
   own page of the same kind, or is left out (see mergeFooter and relinkPages in themes.ts and config.ts). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/masar/${f}.jpg`;
const NONE = bi("", "");

/** The id of each page (9250 to 9259 belong to Masar). They are fixed, so the links of the theme can point at them. */
export const masarPageId = { lookbook: 9250, about: 9251, stories: 9252, stores: 9253, contact: 9254, faq: 9255, returns: 9256, privacy: 9257, terms: 9258 } as const;
export type MasarPage = keyof typeof masarPageId;
export const masarLink = (k: MasarPage) => `page:${masarPageId[k]}`;

/* one picture with its words beside it */
const row = (id: string, image: string, imageSide: "start" | "end", title: Bi, body: Bi, button: Bi = NONE, link = ""): SectionConfig => ({
  id: `masar-${id}`,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: photo(image), imageSide, sizes: { title: 26, body: 14, button: 12 }, ...(link ? { button, link } : {}) },
});
/* a wide photo with its words low in the middle */
const wide = (id: string, image: string, title: Bi, text: Bi, button: Bi = NONE, link = ""): SectionConfig => ({
  id: `masar-${id}`,
  type: "banners",
  visible: true,
  settings: { height: "tall", items: [{ image: photo(image), eyebrow: NONE, title, text, button, link, variant: "photo", panel: "none", position: "center", buttonStyle: "filled", accent: "#f5f5f5", titleColor: "#ffffff", eyebrowColor: "#ffffff", textColor: "#ffffff", titleSize: 52, textSize: 14 }] },
});
const tiles = (id: string, columns: 3 | 4, title: Bi, items: Tile[], nameLook: "under" | "shade" = "under"): SectionConfig => ({ id: `masar-${id}`, type: "tiles", visible: true, settings: { title, columns, style: "classic", nameLook, items } });
const questions = (id: string, title: Bi): SectionConfig => ({
  id: `masar-${id}`,
  type: "faq",
  visible: true,
  settings: {
    title,
    firstOpen: true,
    items: [
      { q: bi("Can I change my order?", "هل يمكنني تعديل طلبي؟"), a: bi("Yes, until it is handed to the courier. Write to us with the order number.", "نعم، حتى تسليمه لشركة التوصيل. راسلنا برقم الطلب.") },
      { q: bi("When does my order arrive?", "متى يصل طلبي؟"), a: bi("1 to 2 working days in Amman, and 2 to 4 in the other cities.", "من يوم إلى يومي عمل في عمّان، ومن يومين إلى أربعة في باقي المدن.") },
      { q: bi("What if the size is wrong?", "ماذا لو كان المقاس غير مناسب؟"), a: bi("Exchange it within 14 days, unworn and with its tags.", "استبدله خلال ١٤ يومًا، غير ملبوس وعليه بطاقته.") },
      { q: bi("Do the boards come ready to ride?", "هل تصل الألواح جاهزة للركوب؟"), a: bi("Yes. We put them together and check the wheels before they leave.", "نعم. نركّبها ونفحص العجلات قبل خروجها.") },
    ],
  },
});

export function masarPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: MasarPage, title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: masarPageId[k], type: k === "returns" ? 1 : k === "privacy" || k === "terms" ? 2 : 0, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("lookbook", bi("Lookbook", "دفتر الإطلالات"), bi("Pieces from the store, worn outside.", "قطع من المتجر كما تُلبس في الخارج."), [
      tiles(
        "look",
        3,
        NONE,
        [
          { image: photo("camera-new"), label: bi("Dark layers", "طبقات داكنة"), link: "products" },
          { image: photo("denim"), label: bi("Washed denim", "جينز فاتح"), link: "products" },
          { image: photo("puddle"), label: bi("After the rain", "بعد المطر"), link: "products" },
        ],
        "shade",
      ),
      { id: "masar-look-end", type: "text", visible: true, settings: { title: NONE, body: bi("Shirts, jeans and shoes that are easy to wear together.", "قمصان وجينزات وأحذية يسهل تنسيقها معًا."), align: "center", tint: false, button: bi("SHOP THE LOOKS", "تسوّق الإطلالات"), link: "products" } },
    ]),
    page("about", bi("About us", "من نحن"), bi("We sell street clothes, shoes and boards, and we choose each piece ourselves.", "نبيع ملابس الشارع والأحذية والألواح، ونختار كل قطعة بأنفسنا."), [
      wide("about-city", "city", bi("Made for the street", "للشارع"), bi("Clothes you can move in.", "ملابس تتحرك فيها بحرية.")),
      row("about-start", "wardrobe", "start", bi("How we started", "كيف بدأنا"), bi("With one rail of shirts and a few boards. Friends came first, then their friends.", "بعلّاقة قمصان واحدة وبضعة ألواح. جاء الأصدقاء أولًا، ثم أصدقاؤهم.")),
      row("about-choose", "shirt", "end", bi("How we choose", "كيف نختار"), bi("Strong stitching, honest fabrics and parts you can replace. We try each piece before we sell it.", "خياطة متينة وأقمشة جيدة وقطع يمكن تبديلها. نجرّب كل قطعة قبل أن نبيعها."), bi("SHOP ALL", "تسوّق الكل"), "products"),
      questions("about-faq", bi("Frequently asked questions", "الأسئلة الشائعة")),
    ]),
    page("stories", bi("Stories", "المدونة"), bi("Short articles about clothes, shoes and boards.", "مقالات قصيرة عن الملابس والأحذية والألواح."), [
      row("story-board", "board-green", "start", bi("How to choose your first board", "كيف تختار لوحك الأول"), bi("Rough streets want soft, wide wheels. Smooth ramps want hard, small ones. Start soft and long.", "الشوارع الخشنة تحتاج عجلات لينة وعريضة، والمنحدرات الملساء تحتاج صلبة وصغيرة. ابدأ بلوح طويل وعجلات لينة."), bi("SEE THE BOARDS", "شاهد الألواح"), "products"),
      row("story-jeans", "jeans-cuffed", "end", bi("Three ways to cuff jeans", "ثلاث طرق لثني الجينز"), bi("One wide fold shows the shoe. Two narrow folds suit slim legs. With wide legs, leave them as they are.", "ثنية عريضة واحدة تُظهر الحذاء. ثنيتان ضيقتان تناسبان القصّة الضيقة. أما القصّة الواسعة فاتركها كما هي.")),
      row("story-shoes", "street", "start", bi("Keep canvas shoes clean", "حافظ على حذائك القماشي نظيفًا"), bi("Take the laces out, brush with cold water and a little soap, then let them dry away from the sun.", "أخرج الأربطة، وافرك الحذاء بماء بارد وقليل من الصابون، ثم اتركه يجف بعيدًا عن الشمس.")),
      row("story-camo", "trousers", "end", bi("What to wear with camo", "ماذا تلبس مع المموّه"), bi("Let the trousers do the talking: a plain tee, plain shoes and nothing else with a print.", "دع البنطلون يلفت النظر: تيشيرت سادة وحذاء سادة ولا شيء آخر مطبوع.")),
    ]),
    page("stores", bi("Our stores", "فروعنا"), bi("Come and try things on.", "زرنا وجرّب القطع."), [
      row("store-one", "rail", "start", bi("Downtown store", "فرع وسط البلد"), bi("Opening hours\nSaturday to Thursday, 10 am to 9 pm", "أوقات الدوام\nمن السبت إلى الخميس، ١٠ صباحًا حتى ٩ مساءً"), bi("CONTACT US", "تواصل معنا"), masarLink("contact")),
      row("store-two", "rack", "end", bi("Weekend store", "فرع نهاية الأسبوع"), bi("Opening hours\nThursday to Saturday, 4 pm to 10 pm", "أوقات الدوام\nمن الخميس إلى السبت، ٤ مساءً حتى ١٠ مساءً"), bi("CONTACT US", "تواصل معنا"), masarLink("contact")),
    ]),
    page("contact", bi("Contact us", "تواصل معنا"), bi("Questions about an order or a size? Send us a message.", "لديك سؤال عن طلب أو مقاس؟ أرسل لنا رسالة."), [
      { id: "masar-contact-form", type: "contact", visible: true, settings: { title: bi("Write to us", "اكتب لنا"), text: NONE, button: bi("SEND", "إرسال"), thanks: bi("We received your message. We will answer soon.", "وصلتنا رسالتك. سنرد عليك قريبًا."), phone: true } },
    ]),
    page("faq", bi("Questions", "الأسئلة الشائعة"), bi("Orders, delivery and sizes.", "الطلبات والتوصيل والمقاسات."), [questions("faq-rows", NONE)]),
    page("returns", bi("Return policy", "سياسة الإرجاع"), bi("You can exchange or return an unworn piece within 14 days of receiving it, with its tags on.\nContact us with your order number and we arrange the pick-up.", "يمكنك استبدال القطعة غير الملبوسة أو إرجاعها خلال ١٤ يومًا من استلامها وعليها بطاقتها.\nتواصل معنا برقم الطلب ونرتّب الاستلام.")),
    page("privacy", bi("Privacy policy", "سياسة الخصوصية"), bi("We use your name, phone and address to deliver your order.\nWe do not sell your details to anyone.", "نستخدم اسمك ورقمك وعنوانك لتوصيل طلبك.\nولا نبيع بياناتك لأي جهة.")),
    page("terms", bi("Terms of service", "الشروط والأحكام"), bi("The price you see at checkout is the price you pay.\nAn order is confirmed once we contact you or send it out.", "السعر الذي تراه عند إتمام الطلب هو ما تدفعه.\nيُؤكَّد الطلب عند تواصلنا معك أو عند إرساله.")),
  ];
}
