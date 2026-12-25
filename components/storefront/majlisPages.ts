import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The sub pages of "Majlis": our story, contact, questions, the journal with its three articles, rooms, delivery and returns.
   Each is built with the store designer's own elements. They belong to the theme's sample store: on a merchant's store a link
   to one goes to his own page of the same kind, or is left out (see mergeFooter and relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/majlis/${f}.jpg`;
const NONE = bi("", "");

/** The id of each page (9230 to 9239 belong to Majlis). They are fixed, so the links of the theme can point at them. */
export const majlisPageId = { care: 9230, about: 9231, contact: 9232, faq: 9233, journal: 9234, wood: 9235, corner: 9236, rooms: 9237, delivery: 9238, returns: 9239 } as const;
export type MajlisPage = keyof typeof majlisPageId;
export const majlisLink = (k: MajlisPage) => `page:${majlisPageId[k]}`;

/* a picture on one side, the words and maybe a button on the other */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, more?: { button: Bi; link: string }): SectionConfig => ({
  id: `majlis-${id}`,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, sizes: { title: 32 }, ...more },
});
/* words only, in the middle of the page */
const words = (id: string, title: Bi, body: Bi): SectionConfig => ({ id: `majlis-${id}`, type: "text", visible: true, settings: { title, body, align: "center", tint: false } });

export function majlisPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: MajlisPage, title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: majlisPageId[k], type: k === "returns" ? 1 : 0, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", bi("About us", "من نحن"), bi("We make and choose furniture for the rooms people use every day: sofas, tables, beds and lamps.", "نصنع ونختار الأثاث للغرف التي يستعملها الناس كل يوم: كنب وطاولات وأسرّة ومصابيح."), [
      beside("about-make", "story", "start", bi("How we choose", "كيف نختار"), bi("Solid frames, firm cushions and fabrics you can wash. We sit on every seat before we sell it.", "هياكل متينة ووسائد ثابتة وأقمشة قابلة للغسل. ونجلس على كل مقعد قبل أن نبيعه."), { button: bi("Shop now", "تسوّق الآن"), link: "products" }),
      beside("about-room", "showroom", "end", bi("The showroom", "المعرض"), bi("It is set up like a home. Sit down, have a coffee and take your time.", "مرتّب كأنه بيت. اجلس واشرب قهوتك وخذ وقتك.")),
    ]),
    page("contact", bi("Contact us", "تواصل معنا"), bi("Ask about a piece, an order or a size. We answer every day from 10 am to 8 pm.", "اسأل عن قطعة أو طلب أو مقاس. نرد يوميًا من ١٠ صباحًا حتى ٨ مساءً."), [
      { id: "majlis-contact-form", type: "contact", visible: true, settings: { title: bi("Send us a message", "أرسل لنا رسالة"), text: NONE, button: bi("Send", "إرسال"), thanks: bi("Thank you. We will get back to you soon.", "شكرًا لك. سنرد عليك قريبًا."), phone: true } },
      words("contact-room", bi("The showroom", "المعرض"), bi("Amman, Saturday to Thursday, 10 am to 8 pm.", "عمّان، من السبت إلى الخميس، من ١٠ صباحًا حتى ٨ مساءً.")),
    ]),
    page("faq", bi("Questions", "الأسئلة الشائعة"), bi("What people ask before they choose a piece.", "ما يسأل عنه الناس قبل اختيار قطعة."), [
      {
        id: "majlis-faq-orders",
        type: "faq",
        visible: true,
        settings: {
          title: bi("Orders and payment", "الطلب والدفع"),
          firstOpen: true,
          items: [
            { q: bi("How do I know it will fit?", "كيف أعرف أن القطعة تناسب المكان؟"), a: bi("Every product page lists its measurements. Mark them on the floor with tape first, and leave 70 cm to walk around.", "تجد القياسات في صفحة كل منتج. حدّدها على الأرض بشريط لاصق أولًا، واترك ٧٠ سم للمرور.") },
            { q: bi("Can I choose another fabric?", "هل يمكنني اختيار قماش آخر؟"), a: bi("Yes, for sofas and armchairs. Contact us before you order.", "نعم، للكنب والكراسي المنجّدة. تواصل معنا قبل الطلب.") },
            { q: bi("How can I pay?", "كيف يمكنني الدفع؟"), a: bi("The ways to pay are shown at checkout.", "تظهر طرق الدفع عند إتمام الطلب.") },
          ],
        },
      },
      {
        id: "majlis-faq-after",
        type: "faq",
        visible: true,
        settings: {
          title: bi("Delivery and care", "التوصيل والعناية"),
          items: [
            { q: bi("Do you put the furniture together?", "هل تركّبون الأثاث؟"), a: bi("Yes. We put everything together when we deliver.", "نعم، نركّب كل شيء عند التوصيل.") },
            { q: bi("How do I clean the fabric?", "كيف أنظّف القماش؟"), a: bi("Vacuum it weekly, and lift a spill with a dry cloth before it sinks in.", "نظّفه بالمكنسة أسبوعيًا، وامسح أي انسكاب بقطعة جافة قبل أن يتشرّبه.") },
          ],
        },
      },
    ]),
    page("journal", bi("Journal", "المدوّنة"), bi("Short reads about rooms and furniture.", "قراءات قصيرة عن الغرف والأثاث."), [
      {
        id: "majlis-journal-list",
        type: "tiles",
        visible: true,
        settings: {
          title: NONE,
          columns: 3,
          style: "classic",
          nameLook: "under",
          items: [
            { image: photo("craft"), label: bi("How to read a piece of wood", "كيف تقرأ قطعة خشب"), text: bi("Grain, weight and the sound it makes.", "العروق والوزن والصوت."), button: bi("Read more", "اقرأ المزيد"), link: majlisLink("wood") },
            { image: photo("corner"), label: bi("A reading corner in two metres", "ركن قراءة في مترين"), text: bi("A chair, a lamp and somewhere for the cup.", "كرسي ومصباح ومكان للفنجان."), button: bi("Read more", "اقرأ المزيد"), link: majlisLink("corner") },
            { image: photo("leather"), label: bi("Looking after leather", "العناية بالجلد"), text: bi("A soft cloth and a little patience.", "قطعة قماش ناعمة وقليل من الصبر."), button: bi("Read more", "اقرأ المزيد"), link: majlisLink("care") },
          ],
        },
      },
    ]),
    page("wood", bi("How to read a piece of wood", "كيف تقرأ قطعة خشب"), bi("You can learn a lot about a table before you ask its price.", "يمكنك أن تعرف الكثير عن الطاولة قبل أن تسأل عن سعرها."), [
      beside("wood-grain", "craft", "start", bi("Follow the grain", "تتبّع العروق"), bi("On solid wood the lines run over the edge and down the side. If they stop at the edge, you are looking at a thin layer glued on top.", "في الخشب الصلب تمتد العروق فوق الحافة وتنزل على الجانب. فإن توقفت عندها فأنت أمام قشرة رقيقة ملصوقة.")),
      words("wood-weight", bi("Lift one corner", "ارفع زاوية واحدة"), bi("A good frame rises in one piece, without a creak. Then look underneath: the parts nobody sees tell you how it was made.", "الهيكل الجيد يرتفع كقطعة واحدة بلا صرير. ثم انظر من الأسفل: ما لا يراه أحد يخبرك كيف صُنع.")),
      words("wood-care", bi("Give it a little oil", "امنحه قليلًا من الزيت"), bi("Twice a year is enough. Wipe it on, wait a quarter of an hour and wipe it off.", "مرتان في السنة تكفيان. امسح به السطح وانتظر ربع ساعة ثم جفّفه.")),
    ]),
    page("corner", bi("A reading corner in two metres", "ركن قراءة في مترين"), bi("You do not need a spare room to have a place of your own.", "لا تحتاج إلى غرفة إضافية ليكون لك مكانك الخاص."), [
      beside("corner-light", "corner", "end", bi("Start with the light", "ابدأ بالضوء"), bi("Put the chair beside a window, turned a little toward the room. In the evening, a lamp behind your shoulder does the same work.", "ضع الكرسي بجانب نافذة، مائلًا قليلًا نحو الغرفة. وفي المساء يقوم مصباح خلف كتفك بالمهمة نفسها.")),
      words("corner-table", bi("Then somewhere for the cup", "ثم مكان للفنجان"), bi("A stool or a small table at the height of the armrest. That is all: a corner fails when it is too full.", "كرسي صغير أو طاولة بارتفاع مسند الذراع. هذا كل شيء: يفشل الركن حين يمتلئ.")),
    ]),
    page("care", bi("Looking after leather", "العناية بالجلد"), bi("Good leather gets better with use, as long as it does not dry out.", "الجلد الجيد يتحسّن مع الاستعمال، بشرط ألا يجف."), [
      beside("care-dust", "leather", "start", bi("Dust it first", "أزل الغبار أولًا"), bi("Once a week, wipe it with a dry, soft cloth. Dust in the folds is what scratches it.", "امسحه مرة في الأسبوع بقطعة ناعمة جافة. فالغبار في الثنيات هو ما يخدشه.")),
      words("care-sun", bi("Keep it away from the heater", "أبعده عن المدفأة"), bi("Heat and strong sun dry leather until it cracks. Leave half a metre between them.", "الحرارة والشمس القوية تجففان الجلد حتى يتشقق. اترك بينهما نصف متر.")),
    ]),
    page("rooms", bi("Rooms", "الغرف"), bi("A look at each room and the pieces in it.", "نظرة على كل غرفة والقطع التي فيها."), [
      beside("rooms-living", "room-blue", "start", bi("Living room", "غرفة المعيشة"), bi("Sofas, armchairs and small tables.", "كنب وكراسي بذراعين وطاولات صغيرة.")),
      beside("rooms-bedroom", "cat-bedroom", "end", bi("Bedroom", "غرفة النوم"), bi("Two quiet colors and one warm light are enough.", "لونان هادئان وضوء دافئ واحد تكفي.")),
      beside("rooms-dining", "six", "start", bi("Dining room", "غرفة السفرة"), bi("Hang the lamp low over the table.", "علّق المصباح منخفضًا فوق الطاولة.")),
      beside("rooms-office", "cat-office", "end", bi("Home office", "المكتب المنزلي"), bi("Set the desk beside a window, not facing it.", "ضع المكتب بجانب النافذة لا في مواجهتها."), { button: bi("Shop now", "تسوّق الآن"), link: "products" }),
    ]),
    page("delivery", bi("Delivery", "التوصيل"), bi("Small pieces arrive in 2 to 4 working days. For sofas and tables we call you to agree on a day.\nWe carry each piece to its room, put it together and take the packaging with us.", "تصل القطع الصغيرة خلال ٢ إلى ٤ أيام عمل. أما الكنب والطاولات فنتصل بك لنتفق على يوم.\nنحمل كل قطعة إلى غرفتها ونركّبها ونأخذ التغليف معنا.")),
    page("returns", bi("Returns", "الإرجاع"), bi("If a piece does not suit your room, tell us within 7 days of receiving it. It must be unused and in its original state.\nPieces made to your measurements cannot be returned.", "إن لم تناسب القطعة غرفتك فأخبرنا خلال ٧ أيام من استلامها، على أن تكون غير مستعملة وبحالتها الأصلية.\nلا يمكن إرجاع القطع المصنوعة بقياسات خاصة.")),
  ];
}
