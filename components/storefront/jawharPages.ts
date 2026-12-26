import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The sub pages of "Jawhar" (see jawharTheme.ts): about, contact, questions, ring sizes, delivery, returns, care, and the
   journal with its two articles. Each is built with the store designer's own elements. They belong to the theme's sample
   store: on a merchant's store a link to one goes to his own page of the same kind, or is left out (see mergeFooter and
   relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/jawhar/${f}.jpg`;
const NONE = bi("", "");

/** The id of each page (9410 to 9419 belong to Jawhar). They are fixed, so the links of the theme can point at them. */
export const jawharPageId = { about: 9410, contact: 9411, faq: 9412, sizes: 9413, delivery: 9414, returns: 9415, care: 9416, journal: 9417, stones: 9418, old: 9419 } as const;
export type JawharPage = keyof typeof jawharPageId;
export const jawharLink = (k: JawharPage) => `page:${jawharPageId[k]}`;

/** Words beside a picture */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, more?: { button: Bi; link: string }): SectionConfig => ({
  id,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, ...more },
});
/** An icon, a title and a line, with no box around them, as on the home page */
const points = (id: string, items: { icon: "truck" | "shield" | "returns" | "gift" | "clock" | "chat"; title: Bi; desc: Bi }[]): SectionConfig => ({
  id,
  type: "perks",
  visible: true,
  settings: { align: "center", cardBg: "#f7f5ef", border: "none", items },
});

/** The questions of the home page and of the questions page */
export const jawharFaq = [
  { q: bi("How do I know my ring size?", "كيف أعرف مقاس خاتمي؟"), a: bi("Measure the inside of a ring that fits you and compare it with our size guide. Between two sizes, take the larger one.", "قِس القطر الداخلي لخاتم يناسبك وقارنه بدليل المقاسات. وإن كنت بين مقاسين فاختر الأكبر.") },
  { q: bi("Does each piece come with a certificate?", "هل تصل القطعة مع شهادة؟"), a: bi("Yes. The card in the box says the karat, the weight and the stones.", "نعم. البطاقة داخل العلبة تذكر العيار والوزن والأحجار.") },
  { q: bi("Can I exchange a ring that does not fit?", "هل يمكنني تبديل خاتم غير مناسب؟"), a: bi("Yes, once and at no cost, within 14 days and before it is worn.", "نعم، مرة واحدة دون كلفة، خلال ١٤ يومًا وقبل لبسه.") },
  { q: bi("Do you wrap gifts?", "هل تغلّفون الهدايا؟"), a: bi("Every piece comes in a box. Write your words with the order and we put them on a card.", "كل قطعة تصل في علبة. اكتب كلماتك مع الطلب ونضعها على بطاقة.") },
  { q: bi("When does my order arrive?", "متى يصل طلبي؟"), a: bi("1 to 2 working days in Amman, 2 to 4 in the other cities.", "من يوم إلى يومي عمل في عمّان، ومن يومين إلى أربعة في باقي المدن.") },
];

export function jawharPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: JawharPage, title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: jawharPageId[k], type: k === "returns" ? 1 : 0, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", bi("About us", "من نحن"), bi("A small jewelry shop: rings, earrings, necklaces and bracelets in gold and silver, with stones chosen one by one.", "متجر مجوهرات صغير: خواتم وأقراط وقلائد وأساور من الذهب والفضة، بأحجار نختارها واحدًا واحدًا."), [
      beside("jawhar-about-start", "rings-hand", "start", bi("Made to be worn", "صُنعت لتُلبس"), bi("We make pieces for every day, not for the drawer. The edges are smooth, the stones sit low, and the clasps open with one hand.", "نصنع قطعًا لكل يوم، لا للدرج. الحواف ناعمة والأحجار منخفضة والأقفال تُفتح بيد واحدة."), { button: bi("See the pieces", "شاهد القطع"), link: "products" }),
      points("jawhar-about-points", [
        { icon: "shield", title: bi("Karat and weight", "العيار والوزن"), desc: bi("Written on the card in every box", "مكتوبان على بطاقة في كل علبة") },
        { icon: "gift", title: bi("Ready to give", "جاهزة للإهداء"), desc: bi("Every piece comes in its own box", "كل قطعة تصل في علبتها") },
        { icon: "chat", title: bi("Ask before you buy", "اسأل قبل الشراء"), desc: bi("We help you with size and stone", "نساعدك في المقاس والحجر") },
      ]),
    ]),
    page("contact", bi("Contact us", "تواصل معنا"), bi("Ask about a size, a stone or an order. We answer every day except Friday.", "اسأل عن مقاس أو حجر أو طلب. نرد كل يوم ما عدا الجمعة."), [
      { id: "jawhar-contact-form", type: "contact", visible: true, settings: { title: bi("Send a message", "أرسل رسالة"), text: NONE, button: bi("Send the message", "إرسال الرسالة"), thanks: bi("Thank you. We will write back soon.", "شكرًا لك. سنكتب إليك قريبًا."), phone: true } },
      points("jawhar-contact-points", [
        { icon: "clock", title: bi("Hours", "أوقات الرد"), desc: bi("Saturday to Thursday, 10 to 8", "من السبت إلى الخميس، ١٠ إلى ٨") },
        { icon: "chat", title: bi("Sizes", "المقاسات"), desc: bi("Tell us the size of a ring you wear", "اكتب لنا مقاس خاتم تلبسه") },
        { icon: "shield", title: bi("Your order", "طلبك"), desc: bi("Keep the order number at hand", "جهّز رقم الطلب") },
      ]),
    ]),
    page("faq", bi("Questions", "الأسئلة الشائعة"), bi("Short answers to what we are asked most.", "إجابات قصيرة لأكثر ما نُسأل عنه."), [{ id: "jawhar-faq-rows", type: "faq", visible: true, settings: { title: NONE, firstOpen: true, items: jawharFaq } }]),
    page(
      "sizes",
      bi("Ring sizes", "مقاسات الخواتم"),
      bi(
        "Lay a ring that fits you on a ruler and measure the inside, from edge to edge.\nSize 12: 16.5 mm\nSize 14: 17.2 mm\nSize 16: 17.8 mm\nSize 18: 18.5 mm\nMeasure at the end of the day: fingers are a little wider then.",
        "ضع خاتمًا يناسبك على مسطرة وقِس قطره الداخلي من الحافة إلى الحافة.\nمقاس ١٢: ١٦٫٥ ملم\nمقاس ١٤: ١٧٫٢ ملم\nمقاس ١٦: ١٧٫٨ ملم\nمقاس ١٨: ١٨٫٥ ملم\nقِس في آخر النهار، فالأصابع تكون أعرض قليلًا.",
      ),
      [beside("jawhar-sizes-photo", "own-bands", "end", bi("A gift, and no size?", "هدية ولا تعرف المقاس؟"), bi("Choose the middle size. We exchange it once, at no cost, before it is worn.", "اختر المقاس المتوسط. نبدّله مرة واحدة دون كلفة قبل لبسه."), { button: bi("Ask us", "اسألنا"), link: jawharLink("contact") })],
    ),
    page("delivery", bi("Delivery", "التوصيل"), bi("We prepare your order within one working day. It reaches Amman in 1 to 2 working days and the other cities in 2 to 4. We call before we come, and hand the parcel only to you.", "نجهّز طلبك خلال يوم عمل واحد. يصل إلى عمّان خلال يوم إلى يومي عمل، وإلى باقي المدن خلال يومين إلى أربعة. نتصل قبل الوصول ولا نسلّم الطرد إلا لك."), [
      beside("jawhar-delivery-photo", "parcel", "start", bi("Nothing on it says what is inside", "لا شيء عليه يدل على ما فيه"), bi("The jewelry box is inside the parcel. Ask for gift paper and we wrap it for you.", "علبة المجوهرات داخل الطرد. اطلب ورق الهدايا ونغلّفها لك.")),
    ]),
    page("returns", bi("Returns", "الاسترجاع"), bi("Return a piece that was not worn, in its box and with its card, within 14 days of receiving it. Pieces made to your size or with a name on them are not returned.", "أعد القطعة التي لم تُلبس في علبتها ومع بطاقتها خلال ١٤ يومًا من استلامها. القطع المصنوعة على مقاسك أو المنقوش عليها اسم لا تُسترجع."), [
      beside("jawhar-returns-photo", "parcel-tag", "end", bi("Keep the card", "احتفظ بالبطاقة"), bi("It carries the weight and the number of your piece.", "عليها وزن قطعتك ورقمها."), { button: bi("Ask for a return", "اطلب الاسترجاع"), link: jawharLink("contact") }),
    ]),
    page("care", bi("Care", "العناية بالقطع"), bi("Put your jewelry on last, after perfume and cream.\nWash gold in warm water with a drop of soap and a soft brush.\nPearls only need a soft dry cloth.\nKeep each piece in its own pouch, so nothing is scratched.", "البس مجوهراتك أخيرًا، بعد العطر والكريم.\nاغسل الذهب بماء دافئ وقطرة صابون وفرشاة ناعمة.\nاللؤلؤ يكفيه قماش ناعم جاف.\nاحفظ كل قطعة في كيسها حتى لا يخدش بعضها بعضًا."), [
      beside("jawhar-care-photo", "chandeliers-2", "start", bi("Pearls like to be worn", "اللؤلؤ يحب أن يُلبس"), bi("They keep their shine on the skin better than in a closed drawer.", "يحافظ على لمعانه على البشرة أكثر من الدرج المغلق.")),
    ]),
    page("journal", bi("Journal", "المدونة"), bi("Short notes on stones, gold and old pieces.", "ملاحظات قصيرة عن الأحجار والذهب والقطع القديمة."), [
      {
        id: "jawhar-journal-list",
        type: "tiles",
        visible: true,
        settings: {
          title: NONE,
          columns: 3,
          style: "classic",
          nameLook: "under",
          items: [
            { image: photo("kind-rings"), label: bi("Choosing a green stone", "كيف تختار حجرًا أخضر؟"), text: bi("Look at the color first, then the size.", "انظر إلى اللون أولًا ثم إلى الحجم."), button: bi("Read more", "اقرأ المزيد"), link: jawharLink("stones") },
            { image: photo("old-brooch"), label: bi("Pieces from another time", "قطع من زمن آخر"), text: bi("What old jewelry teaches us.", "ما نتعلمه من المجوهرات القديمة."), button: bi("Read more", "اقرأ المزيد"), link: jawharLink("old") },
            { image: photo("bracelets-brown"), label: bi("Keeping gold bright", "كيف يبقى الذهب لامعًا؟"), text: bi("Warm water, a drop of soap and a soft brush.", "ماء دافئ وقطرة صابون وفرشاة ناعمة."), button: bi("Read more", "اقرأ المزيد"), link: jawharLink("care") },
          ],
        },
      },
    ]),
    page(
      "stones",
      bi("Choosing a green stone", "كيف تختار حجرًا أخضر؟"),
      bi("Look at the stone in daylight, near a window. A good green stays green and does not turn grey.\nSmall lines inside a natural stone are normal. They are how you know it grew in the ground.\nA long cut shows the color best. A round one gives more light.", "انظر إلى الحجر في ضوء النهار قرب نافذة. الأخضر الجيد يبقى أخضر ولا يميل إلى الرمادي.\nالخطوط الصغيرة داخل الحجر الطبيعي أمر عادي، وهي دليل على أنه تكوّن في الأرض.\nالقصّة الطويلة تُظهر اللون أكثر، والدائرية تعطي ضوءًا أكثر."),
      [beside("jawhar-stones-photo", "green-gold-2", "start", bi("A frame protects it", "الإطار يحميه"), bi("Green stones are softer than diamonds. A gold frame around the edge keeps it safe from knocks.", "الأحجار الخضراء أقل صلابة من الألماس. إطار ذهبي حول الحافة يحميها من الصدمات."), { button: bi("Shop now", "تسوّق الآن"), link: "products" })],
    ),
    page(
      "old",
      bi("Pieces from another time", "قطع من زمن آخر"),
      bi("The earring in this photo is a real old piece, kept in a museum. It is not for sale here.\nWe look at pieces like it often. Gold keeps its color for hundreds of years, and good handwork still shows.", "القرط في هذه الصورة قطعة قديمة حقيقية محفوظة في متحف، وليس للبيع هنا.\nننظر كثيرًا إلى قطع مثله. يحتفظ الذهب بلونه مئات السنين، ويبقى العمل اليدوي الجيد ظاهرًا."),
      [beside("jawhar-old-photo", "old-earring", "end", bi("Made by hand", "صُنعت باليد"), bi("Look at the back of an old piece. It is often as neat as the front.", "انظر إلى ظهر القطعة القديمة. كثيرًا ما يكون مرتبًا مثل وجهها."))],
    ),
  ];
}
