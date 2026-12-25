import type { InfoPage } from "../InfoPages";
import type { Bi, FaqRow, SectionConfig } from "./config";

/* The sub pages of "Safra" (see safraTheme.ts): about, contact, questions, how to book, changes and refunds, what to pack, and the
   journal with its two articles. Each is built with the store designer's own elements. They belong to the theme's sample shop: on
   a merchant's store a link to one goes to his own page of the same kind, or is left out (see mergeFooter and relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/safra/${f}.jpg`;
const NONE = bi("", "");

/** The id of each page (9450 to 9459 belong to Safra). They are fixed, so the links of the theme can point at them. */
export const safraPageId = { about: 9450, contact: 9451, faq: 9452, booking: 9453, changes: 9454, packing: 9455, journal: 9456, when: 9457, stars: 9458 } as const;
export type SafraPage = keyof typeof safraPageId;
export const safraLink = (k: SafraPage) => `page:${safraPageId[k]}`;

/** The sample shop's questions: the home page shows the first four */
export const safraFaq: FaqRow[] = [
  { q: bi("How can I pay?", "ما طرق الدفع المتاحة؟"), a: bi("In cash at our desk, or online when you book. You can pay in two parts: half when you book and half a week before you travel.", "نقدًا في مكتبنا أو عبر الموقع عند الحجز. ويمكنك الدفع على دفعتين: نصف المبلغ عند الحجز والنصف الآخر قبل السفر بأسبوع.") },
  { q: bi("Is there a price for a large group?", "هل يوجد سعر خاص للمجموعات الكبيرة؟"), a: bi("Yes, from ten people. Write to us with the date and the number, and we send you a price.", "نعم، ابتداءً من عشرة أشخاص. اكتب لنا الموعد والعدد ونرسل لك السعر.") },
  { q: bi("Do you plan trips on request?", "هل ترتّبون رحلات حسب الطلب؟"), a: bi("Yes. Tell us where, when and how you like to travel. The first plan takes two working days.", "نعم. أخبرنا إلى أين ومتى وكيف تحب أن تسافر. نجهّز الخطة الأولى خلال يومي عمل.") },
  { q: bi("Can I change or cancel my booking?", "هل يمكن تعديل الحجز أو إلغاؤه؟"), a: bi("You can change the date once for free, up to a week before the trip. The page about changes and refunds has the rest.", "يمكنك تغيير الموعد مرة واحدة مجانًا حتى أسبوع قبل الرحلة. وتجد الباقي في صفحة التعديل والاسترجاع.") },
  { q: bi("Do I need a visa?", "هل أحتاج إلى تأشيرة؟"), a: bi("It depends on the country and your passport. Ask us before you book, and we tell you what is needed.", "يعتمد ذلك على البلد وعلى جواز سفرك. اسألنا قبل الحجز ونخبرك بالمطلوب.") },
];

/** Words beside a picture */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, more?: { button: Bi; link: string }): SectionConfig => ({ id, type: "text", visible: true, settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, sizes: { title: 28 }, ...more } });
/** The green boxes of the home page, with an icon, a title and a line */
const boxes = (id: string, items: Extract<SectionConfig, { type: "perks" }>["settings"]["items"]): SectionConfig => ({ id, type: "perks", visible: true, settings: { align: "center", cardBg: "#4b6d63", border: "none", items } });
const trips = { button: bi("See the trips", "شاهد الرحلات"), link: "products" };

