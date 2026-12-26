import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The info pages of "Farha", one for each kind of page a children's store needs: about, contact, questions, delivery,
   exchanges, sizes, washing and care, gift wrapping, a small blog and privacy. Each is built with the store designer's own
   elements. They open in the theme's preview; on a merchant's store a link to one goes to his own page of the same kind, or
   is left out (see mergeFooter and relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });

/** The id of each page (9330 to 9339 belong to Farha). They are fixed, so the links of the theme can point at them. */
export const farhaPageId = { about: 9330, contact: 9331, faq: 9332, delivery: 9333, returns: 9334, sizes: 9335, care: 9336, gifts: 9337, blog: 9338, privacy: 9339 } as const;
export type FarhaPage = keyof typeof farhaPageId;
export const farhaLink = (k: FarhaPage) => `page:${farhaPageId[k]}`;

const NONE = bi("", "");

/** A picture on one side, words and maybe a button on the other */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, button?: Bi, link?: string): SectionConfig => ({
  id,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: `/demo/farha/${image}.jpg`, imageSide: side, ...(button && link ? { button, link } : {}) },
});
const rows = (id: string, title: Bi, items: [Bi, Bi][], firstOpen = false): SectionConfig => ({ id, type: "faq", visible: true, settings: { title, firstOpen, items: items.map(([q, a]) => ({ q, a })) } });

