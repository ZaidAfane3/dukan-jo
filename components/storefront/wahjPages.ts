import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The sub pages of "Wahj", each at its own hour of the day like the home page (see wahjTheme.ts): about, contact, the journal and its two articles, questions, sizes, delivery and exchanges. Each is
   built with the store designer's own elements. They belong to the theme's sample store: on a merchant's store a link to one
   goes to his own page of the same kind, or is left out (see mergeFooter and relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/wahj/${f}.jpg`;
const NONE = bi("", "");

/** The id of each page (9240 to 9249 belong to Wahj). They are fixed, so the links of the theme can point at them. */
export const wahjPageId = { about: 9240, contact: 9241, journal: 9242, layers: 9243, care: 9244, faq: 9245, sizes: 9246, delivery: 9247, returns: 9248 } as const;
export type WahjPage = keyof typeof wahjPageId;
export const wahjLink = (k: WahjPage) => `page:${wahjPageId[k]}`;

const DARK = "#2b3128";
/* the theme's morning and golden hour */
const MORNING = "#efe5cb";
const GOLDEN = "#dccb9f";

/** A wide picture at the top of a page, with words in its middle */
const band = (id: string, image: string, title: Bi, text: Bi): SectionConfig => ({
  id,
  type: "banners",
  visible: true,
  settings: { height: "normal", items: [{ image: photo(image), title, text, button: NONE, link: "", variant: "photo", panel: "none", position: "center", titleColor: "#ffffff", textColor: "#ffffff", titleSize: 48 }] },
});
/** Words beside a picture */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, more?: { button: Bi; link: string }): SectionConfig => ({
  id,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, ...more },
});

export function wahjPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: WahjPage, title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: wahjPageId[k], type: k === "returns" ? 1 : 0, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", bi("About us", "من نحن"), bi("We make clothes for the whole day: put on at first light, still right at midnight.", "نصنع ملابس لليوم كله: تلبسها مع أول ضوء، وتبقى مناسبة عند منتصف الليل."), [
      band("wahj-about-band", "band", bi("ONE SHIRT, FOUR LIGHTS", "قميص واحد، أربعة أضواء"), bi("Sunrise, noon, golden hour, night.", "شروق، ظهيرة، غروب، ليل.")),
      beside("wahj-about-start", "rail", "start", bi("06:00, THE FIRST SHIRT", "٠٦:٠٠، القميص الأول"), bi("We left home at sunrise and came back at night, and nothing we owned suited both. So we had one shirt sewn that did.", "كنا نخرج مع الشروق ونعود ليلًا، ولا شيء في خزانتنا يناسب الوقتين. فخطنا قميصًا يناسبهما.")),
      {
        id: "wahj-about-points",
        type: "perks",
        visible: true,
        bg: GOLDEN,
        settings: {
          align: "center",
          items: [
            { icon: "clock", title: bi("Natural fabrics", "أقمشة طبيعية"), desc: bi("Cotton, linen and wool first", "القطن والكتان والصوف أولًا") },
            { icon: "gift", title: bi("Small batches", "كميات صغيرة"), desc: bi("So nothing is left over", "حتى لا يبقى فائض") },
            { icon: "chat", title: bi("Real answers", "ردود حقيقية"), desc: bi("Ask us about any size", "اسألنا عن أي مقاس") },
          ],
        },
      },
      beside("wahj-about-now", "shirt", "end", bi("TODAY, UNTIL LATE", "اليوم، وحتى وقت متأخر"), bi("We look at every fabric in the morning, at noon and under a street lamp. If the color fails one of them, we do not make it.", "ننظر إلى كل قماش صباحًا وظهرًا وتحت ضوء الشارع. إن خذلنا اللون في أحدها، لا نصنعه."), { button: bi("SEE THE PIECES", "شاهد القطع"), link: "products" }),
    ]),
    page("contact", bi("Contact us", "تواصل معنا"), bi("Write at any hour. We answer from the first coffee until 9 pm.", "اكتب لنا في أي ساعة. نرد من أول فنجان قهوة حتى ٩ مساءً."), [
      { id: "wahj-contact-form", type: "contact", visible: true, settings: { title: bi("LEAVE A NOTE", "اترك لنا رسالة"), text: NONE, button: bi("SEND", "إرسال"), thanks: bi("Thank you. We will write back soon.", "شكرًا لك. سنكتب إليك قريبًا."), phone: true } },
      {
        id: "wahj-contact-points",
        type: "perks",
        visible: true,
        bg: MORNING,
        settings: {
          align: "center",
          items: [
            { icon: "clock", title: bi("Morning", "صباحًا"), desc: bi("The quickest time to reach us", "أسرع وقت للرد عليك") },
            { icon: "gift", title: bi("Afternoon", "بعد الظهر"), desc: bi("We pack orders and gifts", "نجهّز الطلبات والهدايا") },
            { icon: "chat", title: bi("Evening", "مساءً"), desc: bi("Size questions, until 9 pm", "أسئلة المقاسات حتى ٩ مساءً") },
          ],
        },
      },
    ]),
    page("journal", bi("Journal", "المدونة"), bi("Notes written at different hours: how to dress for the light, and how to keep what you wear.", "ملاحظات كُتبت في ساعات مختلفة: كيف تلبس للضوء، وكيف تحافظ على ما تلبس."), [
      {
        id: "wahj-journal-list",
        type: "banners",
        visible: true,
        settings: {
          height: "normal",
          items: [
            { image: photo("rail"), eyebrow: bi("07:10", "٠٧:١٠"), title: bi("DRESS FOR SUNRISE, STAY FOR DINNER", "البس للشروق وابقَ للعشاء"), text: NONE, button: bi("READ", "اقرأ"), link: wahjLink("layers"), variant: "photo", panel: "none", position: "bottom-start", buttonStyle: "filled", accent: DARK, titleColor: "#ffffff", titleSize: 32 },
            { image: photo("denim"), eyebrow: bi("18:40", "١٨:٤٠"), title: bi("WASH LESS, KEEP LONGER", "اغسل أقل، تدوم أكثر"), text: NONE, button: bi("READ", "اقرأ"), link: wahjLink("care"), variant: "photo", panel: "none", position: "bottom-start", buttonStyle: "filled", accent: DARK, titleColor: "#ffffff", titleSize: 32 },
          ],
        },
      },
    ]),
    page(
      "layers",
      bi("Dress for sunrise, stay for dinner", "البس للشروق وابقَ للعشاء"),
      bi(
        "At sunrise you need all three layers: a light shirt, a knit close to it in color, and a loose overshirt.\nAt noon the knit goes in your bag. At golden hour the overshirt opens. After dark, everything goes back on.",
        "مع الشروق تحتاج الطبقات الثلاث: قميصًا خفيفًا، وكنزة قريبة من لونه، وقميصًا خارجيًا واسعًا.\nعند الظهيرة تدخل الكنزة الحقيبة. ومع الغروب تفتح القميص الخارجي. وبعد المغيب يعود كل شيء.",
      ),
      [beside("wahj-layers-photo", "overshirt", "start", bi("THE LAYER THAT STAYS", "الطبقة التي تبقى"), bi("Pick it one size up so the knit fits under it.", "اخترها أكبر بمقاس حتى تتسع الكنزة تحتها."), { button: bi("SHOP THE LAYERS", "تسوّق الطبقات"), link: "products" })],
    ),
    page(
      "care",
      bi("Wash less, keep longer", "اغسل أقل، تدوم أكثر"),
      bi(
        "Air denim between wears and wash it cold, inside out, once a month.\nDry knits flat so they keep their shape.\nIron linen while it is still a little damp.",
        "هوِّ الجينز بين مرات اللبس، واغسله مقلوبًا بماء بارد مرة في الشهر.\nجفّف الكنزات مفرودة لتحافظ على شكلها.\nاكوِ الكتان وهو رطب قليلًا.",
      ),
      [beside("wahj-care-photo", "knit", "end", bi("KNITS NEED A DRAWER", "الكنزات مكانها الدُّرج"), bi("Fold them. A hanger pulls the shoulders out.", "اطوها، فالعلّاقة تشد الأكتاف."))],
    ),
    page("faq", bi("Questions", "الأسئلة الشائعة"), bi("The answers people ask us for most.", "إجابات أكثر ما نُسأل عنه."), [
      {
        id: "wahj-faq-rows",
        type: "faq",
        visible: true,
        settings: {
          title: NONE,
          firstOpen: true,
          items: [
            { q: bi("Which size should I take?", "أي مقاس أختار؟"), a: bi("Your usual one. The cut is already relaxed.", "مقاسك المعتاد، فالقصّة واسعة أصلًا.") },
            { q: bi("When does my order arrive?", "متى يصل طلبي؟"), a: bi("1 to 2 working days in Amman, 2 to 4 in the other cities.", "من يوم إلى يومي عمل في عمّان، ومن يومين إلى أربعة في باقي المدن.") },
            { q: bi("Can I pay in cash?", "هل يمكنني الدفع نقدًا؟"), a: bi("Yes, when the order reaches you.", "نعم، عند وصول الطلب إليك.") },
            { q: bi("Will a sold out piece come back?", "هل تعود القطعة التي نفدت؟"), a: bi("Often. Write to us and we tell you when.", "غالبًا. اكتب لنا ونخبرك متى.") },
          ],
        },
      },
    ]),
    page(
      "sizes",
      bi("Size guide", "دليل المقاسات"),
      bi(
        "S: chest 92–96 cm · waist 74–78 cm\nM: chest 98–102 cm · waist 80–84 cm\nL: chest 104–110 cm · waist 86–92 cm\nXL: chest 112–118 cm · waist 94–100 cm\nMeasure a shirt you like, laid flat, and compare.",
        "S: الصدر ٩٢–٩٦ سم · الخصر ٧٤–٧٨ سم\nM: الصدر ٩٨–١٠٢ سم · الخصر ٨٠–٨٤ سم\nL: الصدر ١٠٤–١١٠ سم · الخصر ٨٦–٩٢ سم\nXL: الصدر ١١٢–١١٨ سم · الخصر ٩٤–١٠٠ سم\nقِس قميصًا يعجبك وهو مفرود، وقارن.",
      ),
      [beside("wahj-sizes-photo", "shirt", "end", bi("BETWEEN TWO SIZES?", "بين مقاسين؟"), bi("Take the smaller for noon and the larger if a knit goes under it at night.", "خذ الأصغر للظهيرة، والأكبر إن كنت ستلبس كنزة تحته ليلًا."), { button: bi("ASK US", "اسألنا"), link: wahjLink("contact") })],
    ),
    page("delivery", bi("Delivery", "التوصيل"), bi("We pack your order within one working day. It reaches Amman in 1 to 2 working days, and the other cities in 2 to 4.", "نجهّز طلبك خلال يوم عمل واحد. يصل إلى عمّان خلال يوم إلى يومي عمل، وإلى باقي المدن خلال يومين إلى أربعة."), [
      beside("wahj-delivery-photo", "chinos", "start", bi("PACKED BY AFTERNOON", "جاهز بعد الظهر"), bi("Order in the morning and we fold and wrap it the same afternoon. After dark, it waits for the next sunrise.", "اطلب صباحًا فنطويه ونغلّفه بعد ظهر اليوم نفسه. وبعد المغيب ينتظر الشروق التالي.")),
    ]),
    page("returns", bi("Exchanges", "الاستبدال"), bi("Exchange an unworn piece with its tags within 14 days of receiving it. Send us your order number and the size you want.", "استبدل القطعة غير الملبوسة مع بطاقاتها خلال ١٤ يومًا من استلامها. أرسل لنا رقم طلبك والمقاس الذي تريده."), [
      beside("wahj-returns-photo", "denim", "end", bi("TRY IT IN DAYLIGHT", "جرّبه في ضوء النهار"), bi("Put it on near a window before you take the tags off. Colors tell the truth there.", "البسه قرب النافذة قبل نزع البطاقات، فهناك يظهر اللون على حقيقته."), { button: bi("ASK FOR AN EXCHANGE", "اطلب استبدالًا"), link: wahjLink("contact") }),
    ]),
  ];
}
