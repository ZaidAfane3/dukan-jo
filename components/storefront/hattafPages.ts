import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The info pages of "Hattaf", a football shirt and fan store: about, contact, questions, delivery, exchanges, the size guide,
   names and numbers, washing, the journal with one story. Each is built with the store designer's own elements. They open in
   the theme's preview; on a merchant's store a link to one goes to his own page of the same kind, or is left out (see
   mergeFooter and relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const NONE = bi("", "");
const photo = (f: string) => `/demo/hattaf/${f}.jpg`;

/** The id of each page (9290 to 9299 belong to Hattaf). They are fixed, so the links of the theme can point at them. */
export const hattafPageId = { about: 9290, contact: 9291, faq: 9292, delivery: 9293, returns: 9294, sizes: 9295, printing: 9296, care: 9297, journal: 9298, twelfth: 9299 } as const;
export type HattafPage = keyof typeof hattafPageId;
export const hattafLink = (k: HattafPage) => `page:${hattafPageId[k]}`;

/** A picture on one side, words and maybe a button on the other */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, button?: Bi, link?: string): SectionConfig => ({
  id: `hattaf-${id}`,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, ...(button && link ? { button, link } : {}) },
});
const rows = (id: string, title: Bi, items: [Bi, Bi][], firstOpen = false): SectionConfig => ({ id: `hattaf-${id}`, type: "faq", visible: true, settings: { title, firstOpen, items: items.map(([q, a]) => ({ q, a })) } });
const shelf = (id: string, title: Bi, productIds: number[]): SectionConfig => ({ id: `hattaf-${id}`, type: "collection", visible: true, settings: { title, productIds, count: 3, columns: 3, phoneColumns: 2, link: "products" } });

