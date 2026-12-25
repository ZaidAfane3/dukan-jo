import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The info pages of "Souq", one for each kind of page a clothing store needs: about, contact, questions, delivery,
   exchanges, sizes, payment, news with one short guide, and terms. Each is built with the store designer's own elements.
   They open in the theme's preview; on a merchant's store a link to one goes to his own page of the same kind, or is left
   out (see mergeFooter and relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/souq/${f}.jpg`;

/** The id of each page (9370 to 9379 belong to Souq). They are fixed, so the links of the theme can point at them. */
export const souqPageId = { about: 9370, contact: 9371, faq: 9372, delivery: 9373, returns: 9374, sizes: 9375, payment: 9376, news: 9377, guide: 9378, terms: 9379 } as const;
export type SouqPage = keyof typeof souqPageId;
export const souqLink = (k: SouqPage) => `page:${souqPageId[k]}`;

const NONE = bi("", "");

/** A picture on one side, words and maybe a button on the other */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, button?: Bi, link?: string): SectionConfig => ({
  id,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, ...(button && link ? { button, link } : {}) },
});
const rows = (id: string, title: Bi, items: [Bi, Bi][], firstOpen = false): SectionConfig => ({ id, type: "faq", visible: true, settings: { title, firstOpen, items: items.map(([q, a]) => ({ q, a })) } });

export function souqPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: SouqPage, type: InfoPage["type"], title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: souqPageId[k], type, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", 0, bi("About us", "من نحن"), bi("One store that dresses the whole house: shirts, jeans, shoes, and plenty for the little ones.", "متجر واحد يلبس منه البيت كله: قمصان وجينز وأحذية، وللصغار النصيب الأكبر."), [
      beside("souq-about-choose", "ph-rail-close", "start", bi("Clothes that last past one season", "ملابس تعيش أكثر من موسم"), bi("We look at the seams and the cloth before the price. If a shirt loses its shape after washing, we don't sell it.", "ننظر إلى الخياطة والقماش قبل السعر. القميص الذي يفقد شكله بعد الغسيل لا نبيعه.")),
      beside("souq-about-family", "ph-outfit", "end", bi("Sizes for everyone at home", "مقاسات لكل من في البيت"), bi("From baby sizes to XL, with the measurements of each piece written in centimetres.", "من مقاسات البيبي حتى XL، وقياسات كل قطعة مكتوبة بالسنتيمتر."), bi("Shop now", "تسوّق الآن"), "products"),
    ]),
    page("contact", 0, bi("Contact us", "تواصل معنا"), bi("Ask about a size, an order or a gift. We answer every day from 10:00 to 21:00.", "اسألنا عن مقاس أو طلب أو هدية. نرد كل يوم من 10:00 حتى 21:00."), [
      { id: "souq-contact-form", type: "contact", visible: true, settings: { title: NONE, text: NONE, button: bi("Send", "إرسال"), thanks: bi("We got your message and will reply soon.", "وصلتنا رسالتك وسنرد عليك قريبًا."), phone: true } },
      rows("souq-contact-rows", bi("Quick answers", "إجابات سريعة"), [
        [bi("Where is my order?", "أين طلبي؟"), bi("Send us the order number and we check it with the driver.", "أرسل لنا رقم الطلب ونتأكد مع السائق.")],
        [bi("Can I change my address?", "هل أستطيع تغيير العنوان؟"), bi("Yes, as long as the order has not left us yet.", "نعم، ما دام الطلب لم يخرج من عندنا بعد.")],
      ]),
    ]),
    page("faq", 0, bi("Questions", "الأسئلة الشائعة"), bi("What people ask us most.", "أكثر ما يسألنا عنه الناس."), [
      rows("souq-faq-rows", NONE, [
        [bi("How do I pick my size?", "كيف أختار مقاسي؟"), bi("Measure a piece you like at home and compare it with the size guide. Between two sizes, take the larger.", "قِس قطعة تحبها في البيت وقارنها بدليل المقاسات. وإن كنت بين مقاسين فخذ الأكبر.")],
        [bi("Can I try it when it arrives?", "هل أجرّبه عند الاستلام؟"), bi("Yes. Try it at home, and if it does not fit you have 14 days to exchange it.", "نعم. جرّبه في البيت، وإن لم يناسبك فأمامك ١٤ يومًا للاستبدال.")],
        [bi("Do the colors look the same as in the pictures?", "هل الألوان مثل الصور؟"), bi("Very close. Screens differ a little, so ask us if the exact shade matters.", "قريبة جدًا. تختلف الشاشات قليلًا، فاسألنا إن كانت الدرجة مهمة لك.")],
        [bi("How should I wash them?", "كيف أغسلها؟"), bi("Each product page has a line about it. In general: inside out, 30 degrees, and no dryer for printed T-shirts.", "في صفحة كل منتج سطر عن ذلك. وعمومًا: بالمقلوب، على ٣٠ درجة، ودون مجفف للتيشيرتات المطبوعة.")],
      ], true),
    ]),
    page("delivery", 0, bi("Shipping and delivery", "الشحن والتوصيل"), bi("Order before 14:00 and it leaves us the same day.\nAmman: 1 working day. Other cities: 2 to 3 working days.\nThe driver calls before arriving.", "اطلب قبل 14:00 ويخرج طلبك في اليوم نفسه.\nعمّان: يوم عمل واحد. باقي المدن: من يومين إلى ثلاثة أيام عمل.\nيتصل السائق قبل وصوله."), [
      beside("souq-delivery-pack", "ph-page-pack", "start", bi("Folded, not stuffed", "مطوية لا محشوة"), bi("Shirts go in flat and shoes in their box, so what you open is ready to wear.", "نضع القمصان مفرودة والأحذية في علبتها، فتفتح الطلب وهو جاهز للبس.")),
    ]),
    page("returns", 1, bi("Exchanges and returns", "الاستبدال والإرجاع"), bi("You have 14 days to exchange or return a piece that has not been worn or washed, with its tag.\nWrong size? Tell us and the driver brings the right one.\nFor hygiene, socks and swim shorts come back only in their closed bag.", "أمامك ١٤ يومًا لاستبدال أو إرجاع قطعة لم تُلبس ولم تُغسل ومعها بطاقتها.\nالمقاس لا يناسب؟ أخبرنا ويحضر السائق المقاس الصحيح.\nحفاظًا على النظافة، تُرجع الجوارب وشورتات السباحة في كيسها المغلق فقط.")),
    page("sizes", 0, bi("Size guide", "دليل المقاسات"), bi("Lay a piece you already like on a table, measure it, and compare.", "ضع قطعة تحبها على الطاولة، وقِسها، ثم قارن."), [
      beside("souq-sizes-how", "ph-page-sizes", "start", bi("Two measurements are enough", "قياسان يكفيان"), bi("1. Chest: from armpit to armpit.\n2. Length: from the shoulder down to the hem.", "١. الصدر: من الإبط إلى الإبط.\n٢. الطول: من الكتف حتى الحافة السفلى.")),
      rows("souq-sizes-rows", bi("Shirts and T-shirts, in cm", "القمصان والتيشيرتات بالسنتيمتر"), [
        [bi("S", "S"), bi("Chest 50, length 69", "الصدر ٥٠، الطول ٦٩")],
        [bi("M", "M"), bi("Chest 53, length 71", "الصدر ٥٣، الطول ٧١")],
        [bi("L", "L"), bi("Chest 56, length 73", "الصدر ٥٦، الطول ٧٣")],
        [bi("XL", "XL"), bi("Chest 59, length 75", "الصدر ٥٩، الطول ٧٥")],
      ], true),
    ]),
    page("payment", 0, bi("Ways to pay", "طرق الدفع"), bi("You choose how to pay at the last step of the order. The total you see there is what you pay, delivery included.", "تختار طريقة الدفع في آخر خطوة من الطلب. والمجموع الذي تراه هناك هو ما تدفعه، شاملًا التوصيل."), [
      rows("souq-payment-rows", NONE, [
        [bi("Will I get a receipt?", "هل أحصل على إيصال؟"), bi("Yes, a message with your order number and the total.", "نعم، رسالة فيها رقم طلبك والمجموع.")],
        [bi("How do I get my money back after a return?", "كيف أستعيد المبلغ بعد الإرجاع؟"), bi("The same way you paid, once the piece is back with us.", "بالطريقة نفسها التي دفعت بها، بعد أن تصلنا القطعة.")],
      ], true),
    ]),
    page("news", 0, bi("Articles", "مقالات"), bi("Short reads about clothes and how to look after them.", "قراءات قصيرة عن الملابس والعناية بها."), [
      beside("souq-news-tee", "ph-folded-tees", "start", bi("How to keep a T-shirt's color", "كيف تحافظ على لون التيشيرت"), bi("Wash it inside out, and three other small habits.", "اغسله بالمقلوب، وثلاث عادات صغيرة أخرى."), bi("Read more", "اقرأ المزيد"), souqLink("guide")),
      beside("souq-news-jeans", "ph-look-jeans", "end", bi("How often should you wash jeans?", "كم مرة تغسل الجينز؟"), bi("Less than you think. Air them for a night, wipe off small marks, and wash them cold when they really need it.", "أقل مما تظن. اتركه في الهواء ليلة، وامسح البقع الصغيرة، واغسله بماء بارد حين يحتاج فعلًا."), bi("Shop now", "تسوّق الآن"), "products"),
      beside("souq-news-shoes", "ph-look-loafers", "start", bi("Leather shoes and rain", "الأحذية الجلد والمطر"), bi("Dry them the same evening with a cloth, fill them with paper, and keep them away from the heater.", "جففها في المساء نفسه بقطعة قماش، واحشها بالورق، وأبعدها عن المدفأة.")),
    ]),
    page("guide", 0, bi("How to keep a T-shirt's color", "كيف تحافظ على لون التيشيرت"), bi("Wash it inside out. The outside rubs less and stays darker.\n\nUse cold water, and keep dark colors together.\n\nSkip the dryer. Heat fades the color and shrinks the cotton.\n\nDry it in the shade, then fold it instead of hanging it so the shoulders keep their shape.", "اغسله بالمقلوب. يقل الاحتكاك على الوجه فيبقى اللون أغمق.\n\nاستعمل ماءً باردًا، واجمع الألوان الداكنة معًا.\n\nابتعد عن المجفف. الحرارة تبهت اللون وتقلّص القطن.\n\nجففه في الظل، ثم اطوه بدل تعليقه ليحافظ على شكل الكتفين."), [
      { id: "souq-guide-picks", type: "collection", visible: true, settings: { title: bi("T-shirts", "تيشيرتات"), productIds: [-1, -9, -6], count: 3, columns: 3, link: "products" } },
    ]),
    page("terms", 2, bi("Terms of sale", "شروط البيع"), bi("Prices are in Jordanian dinars. An order is confirmed once we message you.\nAn offer runs while the piece is in stock at the offer price.\nIf a price or a stock count was wrong, we tell you before anything is sent, and you can cancel.", "الأسعار بالدينار الأردني. يتأكد الطلب عندما نرسل لك رسالة.\nيسري العرض ما دامت القطعة متوفرة بسعر العرض.\nإذا كان هناك خطأ في سعر أو كمية نخبرك قبل إرسال أي شيء، ويمكنك الإلغاء.")),
  ];
}
