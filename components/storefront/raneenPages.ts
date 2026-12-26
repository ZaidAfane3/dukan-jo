import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The info pages of "Raneen", written as a phone accessories shop would: about, contact, questions, delivery, exchanges,
   warranty, which cable fits, and terms. Each is built with the store designer's own elements. They open in the theme's
   preview; on a merchant's store a link to one goes to his own page of the same kind, or is left out (see mergeFooter and
   relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/raneen/${f}.jpg`;

/** The id of each page (9280 to 9289 belong to Raneen). They are fixed, so the links of the theme can point at them. */
export const raneenPageId = { about: 9280, contact: 9281, faq: 9282, delivery: 9283, returns: 9284, warranty: 9285, guide: 9287, terms: 9289 } as const;
export type RaneenPage = keyof typeof raneenPageId;
export const raneenLink = (k: RaneenPage) => `page:${raneenPageId[k]}`;

const NONE = bi("", "");

/** A picture on one side, words and maybe a button on the other */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, button?: Bi, link?: string): SectionConfig => ({
  id,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, sizes: { title: 34 }, ...(button && link ? { button, link } : {}) },
});
const rows = (id: string, title: Bi, items: [Bi, Bi][], firstOpen = false): SectionConfig => ({ id, type: "faq", visible: true, settings: { title, firstOpen, items: items.map(([q, a]) => ({ q, a })) } });
const shelf = (id: string, title: Bi, productIds: number[]): SectionConfig => ({ id, type: "collection", visible: true, settings: { title, productIds, count: productIds.length, columns: 4, phoneColumns: 2, arrange: "rows", link: "products" } });

export function raneenPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: RaneenPage, type: InfoPage["type"], title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: raneenPageId[k], type, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", 0, bi("About us", "من نحن"), bi("A small shop for the things around your phone: a case, a cable, a charger and something to hear music on.", "محل صغير لما حول هاتفك: غطاء وسلك وشاحن وشيء تسمع به الموسيقى."), [
      beside("raneen-about-cases", "real-cases-row", "start", bi("On the shelf", "على الرف"), bi("We pick a few prints at a time. When one sells out, a new one takes its place.", "نختار نقوشًا قليلة في كل مرة. وحين ينفد أحدها يأخذ مكانه نقش جديد."), bi("See the cases", "شاهد الأغطية"), "products"),
      beside("raneen-about-try", "real-charger-b", "end", bi("In our hands first", "في أيدينا أولًا"), bi("Every cable charges a phone here before it goes in the bag. The charger too.", "كل سلك يشحن هاتفًا عندنا قبل أن يدخل الكيس. والشاحن كذلك.")),
      beside("raneen-about-sound", "real-sound", "start", bi("Turned up loud", "بأعلى صوت"), bi("We play each speaker at full volume for an hour. The neighbors know us.", "نشغّل كل مكبّر بأعلى صوت لمدة ساعة. والجيران يعرفوننا."), bi("Shop now", "تسوّق الآن"), "products"),
    ]),
    page("contact", 0, bi("Contact us", "تواصل معنا"), bi("Write, call or walk in. We are open from 10:00 to 21:00, Saturday to Thursday.", "اكتب لنا أو اتصل أو زرنا. نعمل من 10:00 حتى 21:00، من السبت إلى الخميس."), [
      { id: "raneen-contact-form", type: "contact", visible: true, settings: { title: NONE, text: NONE, button: bi("Send", "إرسال"), thanks: bi("Got it. We will call or write back today.", "وصلتنا رسالتك. سنتصل بك أو نكتب لك اليوم."), phone: true } },
      rows("raneen-contact-rows", bi("Tell us this and it goes faster", "اذكر هذا ليكون الرد أسرع"), [
        [bi("For a case", "لغطاء"), bi("The name of your phone, or how tall it is in centimeters.", "اسم هاتفك، أو طوله بالسنتيمتر.")],
        [bi("For a cable", "لسلك"), bi("A picture of the hole at the bottom of the phone is enough.", "تكفي صورة للمنفذ أسفل الهاتف.")],
        [bi("For an order", "لطلب قائم"), bi("Your order number.", "رقم طلبك.")],
      ]),
    ]),
    page("faq", 0, bi("Questions", "الأسئلة الشائعة"), bi("What people ask us most.", "أكثر ما يسألنا الناس عنه."), [
      rows("raneen-faq-rows", NONE, [
        [bi("Will the case fit my phone?", "هل يناسب الغطاء هاتفي؟"), bi("The size is on each product page. If you are not sure, send us the phone's name first.", "المقاس مكتوب في صفحة كل منتج. وإن لم تكن متأكدًا فأرسل لنا اسم الهاتف أولًا.")],
        [bi("Is a cable in the box with the charger?", "هل يأتي سلك مع الشاحن؟"), bi("No, the charger is sold on its own, so you choose the cable that fits.", "لا، يُباع الشاحن وحده لتختار السلك المناسب.")],
        [bi("Does the print come off the case?", "هل يزول النقش عن الغطاء؟"), bi("It sits under a clear layer. Wipe it with a damp cloth and it stays as it is.", "النقش تحت طبقة شفافة. امسحه بقماشة رطبة ويبقى كما هو.")],
        [bi("Can the shower speaker get wet?", "هل يتحمّل مكبّر الحمّام الماء؟"), bi("Splashes are fine. Do not put it under water.", "الرذاذ لا يضرّه. لكن لا تضعه تحت الماء.")],
        [bi("Can you wrap it as a gift?", "هل تغلّفونه كهدية؟"), bi("Yes, for free. Write it in the order note.", "نعم، مجانًا. اكتب ذلك في ملاحظة الطلب.")],
      ], true),
    ]),
    page("delivery", 0, bi("Delivery", "التوصيل"), bi("Order before 14:00 and it leaves us the same day.\nAmman: 1 working day. Other cities: 2 to 3 working days.\nThe driver calls before arriving. Open the bag and look before you pay.", "اطلب قبل 14:00 ويخرج طلبك في اليوم نفسه.\nعمّان: يوم عمل واحد. باقي المدن: من يومين إلى 3 أيام عمل.\nيتصل السائق قبل الوصول. افتح الكيس وانظر قبل أن تدفع.")),
    page("returns", 1, bi("Exchanges and returns", "الاستبدال والإرجاع"), bi("14 days to exchange or return anything unused, in its packaging.\nWrong size of case? We swap it, and you pay only the delivery.\nEarphones can only come back sealed, for hygiene.", "14 يومًا لاستبدال أو إرجاع أي شيء غير مستعمل وفي تغليفه.\nمقاس الغطاء غير مناسب؟ نبدّله وتدفع التوصيل فقط.\nلا تُعاد السماعات إلا مغلقة، حفاظًا على النظافة.")),
    page("warranty", 0, bi("Warranty", "الضمان"), bi("The order number is your warranty card. There is nothing else to keep.", "رقم الطلب هو بطاقة الضمان. لا تحتاج إلى الاحتفاظ بشيء آخر."), [
      rows("raneen-warranty-rows", NONE, [
        [bi("Cables and chargers: 6 months", "الأسلاك والشواحن: 6 أشهر"), bi("If it stops charging, we replace it.", "إن توقف عن الشحن استبدلناه.")],
        [bi("Earphones and speakers: 6 months", "السماعات والمكبّرات: 6 أشهر"), bi("If one side goes quiet or the battery stops holding, we replace it.", "إن صمتت إحدى الجهتين أو لم تعد البطارية تشحن استبدلناها.")],
        [bi("Cases: 30 days", "الأغطية: 30 يومًا"), bi("If the print or the edge comes apart, send us a picture and we send another.", "إن انفصل النقش أو الحافة فأرسل لنا صورة ونرسل لك غيره.")],
        [bi("Not covered", "ما لا يشمله الضمان"), bi("A cut cable, a cracked case, or something that went under water.", "سلك مقطوع أو غطاء مكسور أو شيء وقع في الماء.")],
      ], true),
    ]),
    page("guide", 0, bi("Which cable fits?", "أي سلك يناسبك؟"), bi("Look at the hole at the bottom of your phone, then find it here.", "انظر إلى المنفذ أسفل هاتفك، ثم ابحث عنه هنا."), [
      beside("raneen-guide-look", "real-cables", "end", bi("Two plugs, side by side", "طرفان جنبًا إلى جنب"), bi("Black: the small plug, wider on one side.\nGold and white: the thin flat plug, the same on both sides.", "الأسود: الطرف الصغير، وجهة منه أعرض من الأخرى.\nالذهبي والأبيض: الطرف الرفيع المسطّح، وجهتاه متماثلتان.")),
      rows("raneen-guide-rows", NONE, [
        [bi("My plug only goes in one way", "الطرف يدخل من جهة واحدة فقط"), bi("That is the small plug. Take the black cable.", "هذا هو الطرف الصغير. خذ السلك الأسود.")],
        [bi("My plug goes in either way and is thin", "الطرف رفيع ويدخل من الجهتين"), bi("That is the flat plug. Take the gold or the white cable.", "هذا هو الطرف المسطّح. خذ السلك الذهبي أو الأبيض.")],
        [bi("Mine looks like neither", "لا يشبه أيًّا منهما"), bi("Then we may not have it yet. Send us a picture and we will tell you.", "قد لا يكون لدينا بعد. أرسل لنا صورة ونخبرك.")],
      ], true),
      shelf("raneen-guide-shelf", bi("From this guide", "من هذا الدليل"), [-10, -11, -12]),
    ]),
    page("terms", 2, bi("Terms of sale", "شروط البيع"), bi("Prices are in Jordanian dinars. An order is confirmed once we message you.\nColors can look a little different on your screen.\nIf a price or a stock count was wrong, we tell you before anything is sent, and you can cancel.", "الأسعار بالدينار الأردني. يتأكد الطلب عندما نراسلك.\nقد تبدو الألوان مختلفة قليلًا على شاشتك.\nإن كان السعر أو الكمية خطأ أخبرناك قبل إرسال أي شيء، ويمكنك الإلغاء.")),
  ];
}
