import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The info pages of "Nabd", one for each kind of page an electronics store needs: about, contact,
   questions, delivery, exchanges, warranty, news with one buying guide, terms, and what happens after an
   order. Each is built with the store designer's own elements. They open in the theme's preview; on a merchant's store a link
   to one goes to his own page of the same kind, or is left out (see mergeFooter and relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/nabd/${f}.jpg`;

/** The id of each page (9220 to 9229 belong to Nabd). They are fixed, so the links of the theme can point at them. */
export const nabdPageId = { about: 9220, contact: 9221, faq: 9222, delivery: 9223, returns: 9224, warranty: 9225, news: 9226, guide: 9227, terms: 9228, next: 9229 } as const;
export type NabdPage = keyof typeof nabdPageId;
export const nabdLink = (k: NabdPage) => `page:${nabdPageId[k]}`;

const NONE = bi("", "");

/** A picture on one side, words and maybe a button on the other */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, button?: Bi, link?: string): SectionConfig => ({
  id,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, ...(button && link ? { button, link } : {}) },
});
const rows = (id: string, title: Bi, items: [Bi, Bi][], firstOpen = false): SectionConfig => ({ id, type: "faq", visible: true, settings: { title, firstOpen, items: items.map(([q, a]) => ({ q, a })) } });

export function nabdPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: NabdPage, type: InfoPage["type"], title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: nabdPageId[k], type, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", 0, bi("About us", "من نحن"), bi("We sell electronics we use ourselves: phones, laptops, sound and the small things around them. Each one spends a full day with us before we sell it.", "نبيع أجهزة نستعملها نحن: هواتف ولابتوبات وصوتيات وكل ما حولها من قطع صغيرة. يقضي كل جهاز يومًا كاملًا معنا قبل أن نبيعه."), [
      beside("nabd-about-morning", "hour-07", "start", bi("In the morning, on the wrist", "صباحًا، على المعصم"), bi("Does it wake us gently? Is the screen clear in early light? Can we close the strap with one hand?", "هل يوقظنا بهدوء؟ هل الشاشة واضحة في ضوء الصباح؟ هل نغلق السوار بيد واحدة؟")),
      beside("nabd-about-bench", "about-bench", "end", bi("At noon, on the desk", "ظهرًا، على المكتب"), bi("Everything is out of its box and plugged in. We write down what annoys us, because it will annoy you too.", "كل شيء خارج صندوقه وموصول. نكتب ما يزعجنا، لأنه سيزعجك أيضًا.")),
      beside("nabd-about-pack", "about-pack", "start", bi("In the evening, in the box", "مساءً، في الصندوق"), bi("Only what passed the day goes on the shelf, and from there to you.", "لا يصل إلى الرف إلا ما نجح في يومه، ومن الرف إليك."), bi("Shop now", "تسوّق الآن"), "products"),
    ]),
    page("contact", 0, bi("Contact us", "تواصل معنا"), bi("We answer from 10:00 to 21:00, every day. At other times, leave a message and we reply in the morning.", "نرد من 10:00 حتى 21:00 كل يوم. في غير هذه الساعات اترك رسالة ونرد عليك صباحًا."), [
      { id: "nabd-contact-form", type: "contact", visible: true, settings: { title: NONE, text: NONE, button: bi("Send", "إرسال"), thanks: bi("Got it. We will write back soon.", "وصلتنا رسالتك. سنرد عليك قريبًا."), phone: true } },
      rows("nabd-contact-rows", bi("Maybe it is here", "ربما الجواب هنا"), [
        [bi("Where is my order?", "أين طلبي؟"), bi("Send us the order number and we check it with the driver.", "أرسل لنا رقم الطلب ونتأكد مع السائق.")],
        [bi("Which one should I buy?", "أيّها أشتري؟"), bi("Tell us what your day looks like. We often suggest the cheaper one.", "احكِ لنا كيف يبدو يومك. كثيرًا ما ننصح بالأرخص.")],
      ]),
    ]),
    page("faq", 0, bi("Questions", "الأسئلة الشائعة"), bi("What people ask before and after they buy.", "ما يسأله الناس قبل الشراء وبعده."), [
      rows("nabd-faq-rows", NONE, [
        [bi("Are the devices new?", "هل الأجهزة جديدة؟"), bi("Yes, new and sealed, unless the page says otherwise.", "نعم، جديدة ومغلقة، ما لم تذكر الصفحة غير ذلك.")],
        [bi("Will the battery last my whole day?", "هل تكفي البطارية يومي كله؟"), bi("The product page gives the hours we measured, not the ones on the box.", "تذكر صفحة المنتج الساعات التي قسناها نحن، لا المكتوبة على العلبة.")],
        [bi("Which charger do I need?", "أي شاحن أحتاج؟"), bi("The product page names the plug and the power. Ask us if you are not sure.", "تذكر صفحة المنتج نوع المنفذ والقدرة. اسألنا إن لم تكن متأكدًا.")],
        [bi("Do you help with the first setup?", "هل تساعدون في الإعداد الأول؟"), bi("Yes, by chat, until it works.", "نعم، بالمحادثة، حتى يعمل كل شيء.")],
      ], true),
    ]),
    page("delivery", 0, bi("Shipping and delivery", "الشحن والتوصيل"), bi("Order before 14:00 and it leaves us the same day.\nAmman: 1 working day. Other cities: 2 to 3 working days.\nWe call before we arrive, and you can open the box while the driver is there.", "اطلب قبل 14:00 ويخرج طلبك في اليوم نفسه.\nعمّان: يوم عمل واحد. باقي المدن: من يومين إلى ثلاثة أيام عمل.\nنتصل قبل الوصول، ويمكنك فتح الصندوق بوجود السائق.")),
    page("returns", 1, bi("Exchanges and returns", "الاستبدال والإرجاع"), bi("You have 14 days to exchange an unused device in its sealed box.\nIf it arrives faulty, tell us within 3 days and we replace it at no cost.\nEarbuds can only come back sealed, for hygiene.", "أمامك ١٤ يومًا لاستبدال جهاز غير مستعمل في صندوقه المغلق.\nإذا وصل فيه عيب فأخبرنا خلال ٣ أيام ونستبدله دون تكلفة.\nلا تُعاد سماعات الأذن إلا مغلقة، حفاظًا على النظافة.")),
    page("warranty", 0, bi("Warranty", "الضمان"), bi("Every device is covered for one year from the day you receive it.", "كل جهاز مضمون سنة من يوم استلامه."), [
      rows("nabd-warranty-rows", NONE, [
        [bi("What it covers", "ما الذي يشمله"), bi("Faults in the parts or the making: a screen, a button, a battery that stops holding charge.", "عيوب القطع أو التصنيع: شاشة أو زر أو بطارية لم تعد تحتفظ بالشحن.")],
        [bi("What it does not cover", "ما الذي لا يشمله"), bi("Drops, water and repairs done elsewhere.", "السقوط والماء والصيانة لدى جهة أخرى.")],
        [bi("How to use it", "كيف تستعمله"), bi("Send us the order number and a short video of the fault.", "أرسل لنا رقم الطلب ومقطعًا قصيرًا يوضح العيب.")],
      ], true),
    ]),
    page("news", 0, bi("Buying guides", "أدلة الشراء"), bi("Short reads that help you choose.", "قراءات قصيرة تساعدك على الاختيار."), [
      beside("nabd-news-guide", "hour-18", "start", bi("Headphones or earbuds?", "سماعات رأس أم سماعات أذن؟"), bi("Three questions that settle it in a minute.", "ثلاثة أسئلة تحسم الأمر في دقيقة."), bi("Read the guide", "اقرأ الدليل"), nabdLink("guide")),
      beside("nabd-news-desk", "banner-09", "end", bi("A tidy desk with fewer cables", "مكتب مرتب بأسلاك أقل"), bi("A wireless keyboard, one charger for everything, and a place for each cable.", "لوحة مفاتيح لاسلكية، وشاحن واحد لكل شيء، ومكان لكل سلك."), bi("Shop now", "تسوّق الآن"), "products"),
      beside("nabd-news-night", "banner-21", "start", bi("Music at night without waking the house", "موسيقى ليلًا دون إيقاظ البيت"), bi("Turn the bass down, not the music. Your neighbors hear the low notes first.", "اخفض الجهير لا الموسيقى. جيرانك يسمعون النغمات المنخفضة أولًا.")),
    ]),
    page("guide", 0, bi("Headphones or earbuds?", "سماعات رأس أم سماعات أذن؟"), bi("When do you wear them most? For an evening walk, small earbuds stay put. For a long work day, large cups are kinder to your ears.\n\nHow noisy is the place? Closed cups block a busy office better than most earbuds.\n\nHow long between charges? Large headphones often run for days. Earbuds need their case.", "متى تلبسها أكثر؟ لمشي المساء تثبت السماعات الصغيرة. وليوم عمل طويل تكون السماعات الكبيرة أرحم بأذنيك.\n\nما مقدار الضجيج حولك؟ السماعات المغلقة تعزل المكتب المزدحم أفضل من معظم السماعات الصغيرة.\n\nكم بين شحنة وأخرى؟ السماعات الكبيرة تعمل أيامًا غالبًا، أما الصغيرة فتحتاج علبتها."), [
      { id: "nabd-guide-picks", type: "collection", visible: true, settings: { title: bi("From this guide", "من هذا الدليل"), productIds: [-5, -6, -12], count: 3, columns: 3, link: "products" } },
    ]),
    page("terms", 2, bi("Terms of sale", "شروط البيع"), bi("Prices are in Jordanian dinars. An order is confirmed once we message you.\nIf a price or a stock count was wrong, we tell you before anything is sent, and you can cancel.\nPictures show the device as closely as we can; the color may differ a little on your screen.", "الأسعار بالدينار الأردني. يتأكد الطلب عندما نراسلك.\nإذا كان السعر أو الكمية خطأ أخبرناك قبل إرسال أي شيء، ويمكنك الإلغاء.\nتُظهر الصور الجهاز بأقرب شكل ممكن، وقد يختلف اللون قليلًا على شاشتك.")),
    page("next", 0, bi("After you order", "بعد أن تطلب"), bi("Four steps, and you hear from us at each one.", "أربع خطوات، ونخبرك عند كل واحدة."), [
      rows("nabd-next-rows", NONE, [
        [bi("1. You order", "١. تطلب"), bi("A message with your order number reaches you right away.", "تصلك فورًا رسالة فيها رقم طلبك.")],
        [bi("2. We check it", "٢. نفحصه"), bi("We switch the device on, look it over and seal it.", "نشغّل الجهاز ونفحصه ونغلقه.")],
        [bi("3. It leaves", "٣. يخرج الطلب"), bi("The driver has it, and your number.", "يصبح مع السائق، ومعه رقمك.")],
        [bi("4. You try it", "٤. تجرّبه"), bi("Tell us within 3 days if anything is wrong.", "أخبرنا خلال ٣ أيام إن كان هناك أي خلل.")],
      ], true),
    ]),
  ];
}
