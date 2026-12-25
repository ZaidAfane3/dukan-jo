import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The sub pages of "Zayy" (see zayyTheme.ts): about, contact, questions, sizes, delivery, exchanges, care, and the journal with
   its two articles. Each is built with the store designer's own elements. They belong to the theme's sample store: on a
   merchant's store a link to one goes to his own page of the same kind, or is left out (see mergeFooter and relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/zayy/${f}.jpg`;
const NONE = bi("", "");

/** The id of each page (9380 to 9389 belong to Zayy). They are fixed, so the links of the theme can point at them. */
export const zayyPageId = { about: 9380, contact: 9381, faq: 9382, sizes: 9383, delivery: 9384, returns: 9385, care: 9386, journal: 9387, bag: 9388, colors: 9389 } as const;
export type ZayyPage = keyof typeof zayyPageId;
export const zayyLink = (k: ZayyPage) => `page:${zayyPageId[k]}`;

/* the theme's soft page band and its card line */
const CREAM = "#f8f7f4";
const LINE = "#a9c0c8";

/** A wide darkened picture with the page's words in its middle, as the category pages have */
const band = (id: string, image: string, title: Bi): SectionConfig => ({
  id,
  type: "banners",
  visible: true,
  settings: { height: "normal", items: [{ image: photo(image), title, text: NONE, button: NONE, link: "", variant: "photo", panel: "none", position: "center", titleColor: "#ffffff", titleSize: 40 }] },
});
/** Words beside a picture */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, more?: { button: Bi; link: string }): SectionConfig => ({
  id,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, ...more },
});
/** Outlined boxes with an icon, a title and a line */
const boxes = (id: string, items: { icon: "truck" | "shield" | "returns" | "gift" | "clock" | "chat"; title: Bi; desc: Bi }[]): SectionConfig => ({
  id,
  type: "perks",
  visible: true,
  settings: { align: "center", cardBg: CREAM, border: "thin", borderColor: LINE, items },
});

