import type { InfoPage } from "../InfoPages";
import type { Bi, SectionConfig } from "./config";

/* The sub pages of "Raqmi" (see raqmiTheme.ts): about, contact, questions, how to use a card, receiving the code, returns,
   terms, and the journal with its two articles. Each is built with the store designer's own elements. They belong to the
   theme's sample store: on a merchant's store a link to one goes to his own page of the same kind, or is left out (see
   mergeFooter and relinkPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const photo = (f: string) => `/demo/raqmi/${f}.jpg`;
const NONE = bi("", "");

/** The id of each page (9440 to 9449 belong to Raqmi). They are fixed, so the links of the theme can point at them. */
export const raqmiPageId = { about: 9440, contact: 9441, faq: 9442, use: 9443, code: 9444, returns: 9445, terms: 9446, journal: 9447, choose: 9448, safe: 9449 } as const;
export type RaqmiPage = keyof typeof raqmiPageId;
export const raqmiLink = (k: RaqmiPage) => `page:${raqmiPageId[k]}`;

/** The sand of the theme's boxes */
const COCOA = "#3f2823";

/** Words beside a picture */
const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, more?: { button: Bi; link: string }): SectionConfig => ({
  id,
  type: "text",
  visible: true,
  settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, ...more },
});
/** Sand boxes with an icon, a title and a line */
const boxes = (id: string, items: { icon: "shield" | "returns" | "gift" | "clock" | "chat"; title: Bi; desc: Bi }[]): SectionConfig => ({
  id,
  type: "perks",
  visible: true,
  settings: { align: "center", cardBg: COCOA, border: "none", items },
});