export function farhaPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: FarhaPage, type: InfoPage["type"], title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: farhaPageId[k], type, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", 0, bi("About us", "من نحن"), bi("A family store for children's clothes and toys. We choose what children like to wear and what parents can wash without worry.", "متجر عائلي لملابس الأطفال وألعابهم. نختار ما يحب الأطفال لبسه، وما يغسله الأهل دون قلق."), [
      beside("farha-about-choose", "why-rail", "start", bi("How we choose", "كيف نختار"), bi("Soft cloth, seams that don't itch, and buttons small hands can manage. If a piece fails one of these, we don't sell it.", "قماش ناعم، وخياطة لا تزعج الجلد، وأزرار تقدر عليها الأيدي الصغيرة. وما ينقصه شيء من هذا لا نبيعه.")),
      beside("farha-about-play", "page-puzzle", "end", bi("Toys that stay", "ألعاب تعيش طويلًا"), bi("We like simple toys in wood, tin and foam. They need no batteries and pass from one child to the next.", "نحب الألعاب البسيطة من الخشب والمعدن والإسفنج. لا تحتاج إلى بطاريات، وتنتقل من طفل إلى آخر."), bi("Shop now", "تسوّق الآن"), "products"),
    ]),
    page("contact", 0, bi("Contact us", "تواصل معنا"), bi("We answer from 10:00 to 20:00, every day but Friday. Tell us the child's age and height and we help you pick a size.", "نرد من 10:00 حتى 20:00 كل يوم ما عدا الجمعة. أخبرنا بعمر الطفل وطوله ونساعدك في اختيار المقاس."), [
      { id: "farha-contact-form", type: "contact", visible: true, settings: { title: NONE, text: NONE, button: bi("Send", "إرسال"), thanks: bi("Got it. We will write back soon.", "وصلتنا رسالتك. سنرد عليك قريبًا."), phone: true } },
    ]),
    page("faq", 0, bi("Questions", "الأسئلة الشائعة"), bi("What parents ask us most.", "أكثر ما يسألنا عنه الأهل."), [
      rows("farha-faq-rows", NONE, [
        [bi("My child is between two sizes. Which one?", "طفلي بين مقاسين، أيهما أختار؟"), bi("The bigger one. Children grow into it in a few weeks.", "الأكبر. يكبر الطفل ويناسبه خلال أسابيع.")],
        [bi("Can I exchange the size?", "هل يمكنني تبديل المقاس؟"), bi("Yes, within 14 days, with the tag still on.", "نعم، خلال ١٤ يومًا، والبطاقة ما زالت على القطعة.")],
        [bi("Do you wrap gifts?", "هل تغلّفون الهدايا؟"), bi("Yes. Write \"gift\" in the order's note, with the words you want on the card.", "نعم. اكتب «هدية» في ملاحظة الطلب مع الكلمات التي تريدها على البطاقة.")],
        [bi("From what age is a toy suitable?", "من أي عمر تناسب اللعبة؟"), bi("The age is on each toy's page. Toys with small parts are not for children under three.", "العمر مكتوب في صفحة كل لعبة. والألعاب ذات القطع الصغيرة ليست لمن هم دون الثالثة.")],
      ], true),
    ]),
    page("delivery", 0, bi("Shipping and delivery", "الشحن والتوصيل"), bi("Order before 14:00 and it leaves us the same day.\nAmman: 1 working day. Other cities: 2 to 3 working days.\nWe call before we arrive, never during nap time if you tell us when it is.", "اطلب قبل 14:00 ويخرج طلبك في اليوم نفسه.\nعمّان: يوم عمل واحد. باقي المدن: من يومين إلى ثلاثة أيام عمل.\nنتصل قبل الوصول، وأخبرنا بوقت القيلولة حتى لا نأتي فيه.")),
    page("returns", 1, bi("Exchanges and returns", "سياسة الاستبدال والاسترجاع"), bi("You have 14 days to exchange or return a piece that was not worn, with its tag.\nBaby shoes that were worn and puzzles with a missing piece can't come back.\nIf something arrives damaged, send us a photo within 3 days and we replace it at no cost.", "أمامك ١٤ يومًا لاستبدال أو إرجاع قطعة لم تُلبس، ومعها بطاقتها.\nلا يُعاد حذاء المولود بعد لبسه ولا الأحجية التي تنقصها قطعة.\nإذا وصل شيء تالف فأرسل لنا صورته خلال ٣ أيام ونستبدله دون تكلفة.")),
    page("sizes", 0, bi("Size guide", "دليل المقاسات"), bi("Height tells you more than age. Stand the child against a wall, mark the top of the head and measure.", "الطول أدق من العمر. أوقف الطفل بجانب الحائط، وضع علامة عند أعلى رأسه، ثم قس."), [
      rows("farha-size-rows", NONE, [
        [bi("0 to 6 months", "من الولادة حتى ٦ أشهر"), bi("Height 50 to 68 cm, weight up to 8 kg.", "الطول من ٥٠ إلى ٦٨ سم، والوزن حتى ٨ كغم.")],
        [bi("6 to 24 months", "من ٦ أشهر إلى سنتين"), bi("Height 68 to 88 cm, weight 8 to 12 kg.", "الطول من ٦٨ إلى ٨٨ سم، والوزن من ٨ إلى ١٢ كغم.")],
        [bi("2 to 4 years", "من سنتين إلى ٤ سنوات"), bi("Height 88 to 104 cm.", "الطول من ٨٨ إلى ١٠٤ سم.")],
        [bi("5 to 7 years", "من ٥ إلى ٧ سنوات"), bi("Height 110 to 122 cm.", "الطول من ١١٠ إلى ١٢٢ سم.")],
        [bi("8 to 12 years", "من ٨ إلى ١٢ سنة"), bi("Height 128 to 152 cm.", "الطول من ١٢٨ إلى ١٥٢ سم.")],
      ], true),
      beside("farha-size-foot", "page-sizes", "start", bi("Room to grow", "مساحة ليكبر"), bi("For shirts and trousers, one size up gives a season more. Turned cuffs and hems open as the child grows.", "في القمصان والبناطيل، المقاس الأكبر يعطيك موسمًا إضافيًا. والأطراف المثنية تُفرد كلما كبر الطفل.")),
    ]),
    page("care", 0, bi("Toys and washing", "العناية بالألعاب والملابس"), bi("A few habits that keep things clean and playtime calm.", "عادات بسيطة تحفظ النظافة وتريح وقت اللعب."), [
      beside("farha-care-toys", "page-shelf", "start", bi("Wooden toys", "الألعاب الخشبية"), bi("Wipe them with a damp cloth and let them dry in the air. Don't soak them. Look them over now and then, and put away any toy that has a loose or broken part.", "امسحها بقطعة قماش رطبة واتركها تجف في الهواء، ولا تنقعها في الماء. تفقدها من وقت إلى آخر، وأبعد أي لعبة فيها قطعة مرتخية أو مكسورة.")),
      rows("farha-care-rows", NONE, [
        [bi("Clothes", "الملابس"), bi("Wash at 30 degrees, inside out, with similar colors.", "تُغسل على ٣٠ درجة وهي مقلوبة، مع ألوان متقاربة.")],
        [bi("Foam blocks", "المكعبات الإسفنجية"), bi("Wipe them with a little soap, then dry them standing up.", "امسحها بقليل من الصابون، ثم جففها واقفة.")],
        [bi("Baby cloths", "أقمشة المولود"), bi("Wash them once before the first use, then at 40 degrees.", "اغسلها مرة قبل أول استعمال، ثم على ٤٠ درجة.")],
        [bi("Playing with small parts", "اللعب بالقطع الصغيرة"), bi("Keep small parts away from children under three, and stay close while they play.", "أبعد القطع الصغيرة عمّن هم دون الثالثة، وابقَ قريبًا منهم أثناء اللعب.")],
      ], true),
    ]),
    page("gifts", 0, bi("Gift wrapping", "تغليف الهدايا"), bi("For birthdays, the first day of school and new babies.", "لأعياد الميلاد وأول يوم في المدرسة والمواليد الجدد."), [
      beside("farha-gifts-box", "page-shoes", "start", bi("Wrapped, with a card", "مغلّفة ومعها بطاقة"), bi("Soft shoes and a few cloths make a good first gift. We wrap them in paper with a ribbon and write your words by hand. The price is never inside.", "حذاء ناعم وبعض الأقمشة هدية أولى جميلة. نغلّفها بالورق والشريط ونكتب كلماتك بخط اليد. ولا نضع السعر داخلها أبدًا."), bi("See the gifts", "شاهد الهدايا"), "products"),
    ]),
    page("blog", 0, bi("Blog", "المدونة"), bi("Short reads for busy parents.", "قراءات قصيرة لأهل مشغولين."), [
      beside("farha-blog-puzzle", "page-puzzle", "start", bi("Ten quiet minutes with a puzzle", "عشر دقائق هادئة مع أحجية"), bi("Put the frame away and ask for a cat, a boat or a house. There is no wrong answer, and that is what keeps them sitting.", "أبعد الإطار واطلب قطة أو قاربًا أو بيتًا. لا توجد إجابة خاطئة، وهذا ما يبقيهم جالسين.")),
      beside("farha-blog-toys", "page-toybox", "end", bi("Fewer toys, longer play", "ألعاب أقل، لعب أطول"), bi("Put half the toys away for a month, then swap. Old toys come back as new ones.", "خبّئ نصف الألعاب شهرًا ثم بدّلها. ستعود القديمة كأنها جديدة.")),
      beside("farha-blog-dress", "why-rail", "start", bi("Clothes they can put on alone", "ملابس يلبسها وحده"), bi("Elastic waists, wide necks and big buttons. The morning gets easier for everyone.", "خصر مطاطي وياقات واسعة وأزرار كبيرة. ويصبح الصباح أسهل على الجميع.")),
    ]),
    page("privacy", 2, bi("Privacy", "سياسة الاستخدام والخصوصية"), bi("We ask for your name, phone and address to deliver your order, and for nothing about your child.\nWe don't sell or share your details. The driver sees only what is needed to reach you.\nWrite to us any time to see or delete what we keep.", "نطلب اسمك ورقم هاتفك وعنوانك لتوصيل طلبك، ولا نسأل عن أي معلومات تخص طفلك.\nلا نبيع بياناتك ولا نشاركها. ويرى السائق ما يلزم للوصول إليك فقط.\nراسلنا في أي وقت لتعرف ما نحتفظ به أو لحذفه.")),
  ];
}