export function zayyPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: ZayyPage, title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: zayyPageId[k], type: k === "returns" ? 1 : 0, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", bi("About us", "من نحن"), bi("A women's clothing store with a short, well-chosen rail: dresses, blouses, trousers, jackets, and the bags and shoes that go with them.", "متجر أزياء نسائية بتشكيلة قليلة ومختارة: فساتين وبلوزات وبناطيل وجاكيتات، مع الحقائب والأحذية التي تناسبها."), [
      band("zayy-about-band", "mosaic-1", bi("Chosen piece by piece", "نختارها قطعة قطعة")),
      beside("zayy-about-start", "story", "start", bi("How we choose", "كيف نختار"), bi("We try every piece on before we order it. We check the fabric in daylight, the seams from the inside, and how it sits after a full day.", "نجرّب كل قطعة قبل أن نطلبها. نتفحص القماش في ضوء النهار، والخياطة من الداخل، وشكلها بعد يوم كامل."), { button: bi("See the collection", "شاهدي التشكيلة"), link: "products" }),
      boxes("zayy-about-points", [
        { icon: "shield", title: bi("Tried before it is sold", "نجرّبها قبل بيعها"), desc: bi("Fit, fabric and seams", "المقاس والقماش والخياطة") },
        { icon: "gift", title: bi("Wrapped with care", "تغليف بعناية"), desc: bi("Folded in tissue paper", "تُطوى بورق ناعم") },
        { icon: "chat", title: bi("Help with sizes", "مساعدة في المقاس"), desc: bi("Send us your measurements", "أرسلي لنا قياساتك") },
      ]),
    ]),
    page("contact", bi("Contact us", "تواصلي معنا"), bi("Ask about a size, a color or an order. We answer every day except Friday.", "اسألي عن مقاس أو لون أو طلب. نرد كل يوم ما عدا الجمعة."), [
      { id: "zayy-contact-form", type: "contact", visible: true, settings: { title: bi("Send your request", "أرسلي طلبك"), text: NONE, button: bi("Send", "إرسال"), thanks: bi("Thank you. We will write back soon.", "شكرًا لك. سنكتب إليك قريبًا."), phone: true } },
      boxes("zayy-contact-points", [
        { icon: "clock", title: bi("Hours", "أوقات الرد"), desc: bi("Saturday to Thursday, 10 to 7", "من السبت إلى الخميس، ١٠ إلى ٧") },
        { icon: "chat", title: bi("Size questions", "أسئلة المقاس"), desc: bi("Tell us your height and usual size", "اكتبي طولك ومقاسك المعتاد") },
        { icon: "truck", title: bi("Your order", "طلبك"), desc: bi("Keep the order number at hand", "جهّزي رقم الطلب") },
      ]),
    ]),
    page("faq", bi("Questions", "الأسئلة الشائعة"), bi("Short answers to what we are asked most.", "إجابات قصيرة لأكثر ما نُسأل عنه."), [
      {
        id: "zayy-faq-rows",
        type: "faq",
        visible: true,
        settings: {
          title: NONE,
          firstOpen: true,
          items: [
            { q: bi("How do I know my size?", "كيف أعرف مقاسي؟"), a: bi("Compare your measurements with the size guide. Between two sizes, take the larger one.", "قارني قياساتك بدليل المقاسات. وإن كنت بين مقاسين فاختاري الأكبر.") },
            { q: bi("When does my order arrive?", "متى يصل طلبي؟"), a: bi("1 to 2 working days in Amman, 2 to 4 in the other cities.", "من يوم إلى يومي عمل في عمّان، ومن يومين إلى أربعة في باقي المدن.") },
            { q: bi("Can I exchange a piece?", "هل يمكنني استبدال قطعة؟"), a: bi("Yes, within 14 days, unworn and with its tags.", "نعم، خلال ١٤ يومًا، غير ملبوسة ومع بطاقاتها.") },
            { q: bi("Can I pay in cash?", "هل يمكنني الدفع نقدًا؟"), a: bi("Yes, when the order reaches you.", "نعم، عند استلام الطلب.") },
            { q: bi("Are the colors as in the photos?", "هل الألوان كما في الصور؟"), a: bi("We photograph in daylight. Screens differ a little, so ask us for another photo if the shade matters.", "نصوّر في ضوء النهار، وتختلف الشاشات قليلًا. اطلبي صورة أخرى إن كانت درجة اللون مهمة لك.") },
          ],
        },
      },
    ]),
    page(
      "sizes",
      bi("Size guide", "دليل المقاسات"),
      bi(
        "S: bust 84-88 cm · waist 66-70 cm · hips 92-96 cm\nM: bust 89-94 cm · waist 71-76 cm · hips 97-102 cm\nL: bust 95-101 cm · waist 77-83 cm · hips 103-108 cm\nXL: bust 102-108 cm · waist 84-91 cm · hips 109-115 cm\nShoes: measure your foot from heel to toe. 38 is 24 cm, and each size adds about 0.7 cm.",
        "S: الصدر ٨٤-٨٨ سم · الخصر ٦٦-٧٠ سم · الأرداف ٩٢-٩٦ سم\nM: الصدر ٨٩-٩٤ سم · الخصر ٧١-٧٦ سم · الأرداف ٩٧-١٠٢ سم\nL: الصدر ٩٥-١٠١ سم · الخصر ٧٧-٨٣ سم · الأرداف ١٠٣-١٠٨ سم\nXL: الصدر ١٠٢-١٠٨ سم · الخصر ٨٤-٩١ سم · الأرداف ١٠٩-١١٥ سم\nالأحذية: قيسي القدم من الكعب إلى الأصابع. مقاس ٣٨ يساوي ٢٤ سم، وكل مقاس يزيد نحو ٠٫٧ سم.",
      ),
      [beside("zayy-sizes-photo", "pair-1", "end", bi("How to measure", "كيف تقيسين"), bi("Use a soft tape over light clothes. Keep it level and do not pull it tight.", "استخدمي شريطًا مرنًا فوق ملابس خفيفة، واجعليه مستويًا من دون شد."), { button: bi("Ask us", "اسألينا"), link: zayyLink("contact") })],
    ),
    page("delivery", bi("Delivery", "التوصيل"), bi("We prepare your order within one working day. It reaches Amman in 1 to 2 working days, and the other cities in 2 to 4.", "نجهّز طلبك خلال يوم عمل واحد. يصل إلى عمّان خلال يوم إلى يومي عمل، وإلى باقي المدن خلال يومين إلى أربعة."), [
      beside("zayy-delivery-photo", "mosaic-3", "start", bi("Ready to wear", "جاهزة للبس"), bi("Dresses travel on a hanger or folded flat in tissue paper, so they need little ironing.", "تصل الفساتين معلّقة أو مطوية بورق ناعم، فلا تحتاج إلا كيًّا خفيفًا.")),
    ]),
    page("returns", bi("Exchanges", "الاستبدال"), bi("Exchange an unworn piece with its tags within 14 days of receiving it. Send us your order number and the size or color you want.", "استبدلي القطعة غير الملبوسة مع بطاقاتها خلال ١٤ يومًا من استلامها. أرسلي لنا رقم طلبك والمقاس أو اللون الذي تريدينه."), [
      beside("zayy-returns-photo", "pair-2", "end", bi("Try it at home first", "جرّبيها في البيت أولًا"), bi("Wear it with the shoes you have in mind before you take the tags off.", "البسيها مع الحذاء الذي تفكرين فيه قبل نزع البطاقات."), { button: bi("Ask for an exchange", "اطلبي استبدالًا"), link: zayyLink("contact") }),
    ]),
    page("care", bi("Care guide", "العناية بالقطع"), bi("Wash dark colors inside out and in cold water.\nDry knits flat so they keep their shape.\nIron satin on the inside, with low heat.\nKeep leather bags filled with paper, away from the sun.", "اغسلي الألوان الداكنة مقلوبة وبماء بارد.\nجففي الكنزات مفرودة لتحافظ على شكلها.\nاكوي الساتان من الداخل بحرارة منخفضة.\nاحفظي الحقائب الجلدية محشوة بالورق وبعيدًا عن الشمس.")),
    page("journal", bi("Journal", "المدونة"), bi("Short notes on choosing and combining what you wear.", "ملاحظات قصيرة عن اختيار ما تلبسين وتنسيقه."), [
      {
        id: "zayy-journal-list",
        type: "tiles",
        visible: true,
        settings: {
          title: NONE,
          columns: 3,
          style: "classic",
          nameLook: "under",
          items: [
            { image: photo("look-1"), label: bi("One bag for the whole week", "حقيبة واحدة للأسبوع كله"), text: bi("What to look for before the color.", "ما الذي تنظرين إليه قبل اللون."), button: bi("Read more", "اقرئي المزيد"), link: zayyLink("bag") },
            { image: photo("look-2"), label: bi("Three colors are enough", "ثلاثة ألوان تكفي"), text: bi("An easy way to combine pieces.", "طريقة سهلة لتنسيق القطع."), button: bi("Read more", "اقرئي المزيد"), link: zayyLink("colors") },
          ],
        },
      },
    ]),
    page(
      "bag",
      bi("One bag for the whole week", "حقيبة واحدة للأسبوع كله"),
      bi("Start with what you carry every day, then choose the size.\nA strap you can lengthen works for the hand and the shoulder.\nA plain color in the family of your shoes goes with almost everything.", "ابدئي بما تحملينه كل يوم، ثم اختاري الحجم.\nالحزام القابل للتطويل يناسب اليد والكتف.\nلون سادة قريب من لون أحذيتك يناسب كل شيء تقريبًا."),
      [beside("zayy-bag-photo", "look-1", "start", bi("Check the inside", "تفقّدي الداخل"), bi("One pocket with a zip and one open pocket save a lot of searching.", "جيب بسحاب وآخر مفتوح يوفران عليك كثيرًا من البحث."), { button: bi("Shop now", "تسوّقي الآن"), link: "products" })],
    ),
    page(
      "colors",
      bi("Three colors are enough", "ثلاثة ألوان تكفي"),
      bi("Pick a base color for the largest piece.\nAdd a second, quieter one.\nLeave the third for something small: a scarf, shoes or a bag.", "اختاري لونًا أساسيًا للقطعة الأكبر.\nأضيفي لونًا ثانيًا أهدأ.\nواتركي الثالث لشيء صغير: شال أو حذاء أو حقيبة."),
      [beside("zayy-colors-photo", "look-2", "end", bi("Try it on the bed", "جرّبيها على السرير"), bi("Lay the pieces next to each other in daylight before you put them on.", "ضعي القطع بجانب بعضها في ضوء النهار قبل أن تلبسيها."), { button: bi("Shop now", "تسوّقي الآن"), link: "products" })],
    ),
  ];
}
