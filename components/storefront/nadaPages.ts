import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The info pages of "Nada", the kinds a bath and body store has: about, contact, questions, delivery, returns, where to find the
   shop, the journal with one article, an ingredients guide and the terms. Each is built with the store designer's own
   elements. They open in the theme's preview; on a merchant's store a link to one goes to his own page of the same kind, or
   is left out (see mergeFooter and relinkPages).
   Nothing here promises a result for skin or lips: the words say what a thing is, how it feels and when to use it. */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/nada/${f}.jpg`;

/** The id of each page (9270 to 9279 belong to Nada). They are fixed, so the links of the theme can point at them. */
export const nadaPageId = { about: 9270, contact: 9271, faq: 9272, delivery: 9273, returns: 9274, ingredients: 9275, journal: 9276, stores: 9277, article: 9278, terms: 9279 } as const;
export type NadaPage = keyof typeof nadaPageId;
export const nadaLink = (k: NadaPage) => `page:${nadaPageId[k]}`;

const NONE = bi("", "");

/** A picture on one side, words and maybe a button on the other */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, button?: Bi, link?: string): SectionConfig => ({
  id,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, ...(button && link ? { button, link } : {}) },
});
const rows = (id: string, title: Bi, items: [Bi, Bi][], firstOpen = false): SectionConfig => ({ id, type: "faq", visible: true, settings: { title, firstOpen, items: items.map(([q, a]) => ({ q, a })) } });
const picks = (id: string, title: Bi, productIds: number[]): SectionConfig => ({ id, type: "collection", visible: true, settings: { title, productIds, count: productIds.length, columns: 4, phoneColumns: 2, arrange: "slide", link: "products" } });

export function nadaPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: NadaPage, type: InfoPage["type"], title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: nadaPageId[k], type, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", 0, bi("About us", "من نحن"), bi("We keep a short shelf of bath bombs, soap and lip balm, and we know everything on it.", "رفّنا قصير: كرات استحمام وصابون ومرطّب شفاه، ونعرف كل ما عليه."), [
      beside("nada-about-shelf", "story-bath", "start", bi("Why so few?", "لماذا القليل؟"), bi("Because the soap you finish is worth more than five you forget. We add something only when it earns its place next to the rest.", "لأن الصابونة التي تنهيها أفضل من خمس تنساها. لا نضيف شيئًا إلا إذا استحق مكانه بجانب البقية.")),
      beside("nada-about-colors", "story-soap", "end", bi("We name things by what you see", "نسمّي الأشياء بما تراه"), bi("The orange soap is orange and the white one has green flecks. No long names, and what is inside is on the page.", "الصابونة البرتقالية برتقالية، والبيضاء فيها نقاط خضراء. لا أسماء طويلة، وما في داخلها مكتوب في الصفحة."), bi("Read the ingredients guide", "اقرأ دليل المكوّنات"), nadaLink("ingredients")),
      beside("nada-about-pack", "soap-plate", "start", bi("Packed by hand", "نغلّفه بأيدينا"), bi("Soap is wrapped in paper, bath bombs are kept dry, and the box closes only when nothing moves inside.", "نلفّ الصابون بالورق ونحفظ كرات الاستحمام جافة، ولا نغلق الصندوق إلا حين لا يتحرك شيء داخله."), bi("Shop now", "تسوّق الآن"), "products"),
    ]),
    page("contact", 0, bi("Contact us", "تواصل معنا"), bi("Not sure which soap or which color? Ask us. We answer from 10:00 to 20:00, every day except Friday.", "محتار بين صابونتين أو لونين؟ اسألنا. نرد من 10:00 حتى 20:00 كل يوم ما عدا الجمعة."), [
      { id: "nada-contact-form", type: "contact", visible: true, settings: { title: bi("Send a message", "أرسل رسالة"), text: NONE, button: bi("Send", "إرسال"), thanks: bi("Thank you, we have it. We will write back soon.", "شكرًا، وصلتنا رسالتك. سنرد عليك قريبًا."), phone: true } },
      rows("nada-contact-rows", bi("Often asked here", "نُسأل عنه كثيرًا"), [
        [bi("What makes a good gift?", "ما المناسب للهدية؟"), bi("One of the sets of three. Tell us the colors they like and we help you pick.", "إحدى المجموعات من ثلاث. أخبرنا بالألوان المفضّلة ونساعدك في الاختيار.")],
        [bi("Where is my order?", "أين طلبي؟"), bi("Send us the order number and we check with the driver.", "أرسل لنا رقم الطلب ونسأل السائق.")],
      ]),
    ]),
    page("faq", 0, bi("Questions", "الأسئلة الشائعة"), bi("Clear answers to what we are asked most, so you can shop with ease.", "إجابات واضحة على أكثر ما نُسأل عنه، لتتسوّق براحة."), [
      rows("nada-faq-orders", bi("Orders", "الطلبات"), [
        [bi("Can I change my order?", "هل يمكنني تعديل طلبي؟"), bi("Yes, until it leaves us. Message us with the order number.", "نعم، قبل أن يخرج من عندنا. راسلنا مع رقم الطلب.")],
        [bi("Can you wrap it as a gift?", "هل تغلّفونه كهدية؟"), bi("Yes. Write it in the order note, with the words you want on the card.", "نعم. اكتب ذلك في ملاحظة الطلب مع الكلمات التي تريدها على البطاقة.")],
      ], true),
      rows("nada-faq-products", bi("Products", "المنتجات"), [
        [bi("How many baths do I get from one?", "لكم حمّام تكفي الواحدة؟"), bi("One. Drop it in whole, once the bath is full.", "لحمّام واحد. أسقطها كاملة بعد أن يمتلئ الحوض.")],
        [bi("Can I try something first?", "هل يمكنني التجربة أولًا؟"), bi("Put a little on the inside of your arm and wait a day. If your skin does not like it, do not use it.", "ضع القليل على باطن ذراعك وانتظر يومًا. إن لم يرتح له جلدك فلا تستعمله.")],
        [bi("How do I keep a soap bar longer?", "كيف تدوم الصابونة أكثر؟"), bi("Let it dry between uses, on a dish that drains. A bar that sits in water goes soft.", "دعها تجف بين كل استعمال وآخر على صحن يصرّف الماء. الصابونة التي تبقى في الماء تلين.")],
        [bi("Are the colors in the pictures exact?", "هل ألوان الصور دقيقة؟"), bi("As close as we can get them. Screens differ a little, so ask us if the color matters.", "أقرب ما استطعنا. تختلف الشاشات قليلًا، فاسألنا إن كان اللون مهمًا لك.")],
      ]),
      { id: "nada-faq-ask", type: "text", visible: true, bg: "#dcf3ff", settings: { title: bi("Still have a question?", "ما زال لديك سؤال؟"), body: bi("Write to us and we answer the same day.", "اكتب لنا ونرد عليك في اليوم نفسه."), align: "center", tint: false, button: bi("Contact us", "تواصل معنا"), link: nadaLink("contact") } },
    ]),
    page("delivery", 0, bi("Shipping and delivery", "الشحن والتوصيل"), bi("Order before 13:00 and it leaves us the same day.\nAmman: 1 working day. Other cities: 2 to 3 working days.\nOn hot days we send lip balm in the evening, so it reaches you as it left us.", "اطلب قبل 13:00 ويخرج طلبك في اليوم نفسه.\nعمّان: يوم عمل واحد. باقي المدن: من يومين إلى ثلاثة أيام عمل.\nفي الأيام الحارة نرسل مرطّب الشفاه مساءً، ليصلك كما خرج من عندنا.")),
    page("returns", 1, bi("Exchanges and returns", "الاستبدال والإرجاع"), bi("You have 14 days to exchange or return anything still sealed.\nAn opened product cannot come back, for hygiene. If you are unsure about a color, ask us before you open it.\nIf something arrives broken or wet, send us a photo within 3 days and we replace it at no cost.", "أمامك ١٤ يومًا لاستبدال أو إرجاع أي منتج ما زال مغلقًا.\nلا يمكن إرجاع منتج مفتوح حفاظًا على النظافة. إن لم تكن متأكدًا من اللون فاسألنا قبل فتحه.\nإذا وصلك شيء مكسور أو مبلل فأرسل لنا صورة خلال ٣ أيام ونستبدله دون تكلفة.")),
    page("ingredients", 0, bi("Ingredients guide", "دليل المكوّنات"), bi("The words on the back of the pack, in plain language: what each thing is and what it does in the water.", "الكلمات المكتوبة خلف العبوة بلغة بسيطة: ما هو كل مكوّن وماذا يفعل في الماء."), [
      beside("nada-ingredients-fizz", "read-journal", "start", bi("Why a bath bomb fizzes", "لماذا تفور كرة الاستحمام"), bi("Two dry powders, baking soda and citric acid, sit quietly side by side until they get wet. In water they meet and make bubbles.", "مسحوقان جافان، بيكربونات الصوديوم وحمض الستريك، يبقيان هادئين جنبًا إلى جنب حتى يبتلّا. وفي الماء يلتقيان فتخرج الفقاعات.")),
      beside("nada-ingredients-soap", "read-ingredients", "end", bi("What a soap bar is made of", "ممّ تُصنع الصابونة"), bi("Oils, such as olive or coconut, mixed with lye. By the time the bar is ready the lye is used up, and what is left is soap and glycerin.", "زيوت مثل زيت الزيتون أو جوز الهند تُخلط مع الصودا الكاوية. وحين تجهز الصابونة تكون الصودا قد استُهلكت، ويبقى الصابون والجليسرين.")),
      rows("nada-ingredients-rows", bi("How to read the list", "كيف تقرأ القائمة"), [
        [bi("Why is that word first?", "لماذا هذه الكلمة أولًا؟"), bi("The list goes from the most to the least, so the first two or three words are most of what you hold.", "تبدأ القائمة بالأكثر كمية وتنتهي بالأقل، فأول كلمتين أو ثلاث هي معظم ما في يدك.")],
        [bi("What does parfum mean?", "ماذا تعني كلمة parfum؟"), bi("That a scent was added. If you prefer none, look for a product without this word.", "تعني أن عطرًا أُضيف. إن كنت تفضّل دون عطر فابحث عن منتج لا يحمل هذه الكلمة.")],
        [bi("I have an allergy. What should I do?", "لدي حساسية، ماذا أفعل؟"), bi("Read the full list on the product page and ask your doctor or pharmacist before you use it.", "اقرأ القائمة كاملة في صفحة المنتج، واسأل طبيبك أو الصيدلاني قبل الاستعمال.")],
      ], true),
    ]),
    page("journal", 0, bi("Journal", "المدونة"), bi("Short reads about baths, soap and what is on the label.", "قراءات قصيرة عن الاستحمام والصابون وما هو مكتوب على العبوة."), [
      { ...beside("nada-journal-bath", "story-evening", "start", bi("How to use a bath bomb", "كيف تستعمل كرة الاستحمام"), bi("Warm water, dry hands and a few minutes. That is all there is to it.", "ماء دافئ ويدان جافتان وبضع دقائق. هذا كل ما في الأمر."), bi("Read more", "اقرأ المزيد"), nadaLink("article")), bg: "linear-gradient(307deg, #eae3ff, #eae3ff, #ffd1d7, #ffd1d7)" },
      beside("nada-journal-pack", "story-soap", "end", bi("What is really in the bar?", "ماذا يوجد في الصابونة فعلًا؟"), bi("A few words from the back of the pack, explained in a minute each.", "بضع كلمات من خلف العبوة، نشرح كل واحدة في دقيقة."), bi("Open the guide", "افتح الدليل"), nadaLink("ingredients")),
      beside("nada-journal-gift", "soap-plate", "start", bi("Wrapping a bar of soap", "كيف تغلّف صابونة"), bi("A strip of paper around the middle and a bit of string. The color still shows, and so does the scent.", "شريط من الورق حول الوسط وقليل من الخيط. يبقى اللون ظاهرًا والرائحة أيضًا.")),
    ]),
    page("stores", 0, bi("Visit the shop", "زورونا"), bi("See the colors in daylight, smell the soaps, and leave with only what you need.", "شاهد الألوان في ضوء النهار، واشتمّ الصابون، وخذ ما تحتاجه فقط."), [
      beside("nada-stores-shelf", "evening", "start", bi("A table by the window", "طاولة قرب النافذة"), bi("One of everything is out on the wood, to pick up and smell.", "قطعة من كل شيء على الخشب، لتمسكها وتشتمّها."), bi("Ask before you come", "اسألنا قبل أن تأتي"), nadaLink("contact")),
      rows("nada-stores-rows", bi("Good to know", "معلومات مفيدة"), [
        [bi("When are you open?", "متى تفتحون؟"), bi("From 10:00 to 20:00, every day except Friday.", "من 10:00 حتى 20:00 كل يوم ما عدا الجمعة.")],
        [bi("Can I pick up an order?", "هل يمكنني استلام طلبي؟"), bi("Yes. Order online, wait for our message, then come by.", "نعم. اطلب من الموقع وانتظر رسالتنا ثم مرّ علينا.")],
      ], true),
    ]),
    page("article", 0, bi("How to use a bath bomb", "كيف تستعمل كرة الاستحمام"), bi("Fill the bath first, warm and not hot. If you drop it in while the tap runs, the fizz is over before you are in.\n\nPick it up with dry hands and lower it in, so it does not splash. It turns, floats and gets smaller for a few minutes.\n\nRinse the tub after you drain it, while the color is still wet. Mind the floor too: a wet tub can be slippery.\n\nIf your skin reacts easily, read the ingredients first and ask your doctor or pharmacist.", "املأ الحوض أولًا بماء دافئ لا حار. إن أسقطتها والصنبور مفتوح انتهى الفوران قبل أن تدخل.\n\nأمسكها بيدين جافتين وأنزلها برفق كي لا يتناثر الماء. ستدور وتطفو وتصغر لبضع دقائق.\n\nاشطف الحوض بعد تفريغه وما زال اللون رطبًا. وانتبه لخطواتك، فالحوض المبلل قد يكون زلقًا.\n\nإن كانت بشرتك تتحسّس بسهولة فاقرأ المكوّنات أولًا واسأل طبيبك أو الصيدلاني."), [
      picks("nada-article-picks", bi("From this article", "من هذا المقال"), [-1, -2, -3, -4]),
    ]),
    page("terms", 2, bi("Terms of sale", "شروط البيع"), bi("Prices are in Jordanian dinars. An order is confirmed once we message you.\nIf a price or a stock count was wrong, we tell you before anything is sent, and you can cancel.\nOur products are for the outside of the body only. Read the pack before you use them, and keep them away from children.", "الأسعار بالدينار الأردني. يتأكد الطلب عندما نراسلك.\nإذا كان السعر أو الكمية خطأ أخبرناك قبل إرسال أي شيء، ويمكنك الإلغاء.\nمنتجاتنا للاستعمال الخارجي فقط. اقرأ العبوة قبل الاستعمال، واحفظها بعيدًا عن الأطفال.")),
  ];
}
