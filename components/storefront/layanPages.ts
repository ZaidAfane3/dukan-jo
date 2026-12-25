import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The sub pages of "Layan" (layanTheme.ts): about, contact, the blog and its two articles, questions, sizes and lengths,
   delivery and exchanges. Each is built with the store designer's own elements. They belong to the theme's sample store: on
   a merchant's store a link to one goes to his own page of the same kind, or is left out (see mergeFooter and relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/layan/${f}.jpg`;
const NONE = bi("", "");

/** The id of each page (9320 to 9329 belong to Layan). They are fixed, so the links of the theme can point at them. */
export const layanPageId = { about: 9320, contact: 9321, journal: 9322, fabrics: 9323, care: 9324, faq: 9325, sizes: 9326, delivery: 9327, returns: 9328 } as const;
export type LayanPage = keyof typeof layanPageId;
export const layanLink = (k: LayanPage) => `page:${layanPageId[k]}`;

const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, more?: { button: Bi; link: string }): SectionConfig => ({ id, type: "text", visible: true, settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, ...more } });
const boxes = (id: string, items: [("truck" | "returns" | "gift" | "clock" | "chat" | "shield"), Bi, Bi][]): SectionConfig => ({ id, type: "perks", visible: true, settings: { align: "center", border: "thin", borderColor: "#e5e7eb", cardBg: "#ffffff", items: items.map(([icon, title, desc]) => ({ icon, title, desc })) } });
const post = (image: string, title: Bi, link: string) => ({ image: photo(image), title, text: NONE, button: bi("Read", "اقرئي"), link, variant: "photo" as const, panel: "none" as const, position: "center" as const, buttonStyle: "outline" as const, accent: "#ffffff", titleColor: "#ffffff", titleSize: 32 });

