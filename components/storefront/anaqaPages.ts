import type { InfoPage } from "../InfoPages";
import { richPlain, type RichDoc } from "../richDoc";
import type { Bi, SectionConfig } from "./config";

/* The sub pages of "Anaqa" (see anaqaTheme.ts): about, contact, the journal and its article, questions, sizes, delivery,
   exchanges and the photo credits. Each is built with the store designer's own elements. They belong to the theme's sample store: on a merchant's
   store a link to one goes to his own page of the same kind, or is left out (see mergeFooter and relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const NONE = bi("", "");

/** The id of each page (9360 to 9369 belong to Anaqa). They are fixed, so the links of the theme can point at them. */
export const anaqaPageId = { about: 9360, contact: 9361, journal: 9362, coats: 9363, faq: 9364, sizes: 9365, delivery: 9366, returns: 9367, credits: 9368 } as const;
export type AnaqaPage = keyof typeof anaqaPageId;
export const anaqaLink = (k: AnaqaPage) => `page:${anaqaPageId[k]}`;

/** The photos of the sample store whose licence asks for a visible credit (the rest need none: public/demo/anaqa/SOURCES.md) */
export const anaqaCredits: { name: Bi; by: string; licence: "CC BY-SA 4.0" | "CC BY 2.0"; page: string }[] = [
  { name: bi("Long green coat", "معطف أخضر طويل"), by: "Mario Grisolli", licence: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Casaco_-_Zulnie_David,_Casa_Museu_Eva_Klabin_(EK02757).jpg" },
  { name: bi("Olive toggle coat", "معطف زيتي محبوك"), by: "Mario Grisolli", licence: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Casaco_-_Zulnie_David,_Casa_Museu_Eva_Klabin_(EK02762)_-_a.jpg" },
  { name: bi("Brown wool coat", "معطف صوف بني"), by: "Mario Grisolli", licence: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Casaco_-_Celia_Chien,_Casa_Museu_Eva_Klabin_(EK02763).jpg" },
  { name: bi("Red velvet dress", "فستان مخمل أحمر"), by: "Mario Grisolli", licence: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Casaco_-_Emilia_Bellini,_Casa_Museu_Eva_Klabin_(EK02749).jpg" },
  { name: bi("Peach satin coat", "معطف ساتان خوخي"), by: "Mario Grisolli", licence: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Casaco_-_Jean_Patou,_Casa_Museu_Eva_Klabin_(EK02719).jpg" },
  { name: bi("Lime wool coat", "معطف صوف ليموني"), by: "Mario Grisolli", licence: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Casaco_-_Jean_Patou,_Casa_Museu_Eva_Klabin_(EK02764).jpg" },
  { name: bi("Belted cream trench", "ترنش كريمي بحزام"), by: "Mario Grisolli", licence: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Casaco_-_P._Piardino,_Casa_Museu_Eva_Klabin_(EK02772).jpg" },
  { name: bi("Blue wool blazer", "بليزر صوف أزرق"), by: "ajay_suresh", licence: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:Navy_Blazer_(51011161195).jpg" },
  { name: bi("Green satin handbag", "حقيبة ساتان خضراء"), by: "Mario Grisolli", licence: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Bolsa,_Casa_Museu_Eva_Klabin_(EK02841).jpg" },
  { name: bi("Black bow hat", "قبعة سوداء بشريط"), by: "Mario Grisolli", licence: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Chap%C3%A9u_-_Cesare_Canessa,_Casa_Museu_Eva_Klabin_(EK02853).jpg" },
  { name: bi("Gold pleated clutch", "كلتش ذهبي بثنيات"), by: "Mario Grisolli", licence: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Bolsa,_Casa_Museu_Eva_Klabin_(EK02842).jpg" },
  { name: bi("Black ankle boots", "بوت أسود قصير"), by: "Mario Grisolli", licence: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Bota,_Casa_Museu_Eva_Klabin_(EK02812).jpg" },
  { name: bi("Sage dress set", "طقم فستان أخضر"), by: "Mario Grisolli", licence: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Conjunto_de_vestido_e_bolero_-_Zulnie_David,_Casa_Museu_Eva_Klabin_(EK02748).jpg" },
  { name: bi("Long floral set", "طقم طويل مزهّر"), by: "Mario Grisolli", licence: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Conjunto_de_vestido_e_bolero_-_Zulnie_David,_Casa_Museu_Eva_Klabin_(EK02740).jpg" },
  { name: bi("Fuchsia woven set", "طقم فوشيا منسوج"), by: "Mario Grisolli", licence: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Conjunto_de_vestido_e_casaco_-_Celia_Chien,_Casa_Museu_Eva_Klabin_(EK02726).jpg" },
];
const LICENCE = { "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/", "CC BY 2.0": "https://creativecommons.org/licenses/by/2.0/" } as const;
/** The list of credits: each photo's own page, who took it and its licence */
const creditDoc = (l: "en" | "ar"): RichDoc => [
  { k: "p", r: [{ t: l === "ar" ? "قصصنا هذه الصور ووحّدنا خلفياتها، وتبقى النسخ المعدّلة من صور CC BY-SA تحت الرخصة نفسها." : "We cropped these photos and evened out their backdrops. The changed CC BY-SA photos stay under the same licence." }] },
  { k: "ul", li: anaqaCredits.map((c) => ({ r: [{ t: c.name[l], href: c.page }, { t: l === "ar" ? `، تصوير ${c.by}، ` : `, photo by ${c.by}, ` }, { t: c.licence, href: LICENCE[c.licence] }] })) },
];
/** The same credits as plain text, with each address written out: what shows wherever a page's formatted text does not */
const creditText = (l: "en" | "ar") =>
  [
    richPlain(creditDoc(l).slice(0, 1)),
    ...anaqaCredits.map((c) => `${c.name[l]}${l === "ar" ? "، تصوير" : ", photo by"} ${c.by}${l === "ar" ? "،" : ","} ${c.licence}: ${c.page}`),
    ...Object.entries(LICENCE).map(([name, url]) => `${name}: ${url}`),
  ].join("\n");

/** Words beside a picture */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, more?: { button: Bi; link: string }): SectionConfig => ({
  id,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: `/demo/anaqa/${image}.jpg`, imageSide: side, sizes: { title: 30, body: 15 }, ...more },
});

export function anaqaPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: AnaqaPage, title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: anaqaPageId[k], type: k === "returns" ? 1 : 0, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", bi("About us", "من نحن"), bi("We sell clothes for women and men that you can wear for years, not for one season.", "نبيع ملابس للنساء والرجال تُلبس لسنوات، لا لموسم واحد."), [
      beside("anaqa-about-start", "rail", "start", bi("It began with one rail", "بدأنا بعلّاقة واحدة"), bi("We hung twelve jackets in a small room and asked friends to try them. What nobody took off is what we still sell.", "علّقنا اثني عشر جاكيتًا في غرفة صغيرة وطلبنا من الأصدقاء تجربتها. ما لم يخلعه أحد هو ما نبيعه حتى اليوم.")),
      beside("anaqa-about-now", "coat-olive-close", "end", bi("How we choose", "كيف نختار"), bi("Good cloth first, then the cut, then the color. If a pocket is only for show, we send the piece back.", "القماش الجيد أولًا، ثم القصّة، ثم اللون. وإن كان الجيب للزينة فقط، نعيد القطعة."), { button: bi("See the products", "شاهد المنتجات"), link: "products" }),
      {
        id: "anaqa-about-credits",
        type: "text",
        visible: true,
        settings: {
          title: bi("Photo credits", "حقوق الصور"),
          body: bi("Coats, dresses, bags, hat and boots: Mario Grisolli, CC BY-SA 4.0, pieces kept at Casa Museu Eva Klabin.\nBlue blazer: ajay_suresh, CC BY 2.0.", "المعاطف والفساتين والحقائب والقبعة والبوت: Mario Grisolli، رخصة CC BY-SA 4.0، والقطع محفوظة في Casa Museu Eva Klabin.\nالبليزر الأزرق: ajay_suresh، رخصة CC BY 2.0."),
          align: "start",
          tint: false,
          sizes: { title: 24, body: 15 },
          button: bi("See each photo and its licence", "شاهد كل صورة ورخصتها"),
          link: anaqaLink("credits"),
        },
      },
    ]),
    page("contact", bi("Contact us", "اتصل بنا"), bi("Ask about a size, a color or your order. We answer every day from 10 am to 8 pm.", "اسألنا عن مقاس أو لون أو عن طلبك. نرد يوميًا من ١٠ صباحًا حتى ٨ مساءً."), [
      { id: "anaqa-contact-form", type: "contact", visible: true, settings: { title: bi("Send us a message", "أرسل لنا رسالة"), text: NONE, button: bi("Send", "إرسال"), thanks: bi("Thank you. We will write back soon.", "شكرًا لك. سنكتب إليك قريبًا."), phone: true } },
    ]),
    page("journal", bi("Journal", "المدونة"), bi("Short notes on choosing clothes and looking after them.", "ملاحظات قصيرة عن اختيار الملابس والعناية بها."), [
      beside("anaqa-journal-coats", "coat-brown-close", "start", bi("How a good coat should fit", "كيف يكون المعطف مناسبًا"), bi("Three places to check in front of the mirror.", "ثلاثة مواضع تنظر إليها أمام المرآة."), { button: bi("Read", "اقرأ"), link: anaqaLink("coats") }),
    ]),
    page(
      "coats",
      bi("How a good coat should fit", "كيف يكون المعطف مناسبًا"),
      bi(
        "Shoulders: the seam sits where your arm begins. A tailor can fix almost anything else.\nBack: cross your arms. If it pulls, take the next size.\nSleeves: wear a jumper under it, then check that the cuff still covers your wrist.",
        "الأكتاف: تقع الخياطة حيث يبدأ ذراعك. وما عداها يصلحه الخياط غالبًا.\nالظهر: اشبك ذراعيك، فإن شدّ عليك خذ المقاس الأكبر.\nالأكمام: البسه فوق كنزة، ثم تأكد أن الكم يغطي معصمك.",
      ),
      [beside("anaqa-coats-photo", "coat-green-close", "end", bi("After the season", "بعد انتهاء الموسم"), bi("Brush it, air it for a day, and hang it on a wide hanger.", "نظّفه بالفرشاة وهوِّه يومًا، ثم علّقه على علّاقة عريضة."), { button: bi("See the coats", "شاهد المعاطف"), link: "products" })],
    ),
    page("faq", bi("Questions", "الأسئلة الشائعة"), bi("The answers people ask us for most.", "إجابات أكثر ما نُسأل عنه."), [
      {
        id: "anaqa-faq-rows",
        type: "faq",
        visible: true,
        settings: {
          title: NONE,
          firstOpen: true,
          items: [
            { q: bi("How do I choose my size?", "كيف أختار مقاسي؟"), a: bi("Take your usual size, or compare a coat you own with our size guide.", "اختر مقاسك المعتاد، أو قارن معطفًا لديك بدليل المقاسات.") },
            { q: bi("When does my order arrive?", "متى يصل طلبي؟"), a: bi("1 to 2 working days in Amman, 2 to 4 in the other cities.", "من يوم إلى يومي عمل في عمّان، ومن يومين إلى أربعة في باقي المدن.") },
            { q: bi("Can I pay in cash?", "هل يمكنني الدفع نقدًا؟"), a: bi("Yes, when the order reaches you.", "نعم، عند وصول الطلب إليك.") },
            { q: bi("Can I exchange a piece?", "هل يمكنني استبدال قطعة؟"), a: bi("Yes, within 14 days, unworn and with its tags.", "نعم، خلال ١٤ يومًا، غير ملبوسة ومع بطاقاتها.") },
          ],
        },
      },
    ]),
    page(
      "sizes",
      bi("Size guide", "دليل المقاسات"),
      bi(
        "S: chest 88–94 cm · waist 70–76 cm\nM: chest 95–101 cm · waist 77–83 cm\nL: chest 102–109 cm · waist 84–91 cm\nXL: chest 110–117 cm · waist 92–99 cm\nMeasure over a shirt, with the tape flat and not tight.",
        "S: الصدر ٨٨–٩٤ سم · الخصر ٧٠–٧٦ سم\nM: الصدر ٩٥–١٠١ سم · الخصر ٧٧–٨٣ سم\nL: الصدر ١٠٢–١٠٩ سم · الخصر ٨٤–٩١ سم\nXL: الصدر ١١٠–١١٧ سم · الخصر ٩٢–٩٩ سم\nقِس فوق القميص، والشريط مستوٍ وغير مشدود.",
      ),
      [beside("anaqa-sizes-photo", "blazer-blue", "end", bi("Between two sizes?", "بين مقاسين؟"), bi("Take the larger for a coat and the smaller for a blazer.", "خذ الأكبر للمعطف والأصغر للبليزر."), { button: bi("Ask us", "اسألنا"), link: anaqaLink("contact") })],
    ),
    page("delivery", bi("Delivery", "الشحن والتوصيل"), bi("We pack your order within one working day. It reaches Amman in 1 to 2 working days, and the other cities in 2 to 4.", "نجهّز طلبك خلال يوم عمل واحد. يصل إلى عمّان خلال يوم إلى يومي عمل، وإلى باقي المدن خلال يومين إلى أربعة."), [
      beside("anaqa-delivery-photo", "scarf-stripes", "start", bi("Folded with care", "مطوي بعناية"), bi("Coats travel on their hanger in a cloth cover. Everything else is folded in paper.", "تصلك المعاطف على علّاقتها داخل غطاء قماشي، وكل ما عداها مطوي في ورق.")),
    ]),
    page("returns", bi("Exchanges and returns", "الاستبدال والاسترجاع"), bi("Exchange or return an unworn piece with its tags within 14 days of receiving it. Send us your order number first.", "استبدل القطعة غير الملبوسة مع بطاقاتها أو أرجعها خلال ١٤ يومًا من استلامها. أرسل لنا رقم طلبك أولًا."), [
      beside("anaqa-returns-photo", "jacket-grey", "end", bi("Try it on at home", "جرّبه في البيت"), bi("Wear it over what you would normally wear with it, before you take the tags off.", "البسه فوق ما تلبسه معه عادة، قبل نزع البطاقات."), { button: bi("Contact us", "اتصل بنا"), link: anaqaLink("contact") }),
    ]),
    { ...page("credits", bi("Photo credits", "حقوق الصور"), bi(creditText("en"), creditText("ar"))), rich: { en: creditDoc("en"), ar: creditDoc("ar") } },
  ];
}
