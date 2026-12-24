import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The info pages of "Ghosn", one for each kind of page a natural care store needs: about, contact, questions, delivery,
   returns, ingredients, how to use, the journal with one article, and terms. Each is built with the store designer's own
   elements. They open in the theme's preview; on a merchant's store a link to one goes to his own page of the same kind, or is
   left out (see mergeFooter and relinkPages in themes.ts). Nothing here says that a product heals or cures. */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/ghosn/${f}.jpg`;

/** The id of each page (9340 to 9349 belong to Ghosn). They are fixed, so the links of the theme can point at them. */
export const ghosnPageId = { about: 9340, contact: 9341, faq: 9342, delivery: 9343, returns: 9344, ingredients: 9345, use: 9346, journal: 9347, article: 9348, terms: 9349 } as const;
export type GhosnPage = keyof typeof ghosnPageId;
export const ghosnLink = (k: GhosnPage) => `page:${ghosnPageId[k]}`;

const NONE = bi("", "");

/** A picture on one side, words and maybe a button on the other */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, button?: Bi, link?: string): SectionConfig => ({
  id,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, sizes: { title: 32, body: 18 }, ...(button && link ? { button, link } : {}) },
});
const rows = (id: string, title: Bi, items: [Bi, Bi][], firstOpen = false): SectionConfig => ({ id, type: "faq", visible: true, settings: { title, firstOpen, items: items.map(([q, a]) => ({ q, a })) } });
const picks = (id: string, title: Bi, productIds: number[]): SectionConfig => ({ id, type: "collection", visible: true, settings: { title, productIds, count: 4, columns: 4, phoneColumns: 2, arrange: "slide", link: "products" } });

export function ghosnPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: GhosnPage, type: InfoPage["type"], title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: ghosnPageId[k], type, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", 0, bi("About us", "من نحن"), bi("Ghosn is a small workshop for oils, balms and masks. We make a little at a time, and write down everything that goes in.", "غصن ورشة صغيرة للزيوت والبلسم والأقنعة. نصنع كميات قليلة في كل مرة، ونكتب كل ما نضعه فيها."), [
      beside("ghosn-about-hand", "light-mortar", "start", bi("Mixed by hand", "نخلطها باليد"), bi("We weigh, grind and stir small amounts, and pour each batch the same day. When a shelf is empty we make some more.", "نزن ونطحن ونحرّك كميات صغيرة، ونعبّئ كل دفعة في يومها. وحين يفرغ الرف نصنع المزيد.")),
      beside("ghosn-about-plants", "dark-olive", "end", bi("Things we know by name", "مكونات نعرفها بالاسم"), bi("Olive, bay laurel, eucalyptus, shea, charcoal and salt. Six ingredients are enough for a whole shelf.", "الزيتون والغار والأوكالبتوس والشيا والفحم والملح. ستة مكونات تكفي لرف كامل."), bi("See the ingredients", "تعرّف على المكونات"), ghosnLink("ingredients")),
    ]),
    page("contact", 0, bi("Contact us", "تواصل معنا"), bi("Write to us about an order, a gift, or which balm suits you. We answer from 10:00 to 20:00, except Friday.", "راسلنا عن طلب أو هدية أو عن البلسم الأنسب لك. نرد من 10:00 حتى 20:00 ما عدا يوم الجمعة."), [
      { id: "ghosn-contact-form", type: "contact", visible: true, settings: { title: NONE, text: NONE, button: bi("Send", "إرسال"), thanks: bi("Thank you. We will write back soon.", "شكرًا لك. سنرد عليك قريبًا."), phone: true } },
    ]),
    page("faq", 0, bi("Questions", "الأسئلة الشائعة"), bi("What people ask us most.", "أكثر ما يسألنا عنه الناس."), [
      rows("ghosn-faq-rows", NONE, [
        [bi("What should I start with?", "بماذا أبدأ؟"), bi("For dry skin, the olive face oil and the plain balm. If you like a slow evening, add the charcoal mask once a week.", "للبشرة الجافة زيت الزيتون للوجه والبلسم بلا رائحة. وإن كنت تحب المساء الهادئ فأضف قناع الفحم مرة في الأسبوع.")],
        [bi("Do you use perfume?", "هل تستعملون عطورًا؟"), bi("No made perfume. The smell comes from the plant oils, so it is soft and fades within the hour.", "لا نستعمل عطورًا صناعية. الرائحة من زيوت النباتات نفسها، لذلك هي هادئة وتخفّ خلال ساعة.")],
        [bi("I have sensitive skin. What should I do?", "بشرتي حساسة، ماذا أفعل؟"), bi("Try a little on the inside of your arm and wait a day. If your skin is being treated, ask your doctor first.", "جرّب كمية قليلة على باطن ذراعك وانتظر يومًا. وإن كانت بشرتك تحت العلاج فاسأل طبيبك أولًا.")],
        [bi("How long does an open jar last?", "كم تبقى العبوة صالحة بعد فتحها؟"), bi("Masks for 3 months, balms and oils for 12. The date is on the bottom of each one.", "الأقنعة ٣ أشهر، والبلسم والزيوت ١٢ شهرًا. التاريخ مكتوب أسفل كل عبوة.")],
        [bi("Can you wrap a gift?", "هل تغلّفون الهدايا؟"), bi("Yes. We wrap the gift sets in paper and add a card with your words.", "نعم. نغلّف أطقم الهدايا بالورق ونضيف بطاقة بكلماتك.")],
      ], true),
    ]),
    page("delivery", 0, bi("Delivery", "الشحن والتوصيل"), bi("Amman: 1 to 2 working days.\nOther cities: 2 to 4 working days.\nIn summer we send balms in the evening, so they do not sit in the heat.\nWe call before we arrive.", "عمّان: يوم إلى يومي عمل.\nباقي المدن: من يومين إلى أربعة أيام عمل.\nفي الصيف نرسل البلسم مساءً كي لا يبقى في الحر.\nنتصل بك قبل الوصول.")),
    page("returns", 1, bi("Returns and exchanges", "الاستبدال والإرجاع"), bi("You have 14 days to return anything still sealed.\nOpened balms and oils cannot come back, for hygiene.\nIf something arrives broken or is not what you ordered, send us a photo within 3 days and we replace it at no cost.", "أمامك ١٤ يومًا لإرجاع أي منتج ما زال مغلقًا.\nلا يُعاد البلسم والزيوت بعد فتحها حفاظًا على النظافة.\nإذا وصل شيء مكسور أو غير ما طلبت فأرسل لنا صورة خلال ٣ أيام ونستبدله دون تكلفة.")),
    page("ingredients", 0, bi("Our ingredients", "مكوناتنا"), bi("Six main ingredients, and where you find each one in the store. The full list is on every product.", "ستة مكونات رئيسية، وأين تجد كل واحد منها في المتجر. القائمة الكاملة مكتوبة على كل منتج."), [
      beside("ghosn-in-olive", "dark-olive", "start", bi("Olive", "الزيتون"), bi("Pressed cold and used as it is. It is the face oil, and the base of every balm.", "نعصره على البارد ونستعمله كما هو. هو زيت الوجه وأساس كل بلسم.")),
      beside("ghosn-in-bay", "light-bay", "end", bi("Bay laurel", "الغار"), bi("The leaf from the kitchen, and an oil with a strong green smell. You find it in the hair oil.", "ورق الغار المعروف في المطبخ، وزيت برائحة خضراء قوية. تجده في زيت الشعر.")),
      beside("ghosn-in-eucalyptus", "dark-eucalyptus", "start", bi("Eucalyptus", "الأوكالبتوس"), bi("A few drops make the foot balm feel cool. We use little of it, as it is strong.", "بضع قطرات تعطي بلسم القدمين برودة خفيفة. نستعمل القليل منه لأنه قوي.")),
      beside("ghosn-in-shea", "balm-lid-near", "end", bi("Shea butter", "زبدة الشيا"), bi("Hard in the tin, soft in the hand. It gives the balms their thick, smooth feel.", "صلبة في العلبة وناعمة في اليد. تعطي البلسم قوامه الكثيف الناعم.")),
      beside("ghosn-in-charcoal", "charcoal-top-near", "start", bi("Charcoal", "الفحم"), bi("A very fine black powder, mixed with clay for the mask and with salt for the scrub.", "مسحوق أسود ناعم جدًا، نخلطه بالطين للقناع وبالملح للمقشر.")),
      beside("ghosn-in-salt", "dark-spoons", "end", bi("Sea salt", "الملح البحري"), bi("Coarse grains that rub the heels and elbows, then melt away in the shower.", "حبيبات خشنة تفرك الكعبين والكوعين ثم تذوب مع الماء.")),
    ]),
    page("use", 0, bi("How to use", "طريقة الاستعمال"), bi("Small amounts go a long way. Here is how we use them at home.", "القليل يكفي. هكذا نستعملها في بيوتنا."), [
      rows("ghosn-use-rows", NONE, [
        [bi("Face oil", "زيت الوجه"), bi("Three drops on damp skin, in the evening. Warm them between your palms and press, do not rub.", "ثلاث قطرات على بشرة رطبة مساءً. دفّئها بين كفّيك واضغطها على وجهك دون فرك.")],
        [bi("Balm", "البلسم"), bi("Rub a little between your fingers until it melts, then press it where your skin is dry.", "افرك القليل بين أصابعك حتى يذوب، ثم اضغطه حيث تكون بشرتك جافة.")],
        [bi("Hair oil", "زيت الشعر"), bi("Half an hour before washing. Start with the ends, then what is left goes on the scalp.", "قبل الغسل بنصف ساعة. ابدأ بالأطراف، وما تبقى لفروة الرأس.")],
        [bi("Charcoal mask", "قناع الفحم"), bi("A thin layer, ten minutes, warm water. Once a week is enough, and keep it away from your eyes.", "طبقة رقيقة وعشر دقائق وماء دافئ. مرة في الأسبوع تكفي، وأبعده عن عينيك.")],
      ], true),
      picks("ghosn-use-picks", bi("To start with", "للبداية"), [-1, -6, -2, -8]),
    ]),
    page("journal", 0, bi("Journal", "المدونة"), bi("Short reads about plants and simple care.", "قراءات قصيرة عن النباتات والعناية البسيطة."), [
      beside("ghosn-journal-evening", "evening-look", "start", bi("A quiet evening for your skin, in four steps", "مساء هادئ لبشرتك في أربع خطوات"), bi("Fifteen minutes, warm water, and three things from the shelf.", "ربع ساعة وماء دافئ وثلاثة أشياء من الرف."), bi("Read more", "اقرأ المزيد"), ghosnLink("article")),
      beside("ghosn-journal-balm", "light-mortar", "end", bi("How we make a balm", "كيف نصنع البلسم"), bi("Beeswax melts first, then the butter, then the oil. We stir, pour, and leave the tins alone until morning. That is all the secret there is.", "يذوب شمع العسل أولًا ثم الزبدة ثم الزيت. نحرّك ونصبّ ونترك العلب حتى الصباح. هذا كل السر."), bi("Shop the balms", "تسوّق البلسم"), "products"),
      beside("ghosn-journal-eucalyptus", "dark-eucalyptus", "start", bi("A branch in the shower", "غصن في الحمّام"), bi("Tie a eucalyptus branch under the shower head. The steam does the rest, and it stays nice for about two weeks.", "اربط غصن أوكالبتوس تحت رأس الدش. البخار يكمل الباقي، ويبقى جميلًا نحو أسبوعين.")),
    ]),
    page("article", 0, bi("A quiet evening for your skin, in four steps", "مساء هادئ لبشرتك في أربع خطوات"), bi("Wash your face with warm water, not hot, and dry it gently.\n\nSpread a thin layer of the charcoal mask, stay away from your eyes, and sit for ten minutes.\n\nRinse, and while your skin is still damp, warm three drops of oil between your palms and press them on your cheeks and forehead.\n\nFinish with a little balm where your skin feels tight. Then put the phone away, that helps too.", "اغسل وجهك بماء دافئ لا ساخن وجفّفه بلطف.\n\nضع طبقة رقيقة من قناع الفحم بعيدًا عن العينين، واجلس عشر دقائق.\n\nاشطفه، وبينما البشرة ما زالت رطبة دفّئ ثلاث قطرات من الزيت بين كفّيك واضغطها على خديك وجبينك.\n\nاختم بقليل من البلسم حيث تشعر بالشد. ثم أبعد الهاتف، فهذا يساعد أيضًا."), [
      picks("ghosn-article-picks", bi("From this read", "من هذه القراءة"), [-8, -1, -6, -4]),
    ]),
    page("terms", 2, bi("Terms of sale", "الشروط والأحكام"), bi("Prices are in Jordanian dinars. An order is confirmed once we message you.\nIf a price or a stock count was wrong, we tell you before anything is sent, and you can cancel.\nOur products are for care, not treatment. For anything medical, ask your doctor.\nColors change a little from one batch to the next, as plants do.", "الأسعار بالدينار الأردني. يتأكد الطلب عندما نراسلك.\nإذا كان السعر أو الكمية خطأ أخبرناك قبل إرسال أي شيء، ويمكنك الإلغاء.\nمنتجاتنا للعناية وليست للعلاج. لأي أمر طبي اسأل طبيبك.\nقد يختلف اللون قليلًا بين دفعة وأخرى، كما تختلف النباتات.")),
  ];
}
