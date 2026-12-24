import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The sub pages of "Haqiba" (see haqibaTheme.ts): about, contact, questions, delivery, returns, bag care, sizes and the
   details up close. Each is built with the store designer's own elements. They belong to the theme's sample store: on a merchant's
   store a link to one goes to his own page of the same kind, or is left out (see mergeFooter and relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/haqiba/${f}.jpg`;
const NONE = bi("", "");

/** The id of each page (9390 to 9399 belong to Haqiba). They are fixed, so the links of the theme can point at them. */
export const haqibaPageId = { about: 9390, contact: 9391, faq: 9392, delivery: 9393, returns: 9394, care: 9395, sizes: 9396, details: 9397 } as const;
export type HaqibaPage = keyof typeof haqibaPageId;
export const haqibaLink = (k: HaqibaPage) => `page:${haqibaPageId[k]}`;

/** Words beside a picture */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, more?: { button: Bi; link: string }): SectionConfig => ({
  id,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, sizes: { title: 28, body: 15 }, ...more },
});
/** A thin icon, a title and a line, straight on the page */
const points = (id: string, items: { icon: "truck" | "shield" | "returns" | "gift" | "clock" | "chat"; title: Bi; desc: Bi }[]): SectionConfig => ({
  id,
  type: "perks",
  visible: true,
  settings: { align: "center", cardBg: "#efefef", border: "none", items },
});

/** The sample store's questions: its page shows all of them, the home page the first four */
export const haqibaQuestions: { q: Bi; a: Bi }[] = [
  { q: bi("What is the bag made of?", "ممّ صُنعت الحقيبة؟"), a: bi("Ask us before you order and we will tell you, inside and out.", "اسألنا قبل أن تطلب ونخبرك بمادتها من الخارج ومن الداخل.") },
  { q: bi("Which size suits me?", "أي مقاس يناسبني؟"), a: bi("Compare it with a bag you already have. Our size guide lists each kind.", "قارنها بحقيبة لديك. دليل المقاسات يذكر كل نوع.") },
  { q: bi("When does my order arrive?", "متى يصل طلبي؟"), a: bi("1 to 2 working days in Amman, 2 to 4 in the other cities.", "من يوم إلى يومي عمل في عمّان، ومن يومين إلى أربعة في باقي المدن.") },
  { q: bi("Can I return a bag?", "هل يمكنني إرجاع حقيبة؟"), a: bi("Yes, within 14 days, unused and in its cloth bag.", "نعم، خلال ١٤ يومًا، غير مستعملة وفي كيسها القماشي.") },
  { q: bi("How do I look after my bag?", "كيف أعتني بحقيبتي؟"), a: bi("Wipe it with a dry cloth and keep it out of the sun. Our care page explains more.", "امسحه بقطعة قماش جافة وأبعده عن الشمس. وتجد المزيد في صفحة العناية.") },
];

export function haqibaPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: HaqibaPage, title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: haqibaPageId[k], type: k === "returns" ? 1 : 0, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", bi("About us", "من نحن"), bi("A small bag store: backpacks, handbags, shoulder bags and clutches.", "متجر حقائب صغير: حقائب ظهر ويد وكتف وكلتش."), [
      beside("haqiba-about-start", "story-look", "start", bi("Few bags, chosen with care", "حقائب قليلة مختارة بعناية"), bi("We look at the stitching, the zips and the handles before anything else. A bag is carried every day, so those are the parts that matter.", "ننظر إلى الخياطة والسحابات والمقابض قبل أي شيء آخر. فالحقيبة تُحمل كل يوم، وهذه هي الأجزاء المهمة."), { button: bi("See the products", "شاهد المنتجات"), link: "products" }),
      points("haqiba-about-points", [
        { icon: "shield", title: bi("Checked by hand", "فحص باليد"), desc: bi("Seams, zips and handles", "الخياطة والسحابات والمقابض") },
        { icon: "gift", title: bi("In a cloth bag", "في كيس قماشي"), desc: bi("Ready to give", "جاهزة للإهداء") },
        { icon: "chat", title: bi("Help choosing", "مساعدة في الاختيار"), desc: bi("Ask us about sizes and colors", "اسألنا عن المقاسات والألوان") },
      ]),
    ]),
    page("contact", bi("Contact us", "تواصل معنا"), bi("Ask about a bag, a color or an order. We answer every day except Friday.", "اسأل عن حقيبة أو لون أو طلب. نرد كل يوم ما عدا الجمعة."), [
      { id: "haqiba-contact-form", type: "contact", visible: true, settings: { title: bi("Send us a message", "أرسل لنا رسالة"), text: NONE, button: bi("Send", "إرسال"), thanks: bi("Thank you. We will write back soon.", "شكرًا لك. سنكتب إليك قريبًا."), phone: true } },
    ]),
    page("faq", bi("Questions", "الأسئلة الشائعة"), bi("Short answers to what we are asked most.", "إجابات قصيرة عن أكثر ما يصلنا."), [
      { id: "haqiba-faq-list", type: "faq", visible: true, settings: { title: NONE, firstOpen: true, items: haqibaQuestions } },
    ]),
    page("delivery", bi("Delivery", "التوصيل"), bi("Amman: 1 to 2 working days.\nOther cities: 2 to 4 working days.\n\nWe call before we arrive. Each bag comes in a cloth bag inside a firm box.", "عمّان: من يوم إلى يومي عمل.\nباقي المدن: من يومين إلى أربعة أيام عمل.\n\nنتصل بك قبل الوصول. وتصلك كل حقيبة في كيس قماشي داخل علبة متينة.")),
    page("returns", bi("Returns and exchanges", "الإرجاع والاستبدال"), bi("You have 14 days to return or exchange a piece. It should be unused, with its tag and its cloth bag.\n\nWrite to us with your order number and we arrange the pickup.", "لديك ١٤ يومًا لإرجاع القطعة أو استبدالها، على أن تكون غير مستعملة ومعها بطاقتها وكيسها القماشي.\n\nاكتب لنا رقم طلبك ونرتّب استلامها منك.")),
    page("care", bi("Bag care", "العناية بالحقيبة"), bi("A little care keeps a bag looking good for longer.", "القليل من العناية يحفظ جمال حقيبتك مدة أطول."), [
      beside("haqiba-care-every", "type-clutch", "start", bi("Every few weeks", "كل بضعة أسابيع"), bi("Empty the bag and wipe it with a soft dry cloth, inside and out. Keep it away from the sun when you are not using it.", "أفرغ الحقيبة وامسحها بقطعة قماش ناعمة وجافة من الداخل والخارج، وأبعدها عن الشمس حين لا تستعملها.")),
      beside("haqiba-care-rain", "type-hand", "end", bi("If it gets wet", "إذا ابتلّت"), bi("Pat it dry and let it rest away from the heater. Fill it with paper so it keeps its shape.", "جففها بالتربيت واتركها بعيدًا عن المدفأة، واحشها بالورق لتحافظ على شكلها.")),
    ]),
    page("sizes", bi("Size guide", "دليل المقاسات"), bi("Width x height x depth, in centimeters.\n\nBackpack: 29 x 36 x 13\nHandbag: 36 x 28 x 14\nShoulder bag: 22 x 17 x 8\nClutch: 28 x 19 x 3", "العرض × الارتفاع × العمق بالسنتيمتر.\n\nحقيبة ظهر: ٢٩ × ٣٦ × ١٣\nحقيبة يد: ٣٦ × ٢٨ × ١٤\nحقيبة كتف: ٢٢ × ١٧ × ٨\nكلتش: ٢٨ × ١٩ × ٣")),
    page("details", bi("Up close", "عن قرب"), bi("The small parts you see and touch every day.", "الأجزاء الصغيرة التي تراها وتلمسها كل يوم."), [
      beside("haqiba-details-clasp", "p-wine-2", "start", bi("The clasp", "القفل"), bi("A dark square clasp on a burgundy flap. The stitching follows the edge all the way around.", "قفل مربع داكن على غطاء عنابي، وخياطة تتبع الحافة من كل جهة."), { button: bi("See the products", "شاهد المنتجات"), link: "products" }),
      beside("haqiba-details-zip", "p-zip-2", "end", bi("The zips", "السحابات"), bi("A zip down each side, so you reach the bottom of the bag without lifting the flap.", "سحاب على كل جانب، فتصل إلى أسفل الحقيبة دون رفع الغطاء.")),
    ]),
  ];
}
