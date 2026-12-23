import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The sub pages of "Khatwa" (khatwaTheme.ts): about us, questions, stores, materials and care, the blog and two of its
   posts, exchanges and contact. Like the shoe stores it follows, most end with a few questions and a photo beside a short
   text. Built only with the store designer's own elements. They belong to the theme's sample store: on a merchant's store a
   link to one goes to his own page of the same kind, or is left out (see mergeFooter and relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/khatwa/${f}.jpg`;

/** The id of each page (9260 to 9269 belong to Khatwa). They are fixed, so the links of the theme can point at them. */
export const khatwaPageId = { about: 9260, faq: 9261, stores: 9262, care: 9263, blog: 9264, city: 9265, returns: 9266, contact: 9267, made: 9268 } as const;
export type KhatwaPage = keyof typeof khatwaPageId;
export const khatwaLink = (k: KhatwaPage) => `page:${khatwaPageId[k]}`;

const NONE = bi("", "");
const STONE = "#f3f4ed";

/** The photo beside a short text that closes the home page and the sub pages (its id is the place it is on) */
export const khatwaBand = (id: string): SectionConfig => ({
  id,
  type: "text",
  visible: true,
  bg: STONE,
  settings: {
    title: bi("COMFORTABLE SHOES AND BAGS FOR EVERY DAY", "أحذية وحقائب مريحة لكل يوم"),
    body: bi(
      "Sneakers for long days, leather shoes for work and bags that carry what you need. We keep the shapes simple, the materials easy to care for, and the sizes honest.",
      "أحذية رياضية للأيام الطويلة، وأحذية جلدية للعمل، وحقائب تتسع لما تحتاجه. أشكال بسيطة، ومواد سهلة العناية، ومقاسات دقيقة.",
    ),
    align: "start",
    tint: false,
    image: photo("story"),
    imageSide: "start",
    sizes: { title: 24 },
  },
});

export function khatwaPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: KhatwaPage, title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: khatwaPageId[k], type: k === "returns" ? 1 : 0, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  const beside = (id: string, img: string, side: "start" | "end", title: Bi, body: Bi): SectionConfig => ({ id: `khatwa-${id}`, type: "text", visible: true, settings: { title, body, align: "start", tint: false, image: photo(img), imageSide: side, sizes: { title: 28 } } });
  const Q = {
    size: { q: bi("How do I choose my size?", "كيف أختار مقاسي؟"), a: bi("Take the size you usually wear. Between two sizes, take the bigger one.", "خذ المقاس الذي تلبسه عادة. وإن كنت بين مقاسين فخذ الأكبر.") },
    delivery: { q: bi("How long does delivery take?", "كم يستغرق التوصيل؟"), a: bi("1 to 2 working days in Amman, and 2 to 4 in the other cities.", "من يوم إلى يومي عمل في عمّان، ومن يومين إلى أربعة في باقي المدن.") },
    exchange: { q: bi("Can I exchange a pair?", "هل يمكنني استبدال الحذاء؟"), a: bi("Yes, within 14 days, if it was tried indoors only and is in its box.", "نعم، خلال ١٤ يومًا إذا جُرّب داخل البيت فقط وكان في علبته.") },
    clean: { q: bi("How do I clean leather?", "كيف أنظّف الجلد؟"), a: bi("Brush off the dust, wipe with a damp cloth, then rub in a little cream.", "أزل الغبار بالفرشاة، وامسحه بقطعة قماش رطبة، ثم ادهنه بقليل من الكريم.") },
    pickup: { q: bi("Can I collect my order from a store?", "هل يمكنني استلام طلبي من المتجر؟"), a: bi("Yes. Write the store you prefer in the order notes and we call you when it is ready.", "نعم. اكتب المتجر الذي تفضّله في ملاحظات الطلب ونتصل بك عندما يجهز.") },
  };
  const rows = (id: string, title: Bi, items: { q: Bi; a: Bi }[], firstOpen = false): SectionConfig => ({ id: `khatwa-${id}-rows`, type: "faq", visible: true, settings: { title, firstOpen, items } });
  const FAQ = bi("FAQ", "الأسئلة الشائعة");

  return [
    page(
      "about",
      bi("About us", "من نحن"),
      bi("We are a small shoe and bag store. We choose simple shapes that go with what you already own, and we try every pair ourselves before it reaches the shelf.", "نحن متجر صغير للأحذية والحقائب. نختار أشكالًا بسيطة تناسب ما لديك، ونجرّب كل حذاء بأنفسنا قبل أن يصل إلى الرف."),
      [
        beside("about-shoes", "sneaker-brown", "start", bi("OUR SHOES", "أحذيتنا"), bi("Sneakers, canvas and leather shoes in the sizes people ask for most, with laces you can replace and soles you can clean.", "أحذية رياضية وقماشية وجلدية بأكثر المقاسات طلبًا، بأربطة يمكن تبديلها ونعال يسهل تنظيفها.")),
        beside("about-bags", "bag-stone", "end", bi("OUR BAGS", "حقائبنا"), bi("Bags for work and for the weekend, with a firm base, a strong handle and room for what you carry every day.", "حقائب للعمل ولعطلة نهاية الأسبوع، بقاعدة ثابتة ومقبض متين ومساحة لما تحمله كل يوم.")),
        rows("about", FAQ, [Q.size, Q.delivery, Q.exchange]),
        khatwaBand("khatwa-about-band"),
      ],
    ),
    page("faq", FAQ, bi("Short answers to what we are asked most.", "إجابات قصيرة عن أكثر ما نُسأل عنه."), [rows("faq", NONE, [Q.size, Q.delivery, Q.exchange, Q.clean, Q.pickup], true), khatwaBand("khatwa-faq-band")]),
    page("stores", bi("Store locations", "مواقع المتاجر"), bi("Visit us to try a pair on.", "زرنا لتجرّب الحذاء بنفسك."), [
      beside("stores-amman", "city", "start", bi("AMMAN", "عمّان"), bi("Jabal Amman\nSaturday to Thursday: 10 am to 9 pm\nFriday: 3 pm to 9 pm", "جبل عمّان\nالسبت إلى الخميس: ١٠ صباحًا حتى ٩ مساءً\nالجمعة: ٣ مساءً حتى ٩ مساءً")),
      beside("stores-irbid", "bag-tan", "end", bi("IRBID", "إربد"), bi("University Street\nSaturday to Thursday: 11 am to 9 pm", "شارع الجامعة\nالسبت إلى الخميس: ١١ صباحًا حتى ٩ مساءً")),
      rows("stores", FAQ, [Q.pickup, Q.exchange]),
      khatwaBand("khatwa-stores-band"),
    ]),
    page("care", bi("Materials and care", "المواد والعناية"), bi("What our shoes and bags are made of, and how to keep them looking good.", "ممّ صُنعت أحذيتنا وحقائبنا، وكيف تحافظ على شكلها."), [
      beside("care-leather", "shoe-black", "start", bi("LEATHER", "الجلد"), bi("1. Brush off the dust while it is dry.\n2. Rub in a little cream with a soft cloth.\n3. Keep it away from heaters.", "١. أزل الغبار بالفرشاة وهو جاف.\n٢. ادهنه بقليل من الكريم بقطعة قماش ناعمة.\n٣. أبعده عن المدافئ.")),
      beside("care-canvas", "canvas-navy-b", "end", bi("CANVAS", "القماش"), bi("1. Take the laces out and wash them alone.\n2. Clean the cloth with cool water and mild soap.\n3. Dry it in the shade.", "١. انزع الأربطة واغسلها وحدها.\n٢. نظّف القماش بماء بارد وصابون لطيف.\n٣. جفّفه في الظل.")),
      beside("care-stitch", "stitched-b", "start", bi("HAND STITCHING", "الخياطة اليدوية"), bi("1. Do not soak it in water.\n2. Rub a little wax on the thread once a season.\n3. If a stitch opens, bring it to us.", "١. لا تنقعه في الماء.\n٢. ادهن الخيط بقليل من الشمع مرة كل موسم.\n٣. إذا انفتحت غرزة فأحضره إلينا.")),
      khatwaBand("khatwa-care-band"),
    ]),
    page("blog", bi("Blog", "المدونة"), bi("News and tips from the store.", "أخبار ونصائح من المتجر."), [
      {
        id: "khatwa-blog-tiles",
        type: "tiles",
        visible: true,
        settings: {
          title: NONE,
          columns: 3,
          style: "classic",
          nameLook: "under",
          items: [
            { image: photo("city"), label: bi("An evening walk in Amman", "مشوار مسائي في عمّان"), link: khatwaLink("city"), text: bi("Stairs, old streets and tea at the end.", "أدراج وشوارع قديمة وشاي في النهاية."), button: bi("Read more", "اقرأ المزيد") },
            { image: photo("stitched-b"), label: bi("How a leather shoe is made", "كيف يُصنع الحذاء الجلدي"), link: khatwaLink("made"), text: bi("From the wooden last to the final stitch.", "من القالب الخشبي حتى الغرزة الأخيرة."), button: bi("Read more", "اقرأ المزيد") },
            { image: photo("sneaker-cream"), label: bi("How to keep light shoes clean", "كيف تحافظ على الحذاء الفاتح"), link: khatwaLink("care"), text: bi("Three steps for leather and canvas.", "ثلاث خطوات للجلد والقماش."), button: bi("Read more", "اقرأ المزيد") },
          ],
        },
      },
      khatwaBand("khatwa-blog-band"),
    ]),
    page(
      "city",
      bi("An evening walk in Amman", "مشوار مسائي في عمّان"),
      bi(
        "Amman is built on hills, and stairs are often the shortest way between two streets. Start late in the afternoon, when it is cooler and the shade is long.\n\nGo down first and have tea at the bottom. Then climb slowly and stop at every landing to look back.",
        "بُنيت عمّان على الجبال، والأدراج هي غالبًا أقصر طريق بين شارعين. ابدأ قبيل المغرب، حين يعتدل الجو ويطول الظل.\n\nانزل أولًا واشرب الشاي في الأسفل، ثم اصعد على مهل وتوقّف عند كل استراحة لتنظر خلفك.",
      ),
      [beside("city-photo", "city", "start", bi("WHAT TO WEAR", "ماذا تلبس"), bi("A pair that holds on smooth stone, and a light bag that leaves your hands free.", "حذاءً يثبت على الحجر الأملس، وحقيبة خفيفة تترك يديك حرّتين.")), khatwaBand("khatwa-city-band")],
    ),
    page(
      "made",
      bi("How a leather shoe is made", "كيف يُصنع الحذاء الجلدي"),
      bi(
        "A leather shoe starts with a last, a wooden form in the shape of a foot. The leather is cut, stretched over it and left to take its shape.\n\nThen the upper is stitched to the sole, one hole at a time, and the shoe is brushed and laced.",
        "يبدأ الحذاء الجلدي بقالب خشبي على شكل القدم. يُقصّ الجلد ويُشدّ فوقه ويُترك حتى يأخذ شكله.\n\nثم يُخاط الوجه بالنعل ثقبًا بعد ثقب، ويُلمّع الحذاء وتُركّب أربطته.",
      ),
      [beside("made-photo", "stitched-b", "end", bi("THE STITCHING", "الخياطة"), bi("On a hand-stitched pair you can follow the thread all the way around the sole.", "في الحذاء المخيط يدويًا يمكنك أن تتبع الخيط حول النعل كله.")), khatwaBand("khatwa-made-band")],
    ),
    page(
      "returns",
      bi("Return and exchange", "الاسترجاع والاستبدال"),
      bi(
        "You can return or exchange a pair within 14 days of receiving it, if it was tried indoors only and is in its box. Contact us with your order number and the size you need, and we arrange the pick-up.",
        "يمكنك إرجاع الحذاء أو استبداله خلال ١٤ يومًا من استلامه إذا جُرّب داخل البيت فقط وكان في علبته. تواصل معنا برقم الطلب والمقاس الذي تحتاجه ونرتّب الاستلام.",
      ),
      [khatwaBand("khatwa-returns-band")],
    ),
    page("contact", bi("Contact us", "تواصل معنا"), bi("Ask about a size, an order or a pair. We answer every day from 10 am to 8 pm.", "اسأل عن مقاس أو طلب أو حذاء. نرد يوميًا من ١٠ صباحًا حتى ٨ مساءً."), [
      { id: "khatwa-contact-form", type: "contact", visible: true, settings: { title: bi("Send us a message", "أرسل لنا رسالة"), text: NONE, button: bi("Send", "إرسال"), thanks: bi("Thank you. We will get back to you soon.", "شكرًا لك. سنرد عليك قريبًا."), phone: true } },
    ]),
  ];
}