export function raqmiPages(): InfoPage[] {
  const now = Date.now();
  let n = 0;
  const page = (k: RaqmiPage, title: Bi, content: Bi, sections: SectionConfig[] = []): InfoPage => ({ id: raqmiPageId[k], type: k === "returns" ? 1 : 0, published: true, footer: false, title, content, created: now - n++ * 1000, sections });
  return [
    page("about", bi("About us", "من نحن"), bi("A store for digital cards: gift cards, game and phone credit, data, subscriptions and software licenses.", "متجر للبطاقات الرقمية: بطاقات هدايا ورصيد ألعاب وجوال وباقات إنترنت واشتراكات وتراخيص برامج."), [
      beside("raqmi-about-start", "split", "start", bi("One place for all your cards", "مكان واحد لكل بطاقاتك"), bi("We started with phone credit for family and friends. Then came games, then the subscriptions everyone was asking about. We still answer every question ourselves.", "بدأنا برصيد الجوال للعائلة والأصدقاء، ثم الألعاب، ثم الاشتراكات التي كان الجميع يسأل عنها. وما زلنا نرد على كل سؤال بأنفسنا."), { button: bi("See the cards", "شاهد البطاقات"), link: "products" }),
      boxes("raqmi-about-points", [
        { icon: "shield", title: bi("Checked cards", "بطاقات مفحوصة"), desc: bi("We test every new kind ourselves", "نجرّب كل نوع جديد بأنفسنا") },
        { icon: "gift", title: bi("Easy to give", "سهلة الإهداء"), desc: bi("Forward the message as a gift", "أعد إرسال الرسالة كهدية") },
        { icon: "chat", title: bi("We answer", "نرد عليك"), desc: bi("Before you buy and after", "قبل الشراء وبعده") },
      ]),
    ]),
    page("contact", bi("Contact us", "تواصل معنا"), bi("Ask about a card, a code or an order. We answer every day from 10 to 10.", "اسأل عن بطاقة أو رمز أو طلب. نرد كل يوم من ١٠ صباحًا إلى ١٠ مساءً."), [
      { id: "raqmi-contact-form", type: "contact", visible: true, settings: { title: bi("Write to us", "اكتب لنا"), text: NONE, button: bi("Send", "إرسال"), thanks: bi("Thank you. We will write back soon.", "شكرًا لك. سنكتب إليك قريبًا."), phone: true } },
      boxes("raqmi-contact-points", [
        { icon: "clock", title: bi("Hours", "أوقات الرد"), desc: bi("Every day, 10 to 10", "كل يوم من ١٠ إلى ١٠") },
        { icon: "gift", title: bi("Your order", "طلبك"), desc: bi("Keep the order number at hand", "جهّز رقم الطلب") },
        { icon: "shield", title: bi("Your code", "رمزك"), desc: bi("Never send us the full code", "لا ترسل لنا الرمز كاملًا") },
      ]),
    ]),
    page("faq", bi("Questions", "الأسئلة الشائعة"), bi("Short answers to what we are asked most.", "إجابات قصيرة عن أكثر ما نُسأل عنه."), [
      {
        id: "raqmi-faq-rows",
        type: "faq",
        visible: true,
        settings: {
          title: NONE,
          firstOpen: true,
          items: [
            { q: bi("How do I get my card?", "كيف أستلم بطاقتي؟"), a: bi("We send the code to your email after the payment is confirmed. It also stays on your order's page.", "نرسل الرمز إلى بريدك بعد تأكيد الدفع، ويبقى أيضًا في صفحة طلبك.") },
            { q: bi("Do the cards expire?", "هل للبطاقات تاريخ انتهاء؟"), a: bi("Most don't. When one does, its date is written on its page.", "أغلبها لا. وإن كان لبطاقة تاريخ انتهاء فهو مكتوب في صفحتها.") },
            { q: bi("Can I give a card to someone else?", "هل يمكنني إهداء البطاقة؟"), a: bi("Yes. Forward the message, or write their email in the order's notes.", "نعم. أعد إرسال الرسالة، أو اكتب بريد الشخص في ملاحظات الطلب.") },
            { q: bi("The code does not work. What now?", "الرمز لا يعمل، ماذا أفعل؟"), a: bi("Check the letters first, then write to us with your order number. We look into it with you.", "تأكد من الأحرف أولًا، ثم اكتب لنا مع رقم طلبك ونراجعه معك.") },
            { q: bi("Can I return a card?", "هل يمكنني إرجاع البطاقة؟"), a: bi("A card whose code was not opened, yes. Once the code is opened it cannot be returned.", "نعم إذا لم يُفتح رمزها. وبعد فتح الرمز لا يمكن إرجاعها.") },
          ],
        },
      },
    ]),
    page("use", bi("How to use a card", "طريقة استخدام البطاقة"), bi("Open the message we sent you and copy the code.\nOpen the app, the game or the account you bought it for.\nLook for \"Redeem\" or \"Add credit\" in its settings.\nPaste the code and confirm.", "افتح الرسالة التي أرسلناها وانسخ الرمز.\nافتح التطبيق أو اللعبة أو الحساب الذي اشتريت له البطاقة.\nابحث عن «استرداد» أو «إضافة رصيد» في الإعدادات.\nالصق الرمز ثم أكّد."), [
      beside("raqmi-use-photo", "band", "end", bi("Before you confirm", "قبل أن تؤكد"), bi("Make sure you are signed in to the right account. Credit that was added cannot be moved.", "تأكد أنك دخلت إلى الحساب الصحيح، فالرصيد بعد إضافته لا يُنقل."), { button: bi("Ask us", "اسألنا"), link: raqmiLink("contact") }),
    ]),
    page("code", bi("Receiving your code", "استلام الرمز"), bi("The code is sent to the email you wrote in the order, after the payment is confirmed. If you can't find it, look in the spam folder, then write to us.", "يُرسل الرمز إلى البريد الذي كتبته في الطلب بعد تأكيد الدفع. وإن لم تجده فابحث في البريد غير المرغوب، ثم اكتب لنا.")),
    page("returns", bi("Returns", "الاستبدال والاسترجاع"), bi("A card whose code was not opened can be returned within 3 days. An opened code cannot be returned, unless it does not work: then we replace it or give the amount back.", "يمكن إرجاع البطاقة التي لم يُفتح رمزها خلال ٣ أيام. ولا يمكن إرجاع رمز مفتوح، إلا إذا كان لا يعمل: عندها نستبدله أو نعيد المبلغ."), [
      beside("raqmi-returns-photo", "square-data", "end", bi("Check the kind first", "تأكد من النوع أولًا"), bi("Read on the card's page which device or account it is for before you open the code.", "اقرأ في صفحة البطاقة لأي جهاز أو حساب هي قبل أن تفتح الرمز."), { button: bi("Ask for a return", "اطلب استرجاعًا"), link: raqmiLink("contact") }),
    ]),
    page("terms", bi("Terms and privacy", "الشروط والخصوصية"), bi("We use your email and phone only to send your order and answer you.\nPrices are in Jordanian dinars.\nEach card is used once, by the person who has its code.\nThis is a sample page: a store writes its own terms here.", "نستخدم بريدك ورقمك لإرسال طلبك والرد عليك فقط.\nالأسعار بالدينار الأردني.\nكل بطاقة تُستخدم مرة واحدة، لمن يملك رمزها.\nهذه صفحة تجريبية: يكتب كل متجر شروطه هنا.")),
    page("journal", bi("Journal", "المدونة"), bi("Short notes on choosing cards and keeping them safe.", "ملاحظات قصيرة عن اختيار البطاقات والحفاظ عليها."), [
      {
        id: "raqmi-journal-list",
        type: "tiles",
        visible: true,
        settings: {
          title: NONE,
          columns: 3,
          style: "classic",
          nameLook: "under",
          items: [
            { image: photo("tall-gift"), label: bi("Which card makes a good gift?", "أي بطاقة تصلح هدية؟"), text: bi("Three questions before you choose.", "ثلاثة أسئلة قبل أن تختار."), button: bi("Read more", "اقرأ المزيد"), link: raqmiLink("choose") },
            { image: photo("tall-soft"), label: bi("Keep your code safe", "احفظ رمزك بأمان"), text: bi("Small habits that save trouble.", "عادات صغيرة توفّر عليك المتاعب."), button: bi("Read more", "اقرأ المزيد"), link: raqmiLink("safe") },
          ],
        },
      },
    ]),
    page("choose", bi("Which card makes a good gift?", "أي بطاقة تصلح هدية؟"), bi("Do they play every day? Game credit is used at once.\nDo they like to choose for themselves? Take a gift card.\nNot sure about either? Phone credit suits everyone.", "هل يلعب كل يوم؟ رصيد الألعاب يُستخدم فورًا.\nهل يحب أن يختار بنفسه؟ خذ بطاقة هدية.\nلست متأكدًا؟ رصيد الجوال يناسب الجميع."), [
      beside("raqmi-choose-photo", "square-gift", "start", bi("Write a line with it", "اكتب معها سطرًا"), bi("A code alone looks like a receipt. Two warm words make it a gift.", "الرمز وحده يشبه الفاتورة، وكلمتان لطيفتان تجعلانه هدية."), { button: bi("See the cards", "شاهد البطاقات"), link: "products" }),
    ]),
    page("safe", bi("Keep your code safe", "احفظ رمزك بأمان"), bi("Don't post a picture of the card before you use it.\nNobody from a store needs your full code.\nAdd the credit to your account soon after you buy it.", "لا تنشر صورة البطاقة قبل استخدامها.\nلا يحتاج أي متجر إلى رمزك كاملًا.\nأضف الرصيد إلى حسابك بعد الشراء بوقت قصير."), [
      beside("raqmi-safe-photo", "square-phone", "end", bi("Something looks wrong?", "لاحظت شيئًا غريبًا؟"), bi("Stop and ask us first. A minute of questions is better than a lost code.", "توقف واسألنا أولًا، فدقيقة من الأسئلة أفضل من رمز ضائع."), { button: bi("Contact us", "تواصل معنا"), link: raqmiLink("contact") }),
    ]),
  ];
}