export function hattafPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: HattafPage, type: InfoPage["type"], title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: hattafPageId[k], type, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", 0, bi("ABOUT US", "من نحن"), bi("Hattaf means the one who starts the chant. We sell shirts, scarves and balls for the people who sing until the last minute, and for the ones who play after school.", "هتّاف هو من يبدأ الهتاف. نبيع القمصان والأوشحة والكرات لمن يغنّي حتى آخر دقيقة، ولمن يلعب بعد المدرسة."), [
      beside("about-kits", "fans", "start", bi("OUR OWN KITS", "أطقم من تصميمنا"), bi("Every shirt here is our own design. They carry no club badge, so anyone in the stand can wear one.", "كل قميص هنا من تصميمنا. لا يحمل شعار أي نادٍ، فيلبسه أي شخص في المدرج.")),
      beside("about-press", "press", "end", bi("PRINTED IN THE SHOP", "الطباعة في المتجر"), bi("Your name and number are pressed here, one shirt at a time, and checked before the shirt is folded.", "نطبع اسمك ورقمك هنا، قميصًا بعد قميص، ونفحص الطباعة قبل طيّ القميص."), bi("Names and numbers", "الأسماء والأرقام"), hattafLink("printing")),
      beside("about-room", "cover", "start", bi("COME AND TRY ONE ON", "تعال وجرّب"), bi("There is a mirror, a bench and usually an argument about last night's match.", "عندنا مرآة ومقعد، وغالبًا نقاش حول مباراة أمس."), bi("Contact us", "تواصل معنا"), hattafLink("contact")),
    ]),
    page("contact", 0, bi("CONTACT", "تواصل معنا"), bi("We answer from 10:00 to 22:00, and a little slower while a match is on.", "نرد من 10:00 حتى 22:00، وأبطأ قليلًا وقت المباريات."), [
      { id: "hattaf-contact-form", type: "contact", visible: true, settings: { title: bi("WRITE TO US", "اكتب لنا"), text: NONE, button: bi("Send", "إرسال"), thanks: bi("Got it. We will write back today.", "وصلتنا رسالتك. نرد عليك اليوم."), phone: true } },
      rows("contact-rows", bi("MAYBE IT IS HERE", "ربما الجواب هنا"), [
        [bi("Where is my order?", "أين طلبي؟"), bi("Send us the order number and we check it with the driver.", "أرسل رقم الطلب ونتأكد مع السائق.")],
        [bi("Do you make shirts for a team?", "هل تجهّزون قمصانًا لفريق؟"), bi("Yes, from 7 shirts up. Tell us the sizes, the names and the day you need them.", "نعم، ابتداءً من ٧ قمصان. أخبرنا بالمقاسات والأسماء واليوم الذي تحتاجها فيه.")],
      ]),
    ]),
    page("faq", 0, bi("QUESTIONS", "الأسئلة الشائعة"), bi("What people ask before they buy.", "ما يسأله الناس قبل الشراء."), [
      rows("faq-rows", NONE, [
        [bi("Do the shirts run big or small?", "هل القمصان واسعة أم ضيقة؟"), bi("True to size, with a little room. Our size guide has the centimeters.", "المقاس مطابق مع مساحة بسيطة. تجد السنتيمترات في دليل المقاسات.")],
        [bi("Can I add my name and number?", "هل يمكنني إضافة اسمي ورقمي؟"), bi("Yes, on every shirt except the retro ones. It adds one day.", "نعم، على كل القمصان ما عدا الكلاسيكية، ويضيف ذلك يومًا واحدًا.")],
        [bi("Are these official club shirts?", "هل هذه قمصان أندية رسمية؟"), bi("No. They are our own designs and carry no club badge.", "لا. هي من تصميمنا ولا تحمل شعار أي نادٍ.")],
        [bi("Which ball should I buy?", "أي كرة أشتري؟"), bi("The match ball for grass, the street ball for asphalt and concrete. Both are size 5.", "كرة المباراة للعشب، وكرة الشارع للأسفلت والباطون. كلتاهما مقاس ٥.")],
      ], true),
    ]),
    page("delivery", 0, bi("DELIVERY", "التوصيل"), bi("Order before 14:00 and it leaves the same day.\nAmman: 1 working day. Other cities: 2 to 3 working days.\nA shirt with a name or number takes one day more.", "اطلب قبل 14:00 ويخرج طلبك في اليوم نفسه.\nعمّان: يوم عمل واحد. باقي المدن: من يومين إلى ثلاثة أيام عمل.\nالقميص الذي عليه اسم أو رقم يحتاج يومًا إضافيًا."), [
      beside("delivery-pack", "pack", "start", bi("WHAT ARRIVES", "ماذا يصلك"), bi("The shirt folded flat in a plain box, with a note of the size. Try it on before the match, not during it.", "القميص مطويًا في علبة بسيطة، ومعه ورقة بالمقاس. جرّبه قبل المباراة لا خلالها.")),
    ]),
    page("returns", 1, bi("EXCHANGES AND RETURNS", "الاستبدال والإرجاع"), bi("Wrong size? You have 14 days to exchange a shirt that was not worn or washed, with its tag on.\nIf something arrives faulty, tell us within 3 days and we replace it at no cost.\nA shirt printed with your name can only come back if we made the mistake.", "المقاس غير مناسب؟ أمامك ١٤ يومًا لاستبدال قميص لم يُلبس ولم يُغسل وعليه بطاقته.\nإذا وصل فيه عيب فأخبرنا خلال ٣ أيام ونستبدله دون تكلفة.\nالقميص المطبوع باسمك لا يُعاد إلا إذا كان الخطأ منّا.")),
    page("sizes", 0, bi("SIZE GUIDE", "دليل المقاسات"), bi("Lay a shirt you like flat on a table and measure it. Then compare.", "افرد قميصًا يناسبك على الطاولة وقِسه، ثم قارن."), [
      beside("sizes-how", "measure", "start", bi("HOW TO MEASURE", "كيف تقيس"), bi("A: across the chest, just under the sleeves.\nB: from the shoulder down to the hem.\nC: from the shoulder seam to the cuff.", "A: عرض الصدر، تحت الأكمام مباشرة.\nB: من الكتف إلى الطرف السفلي.\nC: من خياطة الكتف إلى نهاية الكم.")),
      rows("sizes-rows", bi("THE CENTIMETERS", "بالسنتيمتر"), [
        [bi("Adults", "الكبار"), bi("S: chest 50, length 69\nM: chest 53, length 71\nL: chest 56, length 73\nXL: chest 59, length 75\n2XL: chest 62, length 77", "S: الصدر 50، الطول 69\nM: الصدر 53، الطول 71\nL: الصدر 56، الطول 73\nXL: الصدر 59، الطول 75\n2XL: الصدر 62، الطول 77")],
        [bi("Kids, by age", "الأطفال، حسب العمر"), bi("4-5: chest 35, length 46\n6-7: chest 38, length 50\n8-9: chest 41, length 55\n10-11: chest 44, length 60", "4-5: الصدر 35، الطول 46\n6-7: الصدر 38، الطول 50\n8-9: الصدر 41، الطول 55\n10-11: الصدر 44، الطول 60")],
        [bi("Between two sizes?", "بين مقاسين؟"), bi("Take the bigger one if you will wear it over a hoodie in winter.", "خذ الأكبر إذا كنت ستلبسه فوق سترة في الشتاء.")],
      ], true),
    ]),
    page("printing", 0, bi("NAMES AND NUMBERS", "الأسماء والأرقام"), bi("Any name up to 12 letters and any number from 0 to 99, pressed on the back.", "أي اسم حتى ١٢ حرفًا وأي رقم من 0 إلى 99، يُطبع على الظهر."), [
      beside("printing-styles", "numbers", "end", bi("ONE COLOR FOR EACH SHIRT", "لون لكل قميص"), bi("Cream on green, green on cream, gold on night. We pick the color that can be read from the far stand.", "كريمي على الأخضر، وأخضر على الكريمي، وذهبي على الليلي. نختار اللون الذي يُقرأ من المدرج البعيد.")),
      rows("printing-rows", bi("HOW TO ORDER IT", "كيف تطلبها"), [
        [bi("1. Choose the shirt and the size", "١. اختر القميص والمقاس"), bi("Printing is for the home, away, third, keeper and kids shirts.", "الطباعة لقمصان الأرض والضيف والقميص الثالث والحارس والأطفال.")],
        [bi("2. Write it in the order note", "٢. اكتبها في ملاحظة الطلب"), bi("The name exactly as you want it, in Arabic or English, then the number.", "الاسم كما تريده تمامًا، بالعربية أو الإنجليزية، ثم الرقم.")],
        [bi("3. We confirm before we press", "٣. نؤكد قبل الطباعة"), bi("We send you the spelling. Nothing is printed until you say yes.", "نرسل لك الاسم مكتوبًا، ولا نطبع حتى توافق.")],
      ], true),
      shelf("printing-shirts", bi("SHIRTS YOU CAN PRINT ON", "قمصان يمكن الطباعة عليها"), [-1, -2, -3]),
    ]),
    page("care", 0, bi("WASHING A SHIRT", "غسل القميص"), bi("Inside out, in cold water, with nothing rough beside it. Hang it to dry away from the sun.\nNever iron the number. If it creases, iron the inside on low heat.\nWash a scarf by hand and dry it flat, or it grows.", "اقلبه على ظهره واغسله بماء بارد دون قطع خشنة معه، ثم علّقه بعيدًا عن الشمس.\nلا تكوِ الرقم أبدًا. إذا تجعّد فاكوِ القميص من الداخل بحرارة منخفضة.\nاغسل الوشاح باليد وجفّفه مفرودًا، وإلا ازداد طولًا.")),
    page("journal", 0, bi("JOURNAL", "المدونة"), bi("Short reads for the way to the ground.", "قراءات قصيرة في الطريق إلى الملعب."), [
      beside("journal-twelfth", "press", "start", bi("WHY OUR FIRST SHIRT IS NUMBER 12", "لماذا يحمل قميصنا الأول الرقم ١٢"), bi("Eleven people play. This one is for everybody else.", "أحد عشر يلعبون، وهذا للبقية."), bi("Read", "اقرأ"), hattafLink("twelfth")),
      beside("journal-care", "fans", "end", bi("MAKE IT LAST THE SEASON", "ليبقى طوال الموسم"), bi("Cold water, inside out, and never iron the number.", "ماء بارد، والقميص مقلوب، ولا تكوِ الرقم أبدًا."), bi("Read", "اقرأ"), hattafLink("care")),
      beside("journal-size", "measure", "start", bi("THREE MEASUREMENTS, ONE SHIRT THAT FITS", "ثلاثة قياسات لقميص يناسبك"), bi("It takes a minute and a tape.", "دقيقة واحدة وشريط قياس."), bi("Read", "اقرأ"), hattafLink("sizes")),
    ]),
    page("twelfth", 0, bi("WHY OUR FIRST SHIRT IS NUMBER 12", "لماذا يحمل قميصنا الأول الرقم ١٢"), bi("Eleven people walk out of the tunnel. The noise that meets them comes from somebody else.\n\nSo we kept 12 for the stand: for the uncle who lost his voice in the first half, for the girl who knows every song, and for whoever starts the chant when it is two down and raining.\n\nIt is the only shirt we print before anyone asks.", "أحد عشر لاعبًا يخرجون من النفق، لكن الصوت الذي يستقبلهم يأتي من غيرهم.\n\nلذلك تركنا الرقم ١٢ للمدرج: للعم الذي بُحّ صوته في الشوط الأول، وللبنت التي تحفظ كل الأهازيج، ولمن يبدأ الهتاف والفريق متأخر بهدفين والمطر ينزل.\n\nهو القميص الوحيد الذي نطبعه قبل أن يطلبه أحد."), [
      shelf("twelfth-shelf", bi("FOR THE STAND", "للمدرج"), [-1, -13, -14]),
    ]),
  ];
}
