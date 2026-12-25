import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The info pages of "Atyab", one for each kind of page a perfume store needs: about, contact, questions, delivery,
   exchanges, a guide to scents, how to burn bakhoor, and gifts. Each is built with the store designer's own elements. They
   open in the theme's preview; on a merchant's store a link to one goes to his own page of the same kind, or is left out
   (see mergeFooter and relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/atyab/${f}.jpg`;
const NONE = bi("", "");

/** The id of each page (9350 to 9359 belong to Atyab). They are fixed, so the links of the theme can point at them. */
export const atyabPageId = { about: 9350, contact: 9351, faq: 9352, delivery: 9353, returns: 9354, notes: 9355, burn: 9356, gifts: 9357 } as const;
export type AtyabPage = keyof typeof atyabPageId;
export const atyabLink = (k: AtyabPage) => `page:${atyabPageId[k]}`;

/** A picture on one side, words and maybe a button on the other */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, button?: Bi, link?: string): SectionConfig => ({
  id,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, sizes: { title: 34, body: 17 }, ...(button && link ? { button, link } : {}) },
});
const rows = (id: string, title: Bi, items: [Bi, Bi][], firstOpen = false): SectionConfig => ({ id, type: "faq", visible: true, settings: { title, firstOpen, items: items.map(([q, a]) => ({ q, a })) } });
const goods = (id: string, title: Bi, productIds: number[]): SectionConfig => ({ id, type: "collection", visible: true, settings: { title, productIds, count: 4, columns: 4, phoneColumns: 2, arrange: "slide", link: "products" } });
const SHOP = bi("Shop now", "تسوّق الآن");

export function atyabPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: AtyabPage, type: InfoPage["type"], title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: atyabPageId[k], type, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", 0, bi("About us", "من نحن"), bi("We blend perfume, press bakhoor and sort resin in one small workshop. Everything we sell, we wear or burn at home first.", "نمزج العطور ونضغط البخور وننتقي اللبان في مشغل صغير واحد. كل ما نبيعه نستعمله في بيوتنا أولًا."), [
      beside("atyab-about-wood", "t-frankincense", "start", bi("The resin comes first", "اللبان أولًا"), bi("We open each bag, sort the pieces by hand and burn a little of every batch before it reaches the shelf.", "نفتح كل كيس وننتقي القطع باليد، ونحرق القليل من كل دفعة قبل أن تصل إلى الرف.")),
      beside("atyab-about-petals", "t-petals", "end", bi("Then we wait", "ثم ننتظر"), bi("A new blend rests for forty days. Some don't make it. We would rather sell fewer.", "يرتاح المزيج الجديد أربعين يومًا. بعضها لا ينجح، ونفضّل أن نبيع أقل."), SHOP, "products"),
    ]),
    page("contact", 0, bi("Contact us", "تواصل معنا"), bi("Tell us what you like to wear and we will help you choose. We answer every day from 10:00 to 21:00.", "أخبرنا بما تحب من الروائح ونساعدك في الاختيار. نرد كل يوم من 10:00 حتى 21:00."), [
      { id: "atyab-contact-form", type: "contact", visible: true, settings: { title: NONE, text: NONE, button: bi("Send", "إرسال"), thanks: bi("Got it. We will write back soon.", "وصلتنا رسالتك. سنرد عليك قريبًا."), phone: true } },
      rows("atyab-contact-rows", bi("Maybe it is here", "ربما الجواب هنا"), [
        [bi("Where is my order?", "أين طلبي؟"), bi("Send us the order number and we check it with the driver.", "أرسل لنا رقم الطلب ونتأكد مع السائق.")],
        [bi("Which scent suits me?", "أي رائحة تناسبني؟"), bi("Start with the scent guide, or order the five samples.", "ابدأ بدليل الروائح، أو اطلب العيّنات الخمس.")],
      ]),
    ]),
    page("faq", 0, bi("Questions", "الأسئلة الشائعة"), bi("What people ask before and after they buy.", "ما يسأله الناس قبل الشراء وبعده."), [
      rows("atyab-faq-rows", NONE, [
        [bi("How long does a perfume last?", "كم يدوم العطر؟"), bi("Six to nine hours on the skin, and longer on clothes. Dry skin holds it less, so use a plain cream first.", "من ست إلى تسع ساعات على البشرة، وأكثر على الملابس. البشرة الجافة تحفظه أقل، فضع كريمًا بلا رائحة أولًا.")],
        [bi("Can I try it first?", "هل يمكنني تجربته أولًا؟"), bi("Yes. The five samples hold 2 ml each, enough for a few days.", "نعم. في كل واحدة من العيّنات الخمس 2 مل، وتكفي أيامًا.")],
        [bi("Do the oils have alcohol?", "هل في الزيوت كحول؟"), bi("No. The oils are pure, so one drop is enough.", "لا. الزيوت صافية، لذلك تكفي قطرة واحدة.")],
        [bi("How do I keep it well?", "كيف أحفظه جيدًا؟"), bi("Away from the sun and the bathroom, with the cap closed.", "بعيدًا عن الشمس والحمّام، والغطاء مغلق.")],
      ], true),
    ]),
    page("delivery", 0, bi("Delivery", "التوصيل"), bi("Order before 14:00 and it leaves us the same day.\nAmman: the next day. Other cities: 2 to 3 working days.\nBottles travel in a padded box. If one arrives broken, send us a photo and we send another.", "اطلب قبل 14:00 ويخرج طلبك في اليوم نفسه.\nعمّان: في اليوم التالي. باقي المدن: من يومين إلى ثلاثة أيام عمل.\nنرسل الزجاجات في علبة مبطّنة. إن وصلت واحدة مكسورة فأرسل لنا صورة ونرسل غيرها.")),
    page("returns", 1, bi("Exchanges and returns", "الاستبدال والإرجاع"), bi("You have 14 days to exchange a sealed product.\nAn opened perfume, oil or bakhoor can't come back, so please try a sample first.\nIf we sent the wrong thing, we collect it and replace it at no cost.", "أمامك 14 يومًا لاستبدال منتج مغلق.\nلا يمكن إرجاع عطر أو زيت أو بخور بعد فتحه، فجرّب العيّنة أولًا.\nإن أرسلنا منتجًا بالخطأ نستلمه منك ونستبدله دون تكلفة.")),
    page("notes", 0, bi("Scent guide", "دليل الروائح"), bi("Not sure where to start? Think of a smell you already love, then look for its family here.", "لا تعرف من أين تبدأ؟ فكّر في رائحة تحبها، ثم ابحث عن عائلتها هنا."), [
      beside("atyab-notes-flowers", "t-rose", "start", bi("Flowers", "الزهور"), bi("Rose, lilac and orange blossom. Soft, close to the skin, easy to wear at work.", "الورد والليلك وزهر البرتقال. ناعمة وقريبة من البشرة وتناسب العمل.")),
      beside("atyab-notes-amber", "t-amber", "end", bi("Amber", "العنبر"), bi("Warm, a little sweet and slow to leave. Best when the weather is cold.", "دافئ وفيه حلاوة خفيفة ولا يغادر بسرعة. أجمل في الجو البارد.")),
      beside("atyab-notes-spices", "t-citrus", "start", bi("Citrus", "الحمضيات"), bi("Orange, lemon and grapefruit. Bright and quick to fade, so keep a small bottle with you.", "برتقال وليمون وغريب فروت. منعشة وتخفّ بسرعة، فاحمل معك زجاجة صغيرة.")),
      goods("atyab-notes-goods", bi("Good to begin with", "بداية موفّقة"), [-1, -2, -6, -16]),
    ]),
    page("burn", 0, bi("How to burn bakhoor", "كيف تبخّر"), bi("Low heat and a little patience: that is most of it.", "حرارة هادئة وقليل من الصبر، وهذا أهم ما في الأمر."), [
      beside("atyab-burn-smoke", "burner-red-open", "start", bi("With coal", "بالفحم"), bi("1. Light the coal and wait until it turns grey.\n2. Cover it with a little ash.\n3. Put one small piece on top, and take it off when the smoke smells dry.", "1. أشعل الفحم وانتظر حتى يصير رماديًا.\n2. غطّه بقليل من الرماد.\n3. ضع قطعة صغيرة فوقه، وارفعها حين تجف رائحة الدخان.")),
      rows("atyab-burn-rows", bi("Good to know", "معلومات مفيدة"), [
        [bi("With an electric burner", "بالمبخرة الكهربائية"), bi("Warm it for a minute, then add the piece. There is no coal and less smoke.", "سخّنها دقيقة ثم أضف القطعة. بلا فحم وبدخان أقل.")],
        [bi("For clothes", "للملابس"), bi("Hang them a metre above the burner for a few minutes, and never leave it alone.", "علّقها على ارتفاع متر فوق المبخرة بضع دقائق، ولا تتركها وحدها.")],
        [bi("Stay safe", "للسلامة"), bi("Open a window, put the burner on something that takes heat, and keep it away from children.", "افتح نافذة، وضع المبخرة على سطح يتحمل الحرارة، وأبعدها عن الأطفال.")],
      ], true),
      goods("atyab-burn-goods", bi("What you need", "ما تحتاجه"), [-12, -14, -17, -18]),
    ]),
    page("gifts", 0, bi("Gift service", "خدمة الهدايا"), bi("You choose the scent. We do the rest.", "أنت تختار الرائحة، ونحن نكمل الباقي."), [
      beside("atyab-gifts-box", "half-gift", "end", bi("Wrapped by hand", "تغليف باليد"), bi("We wrap each gift in paper, write your words on a card by hand, and leave the price out of the box.", "نلفّ كل هدية بالورق، ونكتب كلماتك على بطاقة بخط اليد، ولا نضع السعر في العلبة."), SHOP, "products"),
      rows("atyab-gifts-rows", NONE, [
        [bi("Can you deliver it to them?", "هل توصلونها إليهم؟"), bi("Yes. Write their address and the day you want when you order.", "نعم. اكتب عنوانهم واليوم الذي تريده عند الطلب.")],
        [bi("What if they don't like the scent?", "ماذا لو لم تعجبهم الرائحة؟"), bi("We add a sample to the box. If they keep the bottle sealed, they can exchange it within 14 days.", "نضيف عيّنة إلى العلبة. وإن بقيت الزجاجة مغلقة يمكنهم استبدالها خلال 14 يومًا.")],
      ]),
      goods("atyab-gifts-goods", bi("Often given", "هدايا مطلوبة"), [-13, -16, -2, -7]),
    ]),
  ];
}
