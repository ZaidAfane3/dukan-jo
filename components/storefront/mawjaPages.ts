import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The sub pages of "Mawja" (see mawjaTheme.ts): about, contact, questions, delivery, warranty, returns, and the articles with
   its three pieces. Each is built with the store designer's own elements. They belong to the theme's sample store: on a
   merchant's store a link to one goes to his own page of the same kind, or is left out (see mergeFooter and relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/mawja/${f}.jpg`;
const NONE = bi("", "");

/** The id of each page (9470 to 9479 belong to Mawja). They are fixed, so the links of the theme can point at them. */
export const mawjaPageId = { about: 9470, contact: 9471, faq: 9472, delivery: 9473, warranty: 9474, returns: 9475, articles: 9476, headphones: 9477, kettle: 9478, lamp: 9479 } as const;
export type MawjaPage = keyof typeof mawjaPageId;
export const mawjaLink = (k: MawjaPage) => `page:${mawjaPageId[k]}`;

/** The three articles: their picture, their title and one line about each (the home page and the articles page show them) */
export const mawjaArticles: { page: MawjaPage; image: string; title: Bi; text: Bi }[] = [
  { page: "headphones", image: "photo-headphones", title: bi("Which headphones suit you?", "أي سماعة رأس تناسبك؟"), text: bi("Over the ear or in it: what changes in sound, weight and comfort through a long day.", "فوق الأذن أم داخلها: ما الذي يتغير في الصوت والوزن والراحة خلال يوم طويل.") },
  { page: "kettle", image: "photo-kettle", title: bi("A narrow spout, a better cup", "فوهة ضيقة وقهوة أفضل"), text: bi("Why pouring slowly matters, and how to keep the inside of a kettle clean.", "لماذا يهم الصب البطيء، وكيف تحافظ على نظافة الغلاية من الداخل.") },
  { page: "lamp", image: "photo-lamp", title: bi("Where to put a reading lamp", "أين تضع مصباح القراءة؟"), text: bi("Three rules for a light that does not tire your eyes.", "ثلاث قواعد لضوء لا يُتعب عينيك.") },
];

/** Words beside a picture */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, more?: { button: Bi; link: string }): SectionConfig => ({
  id,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, ...more },
});
/** White boxes on the theme's grey, with an icon, a title and a line */
const boxes = (id: string, items: { icon: "truck" | "shield" | "returns" | "gift" | "clock" | "chat"; title: Bi; desc: Bi }[]): SectionConfig => ({
  id,
  type: "perks",
  visible: true,
  bg: "#f3f4f6",
  settings: { align: "center", cardBg: "#ffffff", border: "none", items },
});
const read = bi("Read more", "اقرأ المزيد");

