import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The sub pages of "Bareeq" (see bareeqTheme.ts): about, contact, questions, delivery, exchanges, the shade guide, and the
   journal with its three articles. Each is built with the store designer's own elements. They belong to the theme's sample
   store: on a merchant's store a link to one goes to his own page of the same kind, or is left out (see mergeFooter and
   relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/bareeq/${f}.jpg`;
const NONE = bi("", "");

/** The id of each page (9460 to 9469 belong to Bareeq). They are fixed, so the links of the theme can point at them. */
export const bareeqPageId = { about: 9460, contact: 9461, faq: 9462, delivery: 9463, returns: 9464, shades: 9465, journal: 9466, brushes: 9467, lips: 9468, nails: 9469 } as const;
export type BareeqPage = keyof typeof bareeqPageId;
export const bareeqLink = (k: BareeqPage) => `page:${bareeqPageId[k]}`;

/** Words beside a picture */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, more?: { button: Bi; link: string }): SectionConfig => ({ id, type: "text", visible: true, settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, sizes: { title: 30, body: 18 }, ...more } });
/** White boxes with an icon, a title and a line */
const boxes = (id: string, items: { icon: "truck" | "shield" | "returns" | "gift" | "clock" | "chat"; title: Bi; desc: Bi }[]): SectionConfig => ({ id, type: "perks", visible: true, settings: { align: "center", cardBg: "#ffffff", border: "none", items } });

export function bareeqPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: BareeqPage, title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: bareeqPageId[k], type: k === "returns" ? 1 : 0, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  const read = bi("Read more", "اقرئي المزيد");
  return [
    page("about", bi("About us", "من نحن"), bi("A small make-up shop with a short list. We buy little, try everything, and write down what we think.", "متجر مكياج صغير بقائمة قصيرة. نشتري القليل، ونجرّب كل شيء، ونكتب رأينا فيه."), [
      beside("bareeq-about-start", "real-set-brushes", "end", bi("How we choose", "كيف نختار"), bi("Each product stays on our table for two weeks before we order it. We wear it to work, in the heat and to a wedding, and keep only what we finish.", "يبقى كل منتج على طاولتنا أسبوعين قبل أن نطلبه. نضعه في العمل وفي الحر وفي عرس، ولا نُبقي إلا ما ننهيه."), { button: bi("See the brushes", "شاهدي الفرش"), link: "brushes" }),
      boxes("bareeq-about-points", [
        { icon: "shield", title: bi("Sealed and dated", "مغلقة ومؤرخة"), desc: bi("We check every box", "نتفحص كل علبة") },
        { icon: "gift", title: bi("Wrapped by hand", "تغليف يدوي"), desc: bi("With a card if you ask", "مع بطاقة إن طلبتِ") },
        { icon: "chat", title: bi("Honest answers", "إجابات صريحة"), desc: bi("Also when it does not suit you", "حتى حين لا يناسبك المنتج") },
      ]),
    ]),
    page("contact", bi("Contact us", "تواصلي معنا"), bi("Ask about a shade, a gift or an order. We answer every day except Friday.", "اسألي عن درجة أو هدية أو طلب. نرد كل يوم ما عدا الجمعة."), [
      { id: "bareeq-contact-form", type: "contact", visible: true, settings: { title: bi("Send us a message", "أرسلي لنا رسالة"), text: NONE, button: bi("Send", "إرسال"), thanks: bi("Thank you. We will write back soon.", "شكرًا لك. سنكتب إليك قريبًا."), phone: true } },
      boxes("bareeq-contact-points", [
        { icon: "clock", title: bi("Hours", "أوقات الرد"), desc: bi("Saturday to Thursday, 10 to 7", "من السبت إلى الخميس، ١٠ إلى ٧") },
        { icon: "chat", title: bi("Shade questions", "أسئلة الدرجات"), desc: bi("Send a photo in daylight", "أرسلي صورة في ضوء النهار") },
        { icon: "truck", title: bi("Your order", "طلبك"), desc: bi("Keep the order number at hand", "جهّزي رقم الطلب") },
      ]),
    ]),
    page("faq", bi("Questions", "الأسئلة الشائعة"), bi("Short answers to what we are asked most.", "إجابات قصيرة لأكثر ما نُسأل عنه."), [
      {
        id: "bareeq-faq-rows",
        type: "faq",
        visible: true,
        settings: {
          title: NONE,
          firstOpen: true,
          items: [
            { q: bi("How do I choose a lipstick shade?", "كيف أختار درجة أحمر الشفاه؟"), a: bi("Look at it in daylight, next to your own lip color. Our shade guide shows how.", "انظري إليها في ضوء النهار بجانب لون شفتيك. دليل الدرجات يشرح لك الطريقة.") },
            { q: bi("How long does an open product last?", "كم يبقى المنتج صالحًا بعد فتحه؟"), a: bi("Mascara 3 to 6 months, gloss about a year, eyeshadow about two years. The number in the open jar mark on the box tells you.", "الماسكارا من ٣ إلى ٦ أشهر، والملمّع سنة تقريبًا، وظلال العيون سنتان تقريبًا. الرقم داخل رسم العلبة المفتوحة على العبوة يخبرك.") },
            { q: bi("When does my order arrive?", "متى يصل طلبي؟"), a: bi("1 to 2 working days in Amman, 2 to 4 in the other cities.", "من يوم إلى يومي عمل في عمّان، ومن يومين إلى أربعة في باقي المدن.") },
            { q: bi("Can I exchange a shade?", "هل يمكنني استبدال الدرجة؟"), a: bi("Yes, within 7 days, as long as the product is still sealed.", "نعم، خلال ٧ أيام، ما دام المنتج مغلقًا.") },
            { q: bi("Do you wrap gifts?", "هل تغلفون الهدايا؟"), a: bi("Yes. Write the card's words in the order note.", "نعم. اكتبي كلمات البطاقة في ملاحظة الطلب.") },
          ],
        },
      },
    ]),
    page("delivery", bi("Delivery", "التوصيل"), bi("We prepare your order within one working day. It reaches Amman in 1 to 2 working days, and the other cities in 2 to 4. You can pay when it arrives.", "نجهّز طلبك خلال يوم عمل واحد. يصل إلى عمّان خلال يوم إلى يومي عمل، وإلى باقي المدن خلال يومين إلى أربعة. ويمكنك الدفع عند الاستلام."), [
      beside("bareeq-delivery-photo", "real-set-nails", "start", bi("Packed so nothing breaks", "تغليف يحمي كل قطعة"), bi("Glass bottles are wrapped one by one, and palettes travel flat between two layers of paper.", "نلف العبوات الزجاجية واحدة واحدة، ونضع علب الظلال مستوية بين طبقتين من الورق.")),
    ]),
    page("returns", bi("Exchanges", "الاستبدال"), bi("Exchange a sealed product within 7 days of receiving it. For everyone's health we cannot take back a product that was opened, unless it reached you damaged.", "استبدلي المنتج المغلق خلال ٧ أيام من استلامه. وحرصًا على صحة الجميع لا نستعيد منتجًا مفتوحًا، إلا إذا وصلك تالفًا."), [
      beside("bareeq-returns-photo", "real-set-gloss", "end", bi("Something arrived broken?", "وصلتك قطعة مكسورة؟"), bi("Send us a photo and your order number on the same day, and we send another.", "أرسلي لنا صورة ورقم طلبك في اليوم نفسه، ونرسل لك بديلًا."), { button: bi("Contact us", "تواصلي معنا"), link: bareeqLink("contact") }),
    ]),
    page("shades", bi("Find your shade", "اختاري درجتك"), bi("Stand near a window, not under a lamp.\nLook at the veins on your wrist: greenish means warm, bluish means cool, and both means neutral.\nWarm skin suits coral, peach and orange. Cool skin suits burgundy, violet and deep red.\nBetween two shades, take the lighter one and add a second coat.", "قفي قرب نافذة لا تحت المصباح.\nانظري إلى عروق معصمك: المائلة إلى الأخضر تعني لونًا دافئًا، وإلى الأزرق تعني لونًا باردًا، والاثنان معًا يعنيان لونًا محايدًا.\nالبشرة الدافئة يناسبها المرجاني والخوخي والبرتقالي، والباردة يناسبها العنابي والبنفسجي والأحمر الداكن.\nوبين درجتين اختاري الأفتح وأضيفي طبقة ثانية."), [
      beside("bareeq-shades-photo", "real-set-lips", "end", bi("Still not sure?", "ما زلت محتارة؟"), bi("Tell us which lipstick you wear most and what you want to change. We answer with two shades to choose from.", "أخبرينا بأحمر الشفاه الذي تضعينه أكثر من غيره وبما تريدين تغييره، ونقترح عليك درجتين لتختاري بينهما."), { button: bi("Ask us", "اسألينا"), link: bareeqLink("contact") }),
    ]),
    page("journal", bi("Journal", "المدونة"), bi("Short notes on using what you already have.", "ملاحظات قصيرة عن استخدام ما لديك."), [
      {
        id: "bareeq-journal-list",
        type: "tiles",
        visible: true,
        settings: {
          title: NONE,
          columns: 3,
          style: "classic",
          nameLook: "under",
          items: [
            { image: photo("real-brush-wood"), label: bi("Wash your brushes in five minutes", "اغسلي فرشك في خمس دقائق"), text: bi("What to use, and how to dry them.", "ماذا تستخدمين وكيف تجففينها."), button: read, link: bareeqLink("brushes") },
            { image: photo("real-lip-burgundy"), label: bi("Make lipstick last through lunch", "أحمر شفاه يبقى بعد الغداء"), text: bi("Three thin steps instead of one thick.", "ثلاث خطوات خفيفة بدل طبقة سميكة."), button: read, link: bareeqLink("lips") },
            { image: photo("real-nail-red"), label: bi("Nail polish without streaks", "طلاء أظافر من دون خطوط"), text: bi("It is about the first coat.", "السر في الطبقة الأولى."), button: read, link: bareeqLink("nails") },
          ],
        },
      },
    ]),
    page("brushes", bi("Wash your brushes in five minutes", "اغسلي فرشك في خمس دقائق"), bi("Wet only the hair, with the brush pointing down.\nRub a drop of mild shampoo in your palm and turn the brush in it.\nRinse until the water runs clear, then press the hair in a towel.\nLay it flat on the edge of the table so air reaches it from all sides.", "بللي الشعر وحده والفرشاة متجهة إلى الأسفل.\nضعي قطرة شامبو لطيف في كفك ودوّري الفرشاة فيها.\nاشطفيها حتى يصفو الماء، ثم اضغطي الشعر بمنشفة.\nضعيها مستلقية على حافة الطاولة ليصلها الهواء من كل جانب."), [
      beside("bareeq-brushes-photo", "real-sponge", "start", bi("Sponges too", "والإسفنج أيضًا"), bi("Wash a sponge after each use, and replace it every three months.", "اغسلي الإسفنجة بعد كل استخدام، واستبدليها كل ثلاثة أشهر."), { button: bi("Shop now", "تسوّقي الآن"), link: "brushes" }),
    ]),
    page("lips", bi("Make lipstick last through lunch", "أحمر شفاه يبقى بعد الغداء"), bi("Put balm on first and wipe it off after ten minutes.\nAdd one thin coat, starting from the middle of the lip.\nPress on a tissue, then add another.", "ضعي البلسم أولًا وامسحيه بعد عشر دقائق.\nضعي طبقة خفيفة تبدأ من وسط الشفة.\nاضغطي على منديل، ثم ضعي طبقة ثانية."), [
      beside("bareeq-lips-photo", "real-lip-coral", "end", bi("Thin coats win", "الطبقة الخفيفة أفضل"), bi("The color that stays longest is the one closest to the skin.", "اللون الأقرب إلى الجلد هو الذي يبقى أطول."), { button: bi("Shop now", "تسوّقي الآن"), link: "lips" }),
    ]),
    page("nails", bi("Nail polish without streaks", "طلاء أظافر من دون خطوط"), bi("Roll the bottle between your palms instead of shaking it.\nMake the first coat so thin that the nail still shows.\nWait three minutes, then add the second in three strokes: middle, side, side.", "دوّري العبوة بين كفيك بدل رجّها.\nاجعلي الطبقة الأولى رقيقة حتى يظهر الظفر من تحتها.\nانتظري ثلاث دقائق، ثم ضعي الثانية بثلاث مسحات: الوسط ثم الجانبان."), [
      beside("bareeq-nails-photo", "real-nail-plum", "start", bi("Dark colors need a base", "الألوان الداكنة تحتاج إلى أساس"), bi("A clear coat under plum or red keeps your nails from staining.", "طبقة شفافة تحت البرقوقي أو الأحمر تحمي أظافرك من التصبغ."), { button: bi("Shop now", "تسوّقي الآن"), link: "nails" }),
    ]),
  ];
}