export function layanPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: LayanPage, title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: layanPageId[k], type: k === "returns" ? 1 : 0, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", bi("About us", "من نحن"), bi("Layan makes abayas and modest wear that feel light and look dressed.", "ليان تصنع عبايات وملابس محتشمة خفيفة على الجسم وأنيقة في المظهر."), [
      beside("layan-about-start", "rolls", "end", bi("One table, one abaya", "طاولة واحدة وعباية واحدة"), bi("We began by sewing for the family. Friends asked, then their friends, and the table became a workshop.", "بدأنا نخيط للعائلة. ثم سألت الصديقات، ثم صديقاتهن، فصارت الطاولة مشغلًا.")),
      beside("layan-about-now", "abaya-vine", "start", bi("Still cut by hand", "ما زلنا نقصّ يدويًا"), bi("Each piece is cut in five lengths, so it falls where it should. We check every seam before it is folded.", "نقصّ كل قطعة بخمسة أطوال لتنسدل كما يجب، ونراجع كل درزة قبل طيّها."), { button: bi("See the abayas", "شاهدي العبايات"), link: "products" }),
    ]),
    page("contact", bi("Contact us", "تواصل معنا"), bi("Ask us about a length, a fabric or your order.", "اسألينا عن طول أو قماش أو عن طلبك."), [
      boxes("layan-contact-points", [["chat", bi("Lengths and sizes", "الأطوال والمقاسات"), bi("Tell us your height and we suggest one", "أخبرينا بطولك ونقترح عليك")], ["clock", bi("Every day but Friday", "كل يوم ما عدا الجمعة"), bi("From 10 am to 8 pm", "من ١٠ صباحًا حتى ٨ مساءً")], ["gift", bi("Gifts", "الهدايا"), bi("We wrap it and add your note", "نغلّفها ونضيف بطاقتك")]]),
      { id: "layan-contact-form", type: "contact", visible: true, settings: { title: bi("Send us a message", "أرسلي لنا رسالة"), text: NONE, button: bi("Send", "إرسال"), thanks: bi("Thank you. We will write back soon.", "شكرًا لك. سنرد عليك قريبًا."), phone: true } },
    ]),
    page("journal", bi("Blog", "المدونة"), bi("Short reads about cloth, lengths and care.", "قراءات قصيرة عن القماش والأطوال والعناية."), [
      { id: "layan-journal-list", type: "banners", visible: true, settings: { height: "normal", items: [post("fabric-silk", bi("Four fabrics and when to wear them", "أربعة أقمشة ومتى تلبسينها"), layanLink("fabrics")), post("fabric-crepe", bi("How to keep black looking black", "كيف يبقى الأسود أسود"), layanLink("care"))] } },
    ]),
    page("fabrics", bi("Four fabrics and when to wear them", "أربعة أقمشة ومتى تلبسينها"), bi("The same cut feels different in every cloth. This is how we choose.", "القصّة نفسها يختلف شعورها مع كل قماش. هكذا نختار."), [
      beside("layan-fabrics-crepe", "fabric-crepe", "start", bi("Crepe", "الكريب"), bi("Matte, with weight that keeps its fall. For work and for every day.", "مطفأ وله ثقل يحفظ انسداله. للدوام ولكل يوم.")),
      beside("layan-fabrics-linen", "fabric-linen", "end", bi("Linen", "الكتان"), bi("It breathes, and it softens with every wash. For summer and for travel.", "يتنفس ويزداد نعومة مع كل غسلة. للصيف والسفر.")),
      beside("layan-fabrics-silk", "fabric-silk", "start", bi("Silk touch", "الحرير الناعم"), bi("Smooth, with a soft shine. For evenings and visits.", "أملس بلمعة خفيفة. للسهرات والزيارات.")),
      beside("layan-fabrics-wool", "fabric-wool", "end", bi("Wool", "الصوف"), bi("Warm without bulk. Wear it as a coat.", "دافئ من دون سماكة. البسيه كمعطف."), { button: bi("Shop now", "تسوّقي الآن"), link: "products" }),
    ]),
    page("care", bi("How to keep black looking black", "كيف يبقى الأسود أسود"), bi("Wash it inside out in cold water, with dark clothes only.\nLet it dry in the shade. Sun turns black to brown.\nIron it from the inside, on low heat.", "اغسليه مقلوبًا بماء بارد ومع الملابس الداكنة فقط.\nانشريه في الظل، فالشمس تحوّل الأسود إلى بني.\nاكويه من الداخل على حرارة منخفضة."), [
      beside("layan-care-photo", "abaya-daily", "end", bi("Hang it, do not fold it", "علّقيها ولا تطويها"), bi("A wide hanger keeps the shoulders in shape and saves you the iron.", "العلّاقة العريضة تحفظ شكل الكتف وتغنيك عن المكواة.")),
    ]),
    page("faq", bi("Questions", "الأسئلة الشائعة"), bi("What we are asked most.", "أكثر ما نُسأل عنه."), [
      {
        id: "layan-faq-rows",
        type: "faq",
        visible: true,
        settings: {
          title: NONE,
          firstOpen: true,
          items: [
            { q: bi("Which length should I take?", "أي طول أختار؟"), a: bi("Measure from the top of the shoulder to where you want the hem. 142 cm is length 56.", "قيسي من أعلى الكتف حتى المكان الذي تريدين أن ينتهي عنده الطرف. ١٤٢ سم هو طول ٥٦.") },
            { q: bi("Does the crepe show through?", "هل يشف الكريب؟"), a: bi("No. We use a dense crepe that needs no lining.", "لا. نستخدم كريبًا كثيفًا لا يحتاج إلى بطانة.") },
            { q: bi("When does my order arrive?", "متى يصل طلبي؟"), a: bi("1 to 2 working days in Amman, 2 to 4 in the other cities.", "من يوم إلى يومي عمل في عمّان، ومن يومين إلى أربعة في باقي المدن.") },
            { q: bi("Can I pay in cash?", "هل يمكنني الدفع نقدًا؟"), a: bi("Yes, when the order reaches you.", "نعم، عند وصول الطلب إليك.") },
          ],
        },
      },
    ]),
    page("sizes", bi("Size and length guide", "دليل المقاسات والأطوال"), bi("Abaya lengths, from the top of the shoulder to the hem:\n52: 132 cm\n54: 137 cm\n56: 142 cm\n58: 147 cm\n60: 152 cm\n\nDresses and sets, around the chest:\nS: 88 to 92 cm\nM: 94 to 98 cm\nL: 100 to 106 cm\nXL: 108 to 114 cm", "أطوال العبايات، من أعلى الكتف حتى الطرف:\n٥٢: ١٣٢ سم\n٥٤: ١٣٧ سم\n٥٦: ١٤٢ سم\n٥٨: ١٤٧ سم\n٦٠: ١٥٢ سم\n\nالفساتين والأطقم، محيط الصدر:\nS: من ٨٨ إلى ٩٢ سم\nM: من ٩٤ إلى ٩٨ سم\nL: من ١٠٠ إلى ١٠٦ سم\nXL: من ١٠٨ إلى ١١٤ سم"), [
      beside("layan-sizes-photo", "abaya-linen", "end", bi("Measure one you love", "قيسي عباية تحبينها"), bi("Lay it flat and measure from the shoulder seam down. If you are between two lengths, take the longer with heels and the shorter with flats.", "افرديها وقيسي من درزة الكتف حتى الأسفل. إن كنت بين طولين فخذي الأطول مع الكعب والأقصر مع الحذاء المسطح."), { button: bi("Ask us", "اسألينا"), link: layanLink("contact") }),
    ]),
    page("delivery", bi("Delivery", "التوصيل"), bi("We pack your order within one working day. It reaches Amman in 1 to 2 working days, and the other cities in 2 to 4.", "نجهّز طلبك خلال يوم عمل واحد. يصل إلى عمّان خلال يوم إلى يومي عمل، وإلى باقي المدن خلال يومين إلى أربعة."), [
      boxes("layan-delivery-steps", [["clock", bi("Packed in a day", "تجهيز في يوم"), bi("Ironed, folded and wrapped", "نكويها ونطويها ونغلّفها")], ["truck", bi("On its way", "في الطريق"), bi("The driver calls before arriving", "يتصل السائق قبل وصوله")], ["shield", bi("Try it at home", "جرّبيها في البيت"), bi("Keep the tags on until you decide", "اتركي البطاقات حتى تقرري")]]),
      beside("layan-delivery-photo", "abaya-wool", "end", bi("Wrapped by hand", "نغلّفها يدويًا"), bi("Your piece comes in a cloth bag you can keep it in.", "تصلك القطعة في كيس من القماش يمكنك حفظها فيه."), { button: bi("Ask about an order", "اسألي عن طلب"), link: layanLink("contact") }),
    ]),
    page("returns", bi("Exchanges", "الاستبدال"), bi("Exchange an unworn piece with its tags within 14 days of receiving it. Send us your order number and the length or size you want.", "استبدلي القطعة غير الملبوسة مع بطاقاتها خلال ١٤ يومًا من استلامها. أرسلي لنا رقم طلبك والطول أو المقاس الذي تريدينه."), [
      beside("layan-returns-photo", "look-day", "end", bi("The wrong length?", "الطول غير مناسب؟"), bi("It is the most common reason, and the easiest to fix.", "هذا أكثر الأسباب شيوعًا وأسهلها حلًا."), { button: bi("Ask for an exchange", "اطلبي استبدالًا"), link: layanLink("contact") }),
    ]),
  ];
}
