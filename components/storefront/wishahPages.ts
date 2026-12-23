import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The info pages of "Wishah", one for each kind of page an abaya and scarf store needs: about, contact, questions, size
   guide, delivery, exchanges, fabrics and care, tailoring to your length, privacy and terms. Each is built with the store
   designer's own elements. They open in the theme's preview; on a merchant's store a link to one goes to his own page of
   the same kind, or is left out (see mergeFooter and relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/wishah/${f}.jpg`;

/** The id of each page (9400 to 9409 belong to Wishah). They are fixed, so the links of the theme can point at them. */
export const wishahPageId = { about: 9400, contact: 9401, faq: 9402, sizes: 9403, delivery: 9404, returns: 9405, care: 9406, tailoring: 9407, privacy: 9408, terms: 9409 } as const;
export type WishahPage = keyof typeof wishahPageId;
export const wishahLink = (k: WishahPage) => `page:${wishahPageId[k]}`;

const NONE = bi("", "");

/** A picture on one side, words and maybe a button on the other */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, button?: Bi, link?: string): SectionConfig => ({
  id,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, ...(button && link ? { button, link } : {}) },
});
const rows = (id: string, title: Bi, items: [Bi, Bi][], firstOpen = false): SectionConfig => ({ id, type: "faq", visible: true, settings: { title, firstOpen, items: items.map(([q, a]) => ({ q, a })) } });

export function wishahPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: WishahPage, type: InfoPage["type"], title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: wishahPageId[k], type, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", 0, bi("About us", "من نحن"), bi("Wishah makes abayas for ordinary days: work, visits, errands and the evenings in between. We cut them in small runs, so a model you like may not come back.", "وشاح عبايات للأيام العادية: الدوام والزيارات والمشاوير وما بينها من أمسيات. نخيطها بكميات قليلة، لذلك قد لا يعود الموديل الذي أعجبك."), [
      beside("wishah-about-fabric", "fabric", "end", bi("We start from the fabric", "نبدأ من القماش"), bi("We wash it, wear it and iron it before we cut it. If it creases by noon, we do not use it.", "نغسله ونلبسه ونكويه قبل أن نقصّه. إذا تجعّد قبل الظهر لا نستعمله.")),
      beside("wishah-about-collection", "collection", "start", bi("Then the cut", "ثم القصّة"), bi("Wide sleeves, a clean front and a hem that clears the ground. The rest is up to you.", "أكمام واسعة وواجهة هادئة وطول لا يلامس الأرض. والباقي لكِ."), bi("Shop now", "تسوّقي الآن"), "products"),
    ]),
    page("contact", 0, bi("Contact us", "تواصل معنا"), bi("We answer from 10:00 to 21:00, Saturday to Thursday. Tell us its name if you are asking about an abaya.", "نرد من 10:00 حتى 21:00، من السبت إلى الخميس. اكتبي لنا اسم العباية إن كان سؤالك عن واحدة منها."), [
      { id: "wishah-contact-form", type: "contact", visible: true, settings: { title: NONE, text: NONE, button: bi("Send", "إرسال"), thanks: bi("Got it. We will write back soon.", "وصلتنا رسالتك. سنرد عليك قريبًا."), phone: true } },
      rows("wishah-contact-rows", bi("Maybe it is here", "ربما الجواب هنا"), [
        [bi("Where is my order?", "أين طلبي؟"), bi("Send us the order number and we check it with the driver.", "أرسلي لنا رقم الطلب ونتأكد مع السائق.")],
        [bi("Which size is mine?", "ما مقاسي؟"), bi("Tell us your height and we suggest one.", "أخبرينا بطولك ونقترح عليك المقاس.")],
      ]),
    ]),
    page("faq", 0, bi("Questions", "الأسئلة الشائعة"), bi("What customers ask before and after they buy.", "ما تسأله العميلات قبل الشراء وبعده."), [
      rows("wishah-faq-rows", NONE, [
        [bi("How do I find an abaya I saw before?", "كيف أجد عباية رأيتها من قبل؟"), bi("Type its name, its color or its fabric in the search box and it comes up.", "اكتبي اسمها أو لونها أو قماشها في مربع البحث وتظهر لك.")],
        [bi("Does the inner dress come with the abaya?", "هل يأتي الفستان الداخلي مع العباية؟"), bi("No, it is only for the picture. What you get is written on each product.", "لا، هو للتصوير فقط. وما يصلك مكتوب في صفحة كل منتج.")],
        [bi("Does the fabric show what is under it?", "هل القماش شفاف؟"), bi("No. Chiffon scarves are light, and the page says so.", "لا. أوشحة الشيفون خفيفة، ونذكر ذلك في صفحتها.")],
        [bi("Can you shorten it for me?", "هل تقصّرونها لي؟"), bi("Yes, before it is sent. See the page about length.", "نعم، قبل إرسالها. التفاصيل في صفحة تعديل الطول.")],
      ], true),
    ]),
    page("sizes", 0, bi("Size guide", "دليل المقاسات"), bi("The size is the length of the abaya in inches, from the shoulder to the hem. Pick it by your height, with the shoes you wear most.", "المقاس هو طول العباية بالإنش، من الكتف إلى الأسفل. اختاريه حسب طولك مع الحذاء الذي تلبسينه أكثر."), [
      rows("wishah-size-rows", NONE, [
        [bi("Size 52", "مقاس ٥٢"), bi("Height 150 to 155 cm. Chest width 60 cm, sleeve 66 cm.", "الطول من ١٥٠ إلى ١٥٥ سم. عرض الصدر ٦٠ سم، والكم ٦٦ سم.")],
        [bi("Size 54", "مقاس ٥٤"), bi("Height 155 to 160 cm. Chest width 62 cm, sleeve 68 cm.", "الطول من ١٥٥ إلى ١٦٠ سم. عرض الصدر ٦٢ سم، والكم ٦٨ سم.")],
        [bi("Size 56", "مقاس ٥٦"), bi("Height 160 to 166 cm. Chest width 64 cm, sleeve 70 cm.", "الطول من ١٦٠ إلى ١٦٦ سم. عرض الصدر ٦٤ سم، والكم ٧٠ سم.")],
        [bi("Size 58", "مقاس ٥٨"), bi("Height 166 to 172 cm. Chest width 66 cm, sleeve 72 cm.", "الطول من ١٦٦ إلى ١٧٢ سم. عرض الصدر ٦٦ سم، والكم ٧٢ سم.")],
      ], true),
      beside("wishah-size-tailor", "abaya-black-stitch", "end", bi("Between two sizes?", "بين مقاسين؟"), bi("Take the longer one and we shorten it for you before it leaves.", "خذي الأطول ونقصّره لك قبل أن يخرج."), bi("About the length", "عن تعديل الطول"), wishahLink("tailoring")),
    ]),
    page("delivery", 0, bi("Shipping and delivery", "الشحن والتوصيل"), bi("Order before 14:00 and it leaves us the same day.\nAmman: 1 working day. Other cities: 2 to 3 working days.\nShortened abayas need one more day. We call before we arrive.", "اطلبي قبل 14:00 ويخرج طلبك في اليوم نفسه.\nعمّان: يوم عمل واحد. باقي المدن: من يومين إلى ثلاثة أيام عمل.\nتحتاج العباية التي نقصّرها يومًا إضافيًا. نتصل قبل الوصول.")),
    page("returns", 1, bi("Exchanges and returns", "الاستبدال والإرجاع"), bi("You have 14 days to exchange an abaya or a scarf you have not worn, with its tag on.\nIf it arrives with a fault, tell us within 3 days and we replace it at no cost.\nAn abaya we shortened for you cannot come back, unless it has a fault.", "أمامك ١٤ يومًا لاستبدال عباية أو وشاح لم يُلبس وعليه بطاقته.\nإذا وصل فيه عيب فأخبرينا خلال ٣ أيام ونستبدله دون تكلفة.\nلا تُعاد العباية التي قصّرناها لك، إلا إذا كان فيها عيب.")),
    page("care", 0, bi("Fabrics and care", "الأقمشة والعناية"), bi("A few habits keep black black and linen soft.", "عادات بسيطة تُبقي الأسود أسود والكتان ناعمًا."), [
      rows("wishah-care-rows", NONE, [
        [bi("Crepe", "الكريب"), bi("Cold wash, inside out. Dries on a hanger and hardly needs an iron.", "غسيل بارد على الوجه الداخلي. يجف على العلّاقة ونادرًا ما يحتاج كيًّا.")],
        [bi("Linen", "الكتان"), bi("Gentle wash at 30 degrees. Iron it while it is still a little damp.", "غسيل لطيف على ٣٠ درجة. اكويه وهو رطب قليلًا.")],
        [bi("Satin", "الساتان"), bi("Wash by hand and iron on the back at low heat.", "يُغسل باليد ويُكوى من الخلف بحرارة منخفضة.")],
        [bi("Wool", "الصوف"), bi("Dry clean once a season. Air it out between wears.", "تنظيف جاف مرة في الموسم، ويُهوّى بين لبسة وأخرى.")],
        [bi("Chiffon and cotton scarves", "أوشحة الشيفون والقطن"), bi("Hand wash, then hang. Do not wring them.", "غسيل باليد ثم تعليق دون عصر.")],
      ], true),
    ]),
    page("tailoring", 0, bi("Made to your length", "تعديل الطول"), bi("We shorten any abaya by up to 10 cm, at no cost.", "نقصّر أي عباية حتى ١٠ سم دون تكلفة."), [
      rows("wishah-tailoring-rows", NONE, [
        [bi("1. Measure one you like", "١. قيسي عباية تحبينها"), bi("From the top of the shoulder straight down to the hem.", "من أعلى الكتف نزولًا حتى الطرف السفلي.")],
        [bi("2. Write it in the order note", "٢. اكتبي الطول في ملاحظة الطلب"), bi("In centimeters. We message you to confirm.", "بالسنتيمتر، ونراسلك للتأكيد.")],
        [bi("3. We cut and finish it by hand", "٣. نقصّها ونُنهيها يدويًا"), bi("One extra day, then it is on its way.", "يوم إضافي واحد، ثم تخرج إليك.")],
      ], true),
    ]),
    page("privacy", 2, bi("Privacy policy", "سياسة الخصوصية"), bi("We keep your name, phone number and address to deliver your order, and nothing more than we need.\nWe do not sell your details or share them with anyone except the driver.\nWrite to us and we delete them.", "نحتفظ باسمك ورقم هاتفك وعنوانك لتوصيل طلبك، ولا نطلب أكثر مما نحتاج.\nلا نبيع بياناتك ولا نشاركها مع أحد غير السائق.\nراسلينا ونحذفها.")),
    page("terms", 2, bi("Terms of sale", "شروط البيع"), bi("Prices are in Jordanian dinars. An order is confirmed once we message you.\nIf a price or a stock count was wrong, we tell you before anything is sent, and you can cancel.\nColors may differ a little on your screen.", "الأسعار بالدينار الأردني. يتأكد الطلب عندما نراسلك.\nإذا كان السعر أو الكمية خطأ أخبرناك قبل إرسال أي شيء، ويمكنك الإلغاء.\nقد تختلف الألوان قليلًا على شاشتك.")),
  ];
}
