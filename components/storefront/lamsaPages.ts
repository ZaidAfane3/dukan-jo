import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The sub pages of "Lamsa" (see lamsaTheme.ts): about, contact, questions, sizes, delivery, returns, care, terms, and the
   journal with its article. Each is built with the store designer's own elements. They belong to the theme's sample store: on
   a merchant's store a link to one goes to his own page of the same kind, or is left out (see mergeFooter and relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/lamsa/${f}.jpg`;
const NONE = bi("", "");

/** The id of each page (9420 to 9429 belong to Lamsa). They are fixed, so the links of the theme can point at them. */
export const lamsaPageId = { about: 9420, contact: 9421, faq: 9422, sizes: 9423, delivery: 9424, returns: 9425, care: 9426, terms: 9427, journal: 9428, layers: 9429 } as const;
export type LamsaPage = keyof typeof lamsaPageId;
export const lamsaLink = (k: LamsaPage) => `page:${lamsaPageId[k]}`;

/** Words beside a picture */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, more?: { button: Bi; link: string }): SectionConfig => ({
  id,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, sizes: { title: 24, body: 16 }, ...more },
});

export function lamsaPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: LamsaPage, title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: lamsaPageId[k], type: k === "returns" ? 1 : 0, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page(
      "about",
      bi("About us", "من نحن"),
      bi(
        "A small accessories store: earrings, necklaces and bracelets, with a few watches and sunglasses. We choose things that are light, simple and easy to wear every day.",
        "متجر صغير للإكسسوارات: أقراط وسلاسل وأساور، ومعها ساعات ونظارات شمسية قليلة. نختار القطع الخفيفة والبسيطة التي تُلبس كل يوم.",
      ),
      [
        beside("lamsa-about-choose", "bracelet-stack", "start", bi("How we choose", "كيف نختار"), bi("We wear each piece for a week before we order it. We check the clasp, the weight, and whether the color stays after washing hands.", "نلبس كل قطعة أسبوعًا قبل أن نطلبها. نتفحص القفل والوزن وثبات اللون بعد غسل اليدين."), { button: bi("See the pieces", "شاهد القطع"), link: "products" }),
        beside("lamsa-about-wrap", "crane-necklace-near", "end", bi("How it reaches you", "كيف تصلك"), bi("Each piece comes in its own small box, with a card on how to look after it.", "تصل كل قطعة في علبتها الصغيرة، ومعها بطاقة عن طريقة العناية بها.")),
      ],
    ),
    page("contact", bi("Contact us", "تواصل معنا"), bi("Ask about a size, a piece or an order. We answer every day except Friday, from 10 to 7.", "اسأل عن مقاس أو قطعة أو طلب. نرد كل يوم ما عدا الجمعة، من ١٠ إلى ٧."), [
      { id: "lamsa-contact-form", type: "contact", visible: true, settings: { title: bi("Write to us", "اكتب لنا"), text: NONE, button: bi("Send", "إرسال"), thanks: bi("Thank you. We will write back soon.", "شكرًا لك. سنكتب إليك قريبًا."), phone: true } },
    ]),
    page("faq", bi("Questions", "الأسئلة الشائعة"), bi("Short answers to what we are asked most.", "إجابات قصيرة لأكثر ما نُسأل عنه."), [
      {
        id: "lamsa-faq-rows",
        type: "faq",
        visible: true,
        settings: {
          title: NONE,
          firstOpen: true,
          items: [
            { q: bi("How do I know my bangle size?", "كيف أعرف مقاس سواري؟"), a: bi("Measure the inside of a bangle you already wear and compare it with the size guide.", "قِس القطر الداخلي لسوار تلبسه الآن وقارنه بدليل المقاسات.") },
            { q: bi("Does the color fade?", "هل يتغير اللون؟"), a: bi("Metal pieces keep their color longer away from perfume, chlorine and sea water. The care guide explains how.", "تحافظ القطع المعدنية على لونها مدة أطول بعيدًا عن العطر والكلور وماء البحر. التفاصيل في دليل العناية.") },
            { q: bi("When does my order arrive?", "متى يصل طلبي؟"), a: bi("1 to 2 working days in Amman, 2 to 4 in the other cities.", "من يوم إلى يومي عمل في عمّان، ومن يومين إلى أربعة في باقي المدن.") },
            { q: bi("Can I return a piece?", "هل يمكنني إرجاع قطعة؟"), a: bi("Yes, within 14 days, unworn and in its box.", "نعم، خلال ١٤ يومًا، غير ملبوسة وفي علبتها.") },
            { q: bi("Can I pay in cash?", "هل يمكنني الدفع نقدًا؟"), a: bi("Yes, when the order reaches you.", "نعم، عند استلام الطلب.") },
          ],
        },
      },
    ]),
    page(
      "sizes",
      bi("Size guide", "دليل المقاسات"),
      bi(
        "Bangles, by the inside width, edge to edge:\nS: 60 mm\nM: 64 mm\nL: 68 mm\nThe leather bracelet wraps around the wrist and suits most sizes.\nNecklaces, by length: 42 cm sits at the base of the neck, 45 cm just under it, and 50 cm on the chest.",
        "الأساور الصلبة، حسب القطر الداخلي من الحافة إلى الحافة:\nS: ٦٠ ملم\nM: ٦٤ ملم\nL: ٦٨ ملم\nسوار الجلد يلتف حول المعصم ويناسب معظم المقاسات.\nالسلاسل، حسب الطول: ٤٢ سم عند أسفل الرقبة، و٤٥ سم تحتها بقليل، و٥٠ سم على الصدر.",
      ),
      [beside("lamsa-sizes-photo", "gold-bangle", "end", bi("How to measure a bangle", "كيف تقيس السوار"), bi("Put a bangle that fits you on a ruler and read the widest inside distance, edge to edge. Between two sizes, take the larger one.", "ضع سوارًا يناسبك على مسطرة واقرأ أوسع مسافة من الداخل، من الحافة إلى الحافة. وإن كنت بين مقاسين فاختر الأكبر."), { button: bi("Ask us", "اسألنا"), link: lamsaLink("contact") })],
    ),
    page("delivery", bi("Delivery", "التوصيل"), bi("We prepare your order within one working day. It reaches Amman in 1 to 2 working days, and the other cities in 2 to 4.\nWe call before we arrive.", "نجهّز طلبك خلال يوم عمل واحد. يصل إلى عمّان خلال يوم إلى يومي عمل، وإلى باقي المدن خلال يومين إلى أربعة.\nنتصل بك قبل الوصول.")),
    page("returns", bi("Returns and exchanges", "الإرجاع والاستبدال"), bi("Send back an unworn piece in its box within 14 days of receiving it, or change it for another size.\nEarrings can be returned only if they were never worn.\nWrite to us with your order number and we arrange the rest.", "أعد القطعة غير الملبوسة في علبتها خلال ١٤ يومًا من استلامها، أو استبدلها بمقاس آخر.\nتُرجع الأقراط فقط إن لم تُلبس أبدًا.\nاكتب لنا رقم طلبك ونرتب الباقي.")),
    page("care", bi("Care guide", "العناية بالقطع"), bi("Put your pieces on last, after perfume and cream.\nTake it off before washing, swimming and sleeping.\nWipe it with a soft dry cloth after you wear it.\nKeep each piece in its own bag so chains do not tangle.", "البس الإكسسوار في الآخر، بعد العطر والكريم.\nاخلعه قبل الغسل والسباحة والنوم.\nامسحه بقطعة قماش ناعمة وجافة بعد لبسه.\nاحفظ كل قطعة في كيسها حتى لا تتشابك السلاسل."), [
      beside("lamsa-care-photo", "anchor-bracelet-near", "start", bi("Leather and tassels", "الجلد والشراشيب"), bi("Keep both dry. If they get wet, leave them to dry in the air, away from the sun. Comb a tassel straight with your fingers.", "أبقهما جافين. وإن ابتلّا فاتركهما يجفّان في الهواء بعيدًا عن الشمس. ورتّب خيوط الشراشيب بأصابعك.")),
    ]),
    page("terms", bi("Terms and privacy", "الشروط والخصوصية"), bi("The price you see at checkout is the price you pay.\nWe use your name, phone and address to deliver your order, and we do not sell them to anyone.\nIf a piece runs out after you order it, we call you and refund it or offer another.", "السعر الظاهر عند إتمام الطلب هو ما تدفعه.\nنستخدم اسمك وهاتفك وعنوانك لتوصيل طلبك، ولا نبيعها لأحد.\nإن نفدت قطعة بعد طلبها نتصل بك ونعيد ثمنها أو نقترح بديلًا.")),
    page("journal", bi("Journal", "المدونة"), bi("Short notes on wearing and keeping your pieces.", "ملاحظات قصيرة عن لبس القطع وحفظها."), [
      {
        id: "lamsa-journal-list",
        type: "tiles",
        visible: true,
        settings: {
          title: NONE,
          columns: 3,
          style: "classic",
          nameLook: "under",
          items: [
            { image: photo("layered-necklace-near"), label: bi("Necklaces in layers", "سلاسل في طبقات"), text: bi("How to wear more than one without a tangle.", "كيف تلبس أكثر من سلسلة من دون تشابك."), button: bi("Read more", "اقرأ المزيد"), link: lamsaLink("layers") },
            { image: photo("turquoise-earrings-near"), label: bi("Keep the shine", "حافظ على اللمعان"), text: bi("Four small habits.", "أربع عادات صغيرة."), button: bi("Read more", "اقرأ المزيد"), link: lamsaLink("care") },
            { image: photo("jewel-bangle-near"), label: bi("Find your bangle size", "اعرف مقاس سوارك"), text: bi("All you need is a ruler.", "كل ما تحتاجه مسطرة."), button: bi("Read more", "اقرأ المزيد"), link: lamsaLink("sizes") },
          ],
        },
      },
    ]),
    page(
      "layers",
      bi("Necklaces in layers", "سلاسل في طبقات"),
      bi("Leave at least 5 cm between one length and the next.\nPut a thin chain beside a thicker one, so each can be seen.\nLet the longest one carry the biggest pendant.", "اترك ٥ سم على الأقل بين طول وآخر.\nضع سلسلة رفيعة بجانب أخرى أسمك منها لتظهر كل واحدة.\nواجعل أكبر تعليقة في السلسلة الأطول."),
      [beside("lamsa-layers-photo", "purple-pendant-near", "end", bi("Start with the long one", "ابدأ بالأطول"), bi("Close the longer chain first, then the shorter. Take them off the other way round.", "أغلق السلسلة الأطول أولًا ثم الأقصر، واخلعهما بالعكس."), { button: bi("Shop now", "تسوّق الآن"), link: "products" })],
    ),
  ];
}
