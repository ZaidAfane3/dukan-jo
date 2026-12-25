import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The sub pages of "Riwaq": our story, questions, contact, care, exchanges, journal, wholesale and store hours. Each is built with the store designer's own
   elements. They belong to the theme's sample store: on a merchant's store a link to one goes to his own page of the same
   kind, or is left out (see mergeFooter and relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/riwaq/${f}.jpg`;

/** The id of each page (9200 to 9219 belong to Riwaq). They are fixed, so the links of the theme can point at them. */
export const riwaqPageId = { about: 9201, faq: 9202, contact: 9203, care: 9204, returns: 9205, journal: 9206, wholesale: 9207, hours: 9208 } as const;
export type RiwaqPage = keyof typeof riwaqPageId;
export const riwaqLink = (k: RiwaqPage) => `page:${riwaqPageId[k]}`;

const NONE = bi("", "");

export function riwaqPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: RiwaqPage, title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: riwaqPageId[k], type: k === "returns" ? 1 : 0, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page(
      "about",
      bi("Our story", "قصتنا"),
      bi(
        "We started with one shelf and a kiln. Today we work with small workshops to bring home pieces that are made slowly and used every day.",
        "بدأنا برفّ واحد وفرن فخار. واليوم نعمل مع ورش صغيرة لنقدّم قطعًا منزلية تُصنع على مهل وتُستعمل كل يوم.",
      ),
      [
        {
          id: "riwaq-about-hands",
          type: "text",
          visible: true,
          settings: {
            title: bi("Shaped by hand", "مشكّلة باليد"),
            body: bi("Every piece passes through one pair of hands from clay to glaze, so no two are exactly alike.", "كل قطعة تمر بين يدي صانع واحد من الطين حتى التزجيج، فلا تتطابق قطعتان تمامًا."),
            align: "start",
            tint: false,
            image: photo("story-new"),
            imageSide: "start",
          },
        },
        {
          id: "riwaq-about-shelf",
          type: "text",
          visible: true,
          settings: {
            title: bi("Chosen for daily use", "مختارة للاستعمال اليومي"),
            body: bi("We keep what we reach for ourselves: cups that sit well in the hand and bowls that stack.", "نختار ما نستعمله نحن: أكواب مريحة في اليد وأوعية تُرصّ فوق بعضها."),
            align: "start",
            tint: false,
            image: photo("shelf"),
            imageSide: "end",
            button: bi("See the pieces", "شاهد القطع"),
            link: "products",
          },
        },
      ],
    ),
    page("faq", bi("Questions", "الأسئلة الشائعة"), bi("Short answers to what we are asked most.", "إجابات قصيرة عن أكثر ما نُسأل عنه."), [
      {
        id: "riwaq-faq-rows",
        type: "faq",
        visible: true,
        settings: {
          title: NONE,
          firstOpen: true,
          items: [
            { q: bi("How long does delivery take?", "كم يستغرق التوصيل؟"), a: bi("1 to 2 working days in Amman, and 2 to 4 in the other cities.", "من يوم إلى يومي عمل في عمّان، ومن يومين إلى أربعة في باقي المدن.") },
            { q: bi("Can the pieces go in the dishwasher?", "هل يمكن وضع القطع في غسالة الصحون؟"), a: bi("Glazed pieces can. Wash wood and unglazed clay by hand.", "القطع المزجّجة نعم. أما الخشب والفخار غير المزجّج فيُغسل باليد.") },
            { q: bi("What if something arrives broken?", "ماذا لو وصلت قطعة مكسورة؟"), a: bi("Send us a photo within 2 days and we send you a new one.", "أرسل لنا صورة خلال يومين ونرسل لك قطعة جديدة.") },
            { q: bi("Do you wrap gifts?", "هل تغلّفون الهدايا؟"), a: bi("Yes. Write it in the order notes and add a few words for the card.", "نعم. اكتب ذلك في ملاحظات الطلب وأضف كلمات للبطاقة.") },
          ],
        },
      },
    ]),
    page("contact", bi("Contact us", "تواصل معنا"), bi("Ask about a piece, an order or a gift. We answer every day from 10 am to 8 pm.", "اسأل عن قطعة أو طلب أو هدية. نرد يوميًا من ١٠ صباحًا حتى ٨ مساءً."), [
      { id: "riwaq-contact-form", type: "contact", visible: true, settings: { title: NONE, text: NONE, button: bi("Send", "إرسال"), thanks: bi("Thank you. We will get back to you soon.", "شكرًا لك. سنرد عليك قريبًا."), phone: true } },
    ]),
    page(
      "care",
      bi("Care guide", "دليل العناية"),
      bi(
        "Ceramics: avoid sudden changes from very cold to very hot.\nWood: wash by hand, dry at once and oil it every few months.\nCandles: let the wax melt to the edge on the first burn, and never leave a flame alone.",
        "السيراميك: تجنّب الانتقال المفاجئ من البرودة الشديدة إلى الحرارة الشديدة.\nالخشب: اغسله باليد وجفّفه فورًا وادهنه بالزيت كل بضعة أشهر.\nالشموع: دع الشمع يذوب حتى الحافة في أول إشعال، ولا تترك اللهب وحده أبدًا.",
      ),
    ),
    page("journal", bi("Journal", "المدونة"), bi("Notes from the shelf: how things are made and how to live with them.", "ملاحظات من الرف: كيف تُصنع الأشياء وكيف نعيش معها."), [
      {
        id: "riwaq-journal-glaze",
        type: "text",
        visible: true,
        settings: { title: bi("Why no two glazes match", "لماذا لا تتشابه طبقتا تزجيج"), body: bi("Heat moves through a kiln unevenly, and the color follows it. A piece from the top shelf comes out lighter than its twin below.", "تتوزّع الحرارة في الفرن بشكل غير متساوٍ ويتبعها اللون، فتخرج قطعة الرف العلوي أفتح من توأمها في الأسفل."), align: "start", tint: false, image: photo("cat-vases"), imageSide: "start" },
      },
      {
        id: "riwaq-journal-table",
        type: "text",
        visible: true,
        settings: { title: bi("A table that does not match", "مائدة لا تتطابق قطعها"), body: bi("Pick one color to repeat and let the shapes differ. Three kinds of bowls look planned when they share a blue.", "اختر لونًا واحدًا يتكرر ودع الأشكال تختلف. ثلاثة أنواع من الأوعية تبدو مقصودة حين يجمعها الأزرق."), align: "start", tint: false, image: photo("bowls-blue"), imageSide: "end" },
      },
    ]),
    page("wholesale", bi("Wholesale", "البيع بالجملة"), bi("Do you run a café, a hotel or a gift store? We make sets in larger numbers, with your mark under the glaze if you like. Tell us what you need.", "هل تدير مقهى أو فندقًا أو متجر هدايا؟ نصنع أطقمًا بكميات أكبر، مع علامتك تحت التزجيج إن أحببت. أخبرنا بما تحتاجه."), [
      { id: "riwaq-wholesale-form", type: "contact", visible: true, settings: { title: NONE, text: NONE, button: bi("Ask for prices", "اطلب الأسعار"), thanks: bi("Thank you. We will send you our prices soon.", "شكرًا لك. سنرسل لك أسعارنا قريبًا."), phone: true } },
    ]),
    page("hours", bi("Store hours", "ساعات العمل"), bi("Saturday to Thursday: 10 am to 8 pm\nFriday: 3 pm to 8 pm\nYou can also pick up your order from the store.", "السبت إلى الخميس: ١٠ صباحًا حتى ٨ مساءً\nالجمعة: ٣ مساءً حتى ٨ مساءً\nيمكنك أيضًا استلام طلبك من المتجر.")),
    page(
      "returns",
      bi("Exchanges", "الاستبدال"),
      bi(
        "You can exchange an unused piece within 14 days of receiving it, in its own packaging. Contact us with your order number and we arrange the pick-up.",
        "يمكنك استبدال القطعة غير المستعملة خلال ١٤ يومًا من استلامها وفي تغليفها الأصلي. تواصل معنا برقم الطلب ونرتّب الاستلام.",
      ),
    ),
  ];
}
