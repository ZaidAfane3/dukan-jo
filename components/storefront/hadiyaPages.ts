import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The sub pages of "Hadiya" (see hadiyaTheme.ts): about, contact, questions, delivery, returns, flower care, the journal, terms
   and privacy. Each is built with the store designer's own elements. They belong to the theme's sample store: on a merchant's
   store a link to one goes to his own page of the same kind, or is left out (see mergeFooter and relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/hadiya/${f}.jpg`;
const NONE = bi("", "");
/* the theme's pale rose band */
const BLUSH = "#fbf4f2";

/** The id of each page (9310 to 9319 belong to Hadiya). They are fixed, so the links of the theme can point at them. */
export const hadiyaPageId = { about: 9310, contact: 9311, faq: 9312, delivery: 9313, returns: 9314, care: 9315, journal: 9316, terms: 9317, privacy: 9318 } as const;
export type HadiyaPage = keyof typeof hadiyaPageId;
export const hadiyaLink = (k: HadiyaPage) => `page:${hadiyaPageId[k]}`;

/** Words beside a picture */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, more?: { button: Bi; link: string }): SectionConfig => ({
  id,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, ...more },
});
const rows = (id: string, items: { q: Bi; a: Bi }[]): SectionConfig => ({ id, type: "faq", visible: true, settings: { title: NONE, firstOpen: true, items } });

export function hadiyaPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: HadiyaPage, title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: hadiyaPageId[k], type: k === "returns" ? 1 : 0, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", bi("About us", "من نحن"), bi("A small flower shop that ties every bouquet on the day it leaves.", "محل ورد صغير، نربط كل باقة في اليوم نفسه الذي تخرج فيه."), [
      beside("hadiya-about-table", "flower-market", "start", bi("It starts at the table", "تبدأ الحكاية من الطاولة"), bi("Flowers arrive in the morning. We strip the leaves, cut the stems and leave them in water for two hours before anything is tied.", "يصل الورد صباحًا. ننظّف الأوراق ونقصّ السيقان ونتركها في الماء ساعتين قبل أن نربط أي باقة.")),
      beside("hadiya-about-paper", "wrapped", "end", bi("Wrapped by hand", "تغليف باليد"), bi("Paper and cord are chosen to suit the flowers, so the gift looks right before it is opened.", "نختار الورق والخيط بما يناسب الورد، فتبدو الهدية جميلة قبل أن تُفتح."), { button: bi("See the gifts", "شاهد الهدايا"), link: "products" }),
    ]),
    page("contact", bi("Contact us", "اتصل بنا"), bi("Ask about a bouquet, a delivery time or an order you already placed.", "اسأل عن باقة أو موعد توصيل أو طلب سابق."), [
      { id: "hadiya-contact-form", type: "contact", visible: true, settings: { title: bi("Write to us", "اكتب لنا"), text: NONE, button: bi("Send", "إرسال"), thanks: bi("Thank you. We will reply soon.", "شكرًا لك. سنرد عليك قريبًا."), phone: true } },
    ]),
    page("faq", bi("Common questions", "الأسئلة الشائعة"), bi("Short answers to what we are asked most.", "إجابات قصيرة عن أكثر ما نُسأل عنه."), [
      rows("hadiya-faq-rows", [
        { q: bi("Can I choose the delivery day?", "هل أختار يوم التوصيل؟"), a: bi("Yes. Write the day in the note for the store when you order.", "نعم. اكتب اليوم في ملاحظة المتجر عند الطلب.") },
        { q: bi("Can you change the colours of a bouquet?", "هل يمكن تغيير ألوان الباقة؟"), a: bi("Yes, if the flowers are in season. Tell us the colour and we confirm before we tie it.", "نعم إن كان الورد في موسمه. أخبرنا باللون ونؤكد لك قبل ربطها.") },
        { q: bi("Will the bouquet look like the picture?", "هل تشبه الباقة الصورة؟"), a: bi("The size and colours will. A flower may change for a similar one when it is out of season.", "الحجم والألوان نفسها. وقد نبدّل زهرة بأخرى قريبة منها خارج موسمها.") },
        { q: bi("How do I know it arrived?", "كيف أعرف أنها وصلت؟"), a: bi("We send you a message once it has been handed over.", "نرسل لك رسالة بعد التسليم.") },
      ]),
      beside("hadiya-faq-more", "daisy-jar", "start", bi("Did not find your answer?", "لم تجد إجابتك؟"), bi("Write to us and we will get back to you.", "اكتب لنا وسنعود إليك."), { button: bi("Contact us", "اتصل بنا"), link: hadiyaLink("contact") }),
    ]),
    page("delivery", bi("Delivery", "التوصيل"), bi("Flowers travel upright, in water, and go straight from our table to the door.", "ينتقل الورد واقفًا وفي الماء، من طاولتنا إلى الباب مباشرة."), [
      rows("hadiya-delivery-rows", [
        { q: bi("Same day", "في اليوم نفسه"), a: bi("Orders placed before 4 pm go out the same day inside the city.", "الطلبات قبل ٤ مساءً تخرج في اليوم نفسه داخل المدينة.") },
        { q: bi("Other cities", "المدن الأخرى"), a: bi("The next day, for bouquets, vases and plants that travel well.", "في اليوم التالي، للباقات والمزهريات والنباتات التي تتحمّل الطريق.") },
        { q: bi("When nobody is home", "إن لم يكن أحد في البيت"), a: bi("We call first, then agree with you on another time.", "نتصل أولًا، ثم نتفق معك على وقت آخر.") },
      ]),
      beside("hadiya-delivery-photo", "wrapped", "end", bi("When it arrives", "عند الوصول"), bi("Take the paper off, cut two centimetres from the stems and put them in cool water.", "انزع الورق وقصّ سنتيمترين من السيقان وضعها في ماء بارد."), { button: bi("Flower care", "العناية بالورد"), link: hadiyaLink("care") }),
    ]),
    page("returns", bi("Exchanges and returns", "الاستبدال والإرجاع"), bi("If something arrives damaged, send us a photo the same day and we replace it.", "إن وصل شيء تالف، أرسل لنا صورة في اليوم نفسه ونستبدله."), [
      rows("hadiya-returns-rows", [
        { q: bi("Fresh flowers", "الورد الطبيعي"), a: bi("Replaced if they arrive wilted or broken. They cannot be returned once they are fine.", "نستبدله إن وصل ذابلًا أو مكسورًا، ولا يُرجع إن وصل سليمًا.") },
        { q: bi("Vases and dried stems", "المزهريات والأغصان المجففة"), a: bi("Within 7 days, unused and in their packaging.", "خلال ٧ أيام، دون استعمال وفي تغليفها.") },
        { q: bi("Changing your mind", "إن غيّرت رأيك"), a: bi("You can cancel until we start tying the bouquet.", "يمكنك الإلغاء قبل أن نبدأ بربط الباقة.") },
      ]),
    ]),
    page("care", bi("Flower care", "العناية بالورد"), bi("A few minutes every two days keep a bouquet fresh for longer.", "دقائق قليلة كل يومين تُبقي الباقة نضرة مدة أطول."), [
      beside("hadiya-care-cut", "glass-yellow", "start", bi("Cut and change the water", "قصّ السيقان وبدّل الماء"), bi("Every two days, cut the stems at an angle and fill the vase with clean, cool water. No leaves under the water line.", "كل يومين قصّ السيقان بشكل مائل واملأ المزهرية بماء نظيف وبارد، ولا تترك أوراقًا تحت الماء.")),
      { ...beside("hadiya-care-place", "care-window", "end", bi("Mind the place", "اختر المكان"), bi("Away from the sun, the heater and the fruit bowl. A shaded window is a good place for a small pot.", "بعيدًا عن الشمس والمدفأة وصحن الفاكهة. والنافذة المظللة مكان جيد لأصيص صغير.")), bg: BLUSH },
    ]),
    page("journal", bi("Journal", "المدونة"), bi("Notes from the flower table.", "ملاحظات من طاولة الورد."), [
      beside("hadiya-journal-baby", "peony-jug", "start", bi("What to bring for a new baby", "ماذا تهدي لمولود جديد؟"), bi("Pick soft colours and flowers with little scent. Choose ones that come in their own jug, so nobody has to look for a vase.", "اختر ألوانًا هادئة ووردًا خفيف الرائحة. واطلبها في إبريقها، فلا يبحث أحد عن مزهرية.")),
      beside("hadiya-journal-well", "day-well", "end", bi("Flowers for someone unwell", "ورد لمن يتعافى"), bi("Something small and cheerful that fits beside the bed. A plant is a good choice where cut flowers are not allowed.", "شيء صغير ومبهج يتسع له المكان بجانب السرير. والنبتة خيار جيد حيث لا يُسمح بالورد المقطوف."), { button: bi("See the plants", "شاهد النباتات"), link: "products" }),
    ]),
    page("terms", bi("Terms", "الشروط والأحكام"), bi("An order is confirmed once we message you. Prices are shown before you pay, and delivery is added in the cart.\nFlowers follow the seasons, so we may change one for a similar flower of the same value.", "يُعتمد الطلب بعد أن نراسلك. تظهر الأسعار قبل الدفع، ويُضاف التوصيل في السلة.\nالورد يتبع المواسم، وقد نبدّل زهرة بأخرى قريبة منها وبالقيمة نفسها.")),
    page("privacy", bi("Privacy", "سياسة الخصوصية"), bi("We use your name, phone and address to deliver your order, and the recipient's details for that delivery only.\nWe do not sell your details to anyone.", "نستخدم اسمك وهاتفك وعنوانك لتوصيل طلبك، وبيانات المستلم لهذا التوصيل فقط.\nولا نبيع بياناتك لأحد.")),
  ];
}