export function safraPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: SafraPage, title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: safraPageId[k], type: k === "changes" ? 1 : 0, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", bi("About us", "من نحن"), bi("A small travel shop in Amman. We plan trips in Jordan and abroad, find places to stay, and help with the small things around them.", "متجر سفر صغير في عمّان. نرتّب رحلات داخل الأردن وخارجه، ونجد مكان الإقامة، ونساعد في التفاصيل الصغيرة حولها."), [
      boxes("safra-about-points", [
        { icon: "image", image: "/demo/safra/time-bag.png", title: bi("Small groups", "مجموعات صغيرة"), desc: bi("14 people at most", "١٤ شخصًا على الأكثر") },
        { icon: "image", image: "/demo/safra/time-chat.png", title: bi("One number", "رقم واحد"), desc: bi("From booking until you are home", "من الحجز حتى عودتك") },
        { icon: "image", image: "/demo/safra/time-desk.png", title: bi("Time to rest", "وقت للراحة"), desc: bi("Never more than two stops a day", "لا أكثر من محطتين في اليوم") },
      ]),
      beside("safra-about-start", "still", "start", bi("How we choose a place", "كيف نختار المكان"), bi("One of us goes first. We time the road, sleep in the room and eat where you will eat. Then we decide.", "يذهب أحدنا أولًا. نقيس وقت الطريق وننام في الغرفة ونأكل حيث ستأكل. ثم نقرر."), trips),
    ]),
    page("contact", bi("Contact us", "تواصل معنا"), bi("Ask about a trip, a date or a booking. We answer every day except Friday.", "اسأل عن رحلة أو موعد أو حجز. نرد كل يوم ما عدا الجمعة."), [
      boxes("safra-contact-points", [
        { icon: "image", image: "/demo/safra/time-desk.png", title: bi("Booking desk", "مكتب الحجز"), desc: bi("10 am to 6 pm", "١٠ صباحًا إلى ٦ مساءً") },
        { icon: "image", image: "/demo/safra/time-chat.png", title: bi("Messages", "الرسائل"), desc: bi("9 am to 10 pm", "٩ صباحًا إلى ١٠ مساءً") },
        { icon: "image", image: "/demo/safra/time-bag.png", title: bi("Visas", "قسم التأشيرات"), desc: bi("10 am to 3 pm", "١٠ صباحًا إلى ٣ مساءً") },
      ]),
      { id: "safra-contact-form", type: "contact", visible: true, settings: { title: bi("Write to us", "راسلنا"), text: NONE, button: bi("Send", "إرسال"), thanks: bi("Thank you. We will write back soon.", "شكرًا لك. سنكتب إليك قريبًا."), phone: true } },
    ]),
    page("faq", bi("Questions", "الأسئلة الشائعة"), bi("Short answers to what we are asked most.", "إجابات قصيرة عن أكثر ما نُسأل عنه."), [{ id: "safra-faq-rows", type: "faq", visible: true, settings: { title: NONE, firstOpen: true, items: safraFaq } }]),
    page("booking", bi("How to book", "طريقة الحجز"), bi("Choose the trip and the number of people, then add it to your basket.\nPay in full, or half now and half a week before you travel.\nWe confirm the date within one working day.\nThree days before the trip we send you the meeting point and the packing list.", "اختر الرحلة وعدد الأشخاص ثم أضفها إلى السلة.\nادفع المبلغ كاملًا، أو نصفه الآن ونصفه قبل السفر بأسبوع.\nنؤكد لك الموعد خلال يوم عمل واحد.\nقبل الرحلة بثلاثة أيام نرسل لك نقطة اللقاء وقائمة الأمتعة."), [
      beside("safra-booking-photo", "hand", "end", bi("Not sure which trip?", "محتار بين الرحلات؟"), bi("Tell us how many you are, how many days you have and what you enjoy.", "أخبرنا بعددكم وعدد الأيام وما تحبون."), { button: bi("Write to us", "اكتب لنا"), link: safraLink("contact") }),
    ]),
    page("changes", bi("Changes and refunds", "التعديل والاسترجاع"), bi("Change the date once for free, up to a week before the trip.\nCancel up to 14 days before and we return the full amount.\nBetween 14 and 3 days before, we return half.\nIf we cancel, or the weather does, you choose a new date or a full refund.", "غيّر الموعد مرة واحدة مجانًا حتى أسبوع قبل الرحلة.\nعند الإلغاء قبل ١٤ يومًا أو أكثر نعيد المبلغ كاملًا.\nوبين ١٤ يومًا و٣ أيام نعيد نصفه.\nإن ألغينا نحن الرحلة أو ألغاها الطقس فلك موعد جديد أو المبلغ كاملًا.")),
    page("packing", bi("What to pack", "ماذا تأخذ معك"), bi("One bag you can carry yourself.\nShoes you have already walked in.\nA warm layer: desert nights are cold.\nWater, a hat and sun cream.\nYour medicine, and a copy of your passport.", "حقيبة واحدة تستطيع حملها.\nحذاء مشيت به من قبل.\nقطعة دافئة، فليل الصحراء بارد.\nماء وقبعة وواقي شمس.\nأدويتك ونسخة من جواز سفرك."), [beside("safra-packing-photo", "night", "start", bi("For a camp night", "لليلة التخييم"), bi("Tents, mattresses and blankets are there. Bring a small torch.", "الخيام والفرشات والأغطية جاهزة. أحضر مصباحًا صغيرًا."), trips)]),
    page("journal", bi("Journal", "المدونة"), bi("Short notes before you travel.", "ملاحظات قصيرة قبل السفر."), [
      {
        id: "safra-journal-list",
        type: "tiles",
        visible: true,
        settings: {
          title: NONE,
          columns: 3,
          style: "classic",
          nameLook: "under",
          items: [
            { image: photo("tile-canada"), label: bi("When to see the lakes", "متى تزور البحيرات"), text: bi("Three months, three different trips.", "ثلاثة أشهر وثلاث رحلات مختلفة."), button: bi("Read more", "اقرأ المزيد"), link: safraLink("when") },
            { image: photo("camp"), label: bi("Your first night outdoors", "ليلتك الأولى في الخلاء"), text: bi("What surprises people most.", "أكثر ما يفاجئ الناس."), button: bi("Read more", "اقرأ المزيد"), link: safraLink("stars") },
            { image: photo("forest"), label: bi("What to pack", "ماذا تأخذ معك"), text: bi("A short list that is enough.", "قائمة قصيرة تكفي."), button: bi("Read more", "اقرأ المزيد"), link: safraLink("packing") },
          ],
        },
      },
    ]),
    page("when", bi("When to see the lakes", "متى تزور البحيرات"), bi("June: the snow is still on the peaks and the paths are quiet.\nJuly and August: warm days and full hotels, so book early.\nSeptember: clear air, cool nights and the first yellow leaves.", "حزيران: الثلج ما زال على القمم والطرق هادئة.\nتموز وآب: أيام دافئة وفنادق ممتلئة، فاحجز مبكرًا.\nأيلول: هواء صافٍ وليالٍ باردة وأول الأوراق الصفراء."), [beside("safra-when-photo", "lake", "start", bi("Go early in the day", "اذهب باكرًا"), bi("The water is still before 9 am, and so is the car park.", "الماء ساكن قبل التاسعة صباحًا، والموقف فارغ."), trips)]),
    page("stars", bi("Your first night outdoors", "ليلتك الأولى في الخلاء"), bi("It gets cold fast after sunset.\nIt is never fully silent, and that is the nice part.\nPut the phone away for ten minutes, and you will see twice as many stars.", "يبرد الجو سريعًا بعد الغروب.\nلا يكون الصمت تامًا أبدًا، وهذا أجمل ما فيه.\nأبعد الهاتف عشر دقائق وسترى ضعف عدد النجوم."), [beside("safra-stars-photo", "night", "end", bi("Leave the place as it was", "اترك المكان كما كان"), bi("What we bring with us goes back with us.", "ما نحمله معنا يعود معنا."), trips)]),
  ];
}