export function mawjaPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: MawjaPage, title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: mawjaPageId[k], type: k === "returns" ? 1 : 0, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", bi("About us", "من نحن"), bi("We sell the devices a home uses every day: speakers and headphones, screens, coffee machines, fans and lamps.", "نبيع الأجهزة التي يستخدمها البيت كل يوم: مكبرات صوت وسماعات وشاشات وآلات قهوة ومراوح ومصابيح."), [
      beside("mawja-about-start", "table", "end", bi("We try it before you do", "نجرّبه قبلك"), bi("Every device spends a week in use before it reaches the shelf. We listen to it, boil with it and leave it running overnight, then write down what we found.", "يبقى كل جهاز قيد الاستخدام أسبوعًا قبل أن يصل إلى الرف. نستمع إليه، ونغلي به الماء، ونتركه يعمل طوال الليل، ثم نكتب ما وجدناه."), { button: bi("See the products", "شاهد المنتجات"), link: "products" }),
      boxes("mawja-about-points", [
        { icon: "shield", title: bi("One year warranty", "ضمان سنة"), desc: bi("On every device", "على كل جهاز") },
        { icon: "clock", title: bi("Tried for a week", "تجربة أسبوع"), desc: bi("Before we sell it", "قبل أن نبيعه") },
        { icon: "chat", title: bi("Real answers", "إجابات واضحة"), desc: bi("From people who used it", "ممّن استخدموا الجهاز") },
      ]),
    ]),
    page("contact", bi("Contact us", "تواصل معنا"), bi("Ask about a device, an order or a repair. We answer every day except Friday.", "اسأل عن جهاز أو طلب أو إصلاح. نرد كل يوم ما عدا الجمعة."), [
      { id: "mawja-contact-form", type: "contact", visible: true, settings: { title: bi("Send us a message", "أرسل لنا رسالة"), text: NONE, button: bi("Send", "إرسال"), thanks: bi("Thank you. We will write back soon.", "شكرًا لك. سنكتب إليك قريبًا."), phone: true } },
      boxes("mawja-contact-points", [
        { icon: "clock", title: bi("Hours", "أوقات الرد"), desc: bi("Saturday to Thursday, 10 to 7", "من السبت إلى الخميس، ١٠ إلى ٧") },
        { icon: "shield", title: bi("A device under warranty", "جهاز تحت الضمان"), desc: bi("Keep the invoice at hand", "جهّز الفاتورة") },
        { icon: "truck", title: bi("Your order", "طلبك"), desc: bi("Write the order number", "اكتب رقم الطلب") },
      ]),
    ]),
    page("faq", bi("Questions", "الأسئلة الشائعة"), bi("Short answers to what we are asked most.", "إجابات قصيرة لأكثر ما نُسأل عنه."), [
      {
        id: "mawja-faq-rows",
        type: "faq",
        visible: true,
        settings: {
          title: NONE,
          firstOpen: true,
          items: [
            { q: bi("Is there a warranty?", "هل يوجد ضمان؟"), a: bi("Yes, one year on every device from the day you receive it.", "نعم، سنة على كل جهاز من يوم استلامه.") },
            { q: bi("How long does delivery take?", "كم يستغرق التوصيل؟"), a: bi("1 to 2 working days in Amman, 2 to 4 in the other cities.", "من يوم إلى يومي عمل في عمّان، ومن يومين إلى أربعة في باقي المدن.") },
            { q: bi("Do the plugs fit our sockets?", "هل القوابس تناسب مقابسنا؟"), a: bi("Yes. Each device comes ready for local sockets and 220 to 240 volts.", "نعم. كل جهاز جاهز للمقابس المحلية وجهد ٢٢٠ إلى ٢٤٠ فولت.") },
            { q: bi("Can I return a device I opened?", "هل يمكنني إرجاع جهاز فتحته؟"), a: bi("Within 14 days, with its box and parts. Earbuds only if the seal is closed.", "خلال ١٤ يومًا مع علبته وقطعه. السماعات الصغيرة فقط إن بقي الختم مغلقًا.") },
            { q: bi("Can I pay in cash?", "هل يمكنني الدفع نقدًا؟"), a: bi("Yes, when the order reaches you.", "نعم، عند استلام الطلب.") },
          ],
        },
      },
    ]),
    page("delivery", bi("Delivery", "التوصيل"), bi("We prepare your order within one working day. It reaches Amman in 1 to 2 working days, and the other cities in 2 to 4.", "نجهّز طلبك خلال يوم عمل واحد. يصل إلى عمّان خلال يوم إلى يومي عمل، وإلى باقي المدن خلال يومين إلى أربعة."), [
      beside("mawja-delivery-photo", "side-1", "start", bi("Packed for the road", "مغلّف للطريق"), bi("Large screens travel upright with two people. Check the box with the driver before you sign.", "تُنقل الشاشات الكبيرة واقفة مع شخصين. افحص العلبة مع السائق قبل التوقيع.")),
    ]),
    page("warranty", bi("Warranty", "الضمان"), bi("Every device has a one year warranty from the day you receive it.\nIt covers faults in the parts and in the making.\nIt does not cover drops, water or a different voltage.\nBring the device with its invoice, or ask us to collect it.", "لكل جهاز ضمان سنة من يوم استلامه.\nيشمل عيوب القطع والتصنيع.\nلا يشمل السقوط أو الماء أو اختلاف الجهد.\nأحضر الجهاز مع فاتورته، أو اطلب منا استلامه."), [
      beside("mawja-warranty-photo", "side-3", "end", bi("Something not working?", "هناك ما لا يعمل؟"), bi("Write what happens and when. Often it is a setting we can solve in a message.", "اكتب لنا ما يحدث ومتى. كثيرًا ما يكون إعدادًا نحله برسالة."), { button: bi("Contact us", "تواصل معنا"), link: mawjaLink("contact") }),
    ]),
    page("returns", bi("Returns", "الإرجاع والاستبدال"), bi("Return a device within 14 days with its box, parts and invoice. We check it and refund you the way you paid.", "أرجع الجهاز خلال ١٤ يومًا مع علبته وقطعه وفاتورته. نفحصه ونعيد المبلغ بالطريقة التي دفعت بها."), [
      beside("mawja-returns-photo", "photo-room", "start", bi("Try it at home", "جرّبه في بيتك"), bi("A speaker sounds different in every room. Keep the box until you are sure.", "يختلف صوت المكبر من غرفة إلى أخرى. احتفظ بالعلبة حتى تتأكد."), { button: bi("Ask for a return", "اطلب إرجاعًا"), link: mawjaLink("contact") }),
    ]),
    page("articles", bi("Articles", "المقالات"), bi("Short notes on choosing a device and looking after it.", "ملاحظات قصيرة عن اختيار الجهاز والعناية به."), [
      {
        id: "mawja-articles-list",
        type: "tiles",
        visible: true,
        settings: { title: NONE, columns: 3, style: "classic", nameLook: "under", items: mawjaArticles.map((a) => ({ image: photo(a.image), label: a.title, text: a.text, button: read, link: mawjaLink(a.page) })) },
      },
    ]),
    page(
      "headphones",
      bi("Which headphones suit you?", "أي سماعة رأس تناسبك؟"),
      bi("Over the ear: fuller sound and less noise from outside, but warmer in summer.\nIn the ear: light, small and good for walking. Choose the tip that seals without pressing.\nIf you wear glasses, look for soft wide cushions.", "فوق الأذن: صوت أغنى وضجيج أقل من الخارج، لكنها أدفأ في الصيف.\nداخل الأذن: خفيفة وصغيرة وتناسب المشي. اختر الرأس الذي يثبت من دون ضغط.\nإن كنت تلبس نظارة فابحث عن وسائد عريضة ناعمة."),
      [beside("mawja-headphones-photo", "photo-headphones", "start", bi("Listen to a song you know", "استمع إلى أغنية تعرفها"), bi("You will notice what is missing far sooner than with a new one.", "ستلاحظ ما ينقصها أسرع بكثير من أغنية جديدة."), { button: bi("Shop now", "تسوّق الآن"), link: "products" })],
    ),
    page(
      "kettle",
      bi("A narrow spout, a better cup", "فوهة ضيقة وقهوة أفضل"),
      bi("Pour in slow circles and let the coffee rise before you go on.\nBoil only the water you need: it is faster and uses less power.\nOnce a month, boil water with a little vinegar, then rinse twice.", "اسكب الماء بدوائر بطيئة واترك القهوة تنتفخ قبل أن تكمل.\nاغلِ ما تحتاجه من الماء فقط: أسرع وأقل استهلاكًا للكهرباء.\nمرة في الشهر، اغلِ ماءً مع قليل من الخل ثم اشطف مرتين."),
      [beside("mawja-kettle-photo", "photo-kettle", "end", bi("Leave the lid open to dry", "اترك الغطاء مفتوحًا ليجف"), bi("A dry kettle stays free of marks for longer.", "الغلاية الجافة تبقى بلا بقع مدة أطول."), { button: bi("Shop now", "تسوّق الآن"), link: "products" })],
    ),
    page(
      "lamp",
      bi("Where to put a reading lamp", "أين تضع مصباح القراءة؟"),
      bi("Place it on the side of the hand you do not write with.\nKeep the bulb below your eyes and above the page.\nLeave another light on in the room, so your eyes do not work between bright and dark.", "ضعه في جهة اليد التي لا تكتب بها.\nاجعل المصباح تحت مستوى عينيك وفوق الصفحة.\nاترك ضوءًا آخر في الغرفة كي لا تتعب عيناك بين المضيء والمعتم."),
      [beside("mawja-lamp-photo", "photo-lamp", "start", bi("Warm in the evening", "ضوء دافئ في المساء"), bi("Choose a warm bulb for the bedroom and a neutral one for the desk.", "اختر لمبة دافئة لغرفة النوم ومحايدة للمكتب."), { button: bi("Shop now", "تسوّق الآن"), link: "products" })],
    ),
  ];
}
