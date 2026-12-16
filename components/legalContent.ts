import type { Bi } from "./siteContent";
/* The words of Bastah's own privacy policy (/privacy) and terms of use (/terms): Bastah the platform, for merchants and
   for the customers of their stores. A store's own return, terms and privacy pages are something else: each merchant
   edits his own (Diwan > Platform settings > store legal templates, components/diwan/platformSettings.ts).

   Like the rest of the website's copy (components/siteContent.ts), this is changed here in the code and shipped. When a
   page changes, change its `updated` date too (YYYY-MM-DD): the page shows it as "Last updated".

   Every line must match what Bastah really does. The facts behind them, so a later edit can check them again:
   - passwords: scrypt with a salt per password (server/auth.ts hashPassword); sessions: cookie "dukkan-session",
     60 days, one device at a time (server/auth.ts)
   - sealed data: AES-256-GCM, "e1:" values, the key in the server's environment only (server/crypto.ts, the tables in
     server/encryptData.ts SEALED)
   - emails: Resend (server/email.ts); traffic: Cloudflare in front of the site (server/auth.ts visitorIp, server/media.ts)
   - abandoned carts: 3 reminders at most, kept 30 days (server/storeCarts.ts); newsletter and back-in-stock addresses
     are never shown to the merchant (server/storeSignups.ts)
   - visits: no cookie, no IP kept, a daily keyed code per store, raw rows for 2 days (server/storeVisits.ts)
   - sign-in places: a keyed code of the address, 90 days (server/auth.ts noteSigninPlace)
   - Diwan: own sign-in with an emailed code every time, roles, an activity log (server/staff.ts); customers' details
     only on Bastah Ship orders (server/shipOrders.ts)
   - ways to pay at a store: CliQ, cash on delivery, and "card" which asks for no card details (components/safeOrder.ts
     PAYMENTS, components/storefront/Cart.tsx)

   - commission (owner, 12 Dec 2026): customers pay the merchant directly, the merchant pays Bastah its commission within
     72 h after the store's return period ends, or of delivery when the store has no return period (owner, 12 Dec), then a 7-day grace period (SAMPLE, owner to decide), then the store
     may be paused and the debt claimed in court. Written ahead of the feature: the app does not charge or track it yet
     (see the PR's notes), and the rate itself is not decided (docs/open-questions.md).
   - payment methods and the Bastah Card: cash on delivery from the start, CliQ at 5 delivered orders (owner, 16 Dec 2026; a Diwan setting); card and Apple Pay
     are "coming soon", not tied to the levels (owner, 12 Dec 2026; the Wallet mock-up, not in the app yet)

   Text may hold {email} (Bastah support's email as staff set it in Diwan, shown as a link), {number} (the commercial
   registration number in siteContent.ts legal), {privacy} and {terms} (links to the other page). */

/** A paragraph, or a list of points */
export type LegalBlock = Bi | { list: Bi[] };
export type LegalSection = { title: Bi; body: LegalBlock[] };
export type LegalDoc = {
  /* the date of the version on the page, YYYY-MM-DD */
  updated: string;
  title: Bi;
  /* the search engines' description, and the line under the title */
  description: Bi;
  intro: Bi;
  sections: LegalSection[];
};
export type LegalKind = "privacy" | "terms";

const bi = (en: string, ar: string): Bi => ({ en, ar });
const list = (...items: Bi[]) => ({ list: items });

/** The words around both pages */
export const LEGAL_WORDS = {
  updated: bi("Last updated", "آخر تحديث"),
  /* the short note that these are the first version */
  draft: bi(
    "This is a starting version. We will add to it as Bastah grows, and the date above changes each time we do.",
    "هذه نسخة أولى. سنضيف إليها مع نموّ بسطة، ويتغيّر التاريخ أعلاه في كل مرة نحدّثها.",
  ),
  privacy: bi("Privacy policy", "سياسة الخصوصية"),
  terms: bi("Terms and conditions", "الشروط والأحكام"),
  /* the link at the end of each page to the other one */
  seeAlso: bi("See also:", "اطّلع أيضًا على:"),
  /* the line under the "Create account" button on /signup: {terms} and {privacy} become links */
  signupAgree: bi("By creating an account you agree to the {terms} and the {privacy}.", "بإنشائك حسابًا فإنك توافق على {terms} و{privacy}."),
};

export const LEGAL_DOCS: Record<LegalKind, LegalDoc> = {
  privacy: {
    updated: "2026-12-12",
    title: bi("Privacy policy", "سياسة الخصوصية"),
    description: bi(
      "What personal data Bastah collects from merchants and their customers, why, how it is protected, and what you can ask of us.",
      "ما البيانات الشخصية التي تجمعها بسطة من التجّار وعملائهم، ولماذا، وكيف نحميها، وما الذي يحق لك أن تطلبه منّا.",
    ),
    intro: bi(
      "Bastah is a platform for building and running online stores, run by Bastah, a company registered in Jordan (commercial registration {number}) and based in Amman. This policy explains what personal data we collect, why we collect it, who sees it, and what you can ask of us. We follow Jordan's Personal Data Protection Law No. 24 of 2023.",
      "بسطة منصة لإنشاء المتاجر الإلكترونية وإدارتها، تديرها شركة بسطة المسجّلة في الأردن (رقم السجل التجاري {number}) ومقرّها عمّان. توضّح هذه السياسة ما نجمعه من بيانات شخصية، ولماذا نجمعها، ومن يطّلع عليها، وما الذي يحق لك أن تطلبه منّا. نلتزم بقانون حماية البيانات الشخصية الأردني رقم 24 لسنة 2023.",
    ),
    sections: [
      {
        title: bi("Who this policy is for", "لمن هذه السياسة"),
        body: [
          list(
            bi(
              "Merchants: people who create an account on Bastah to run a store. For your account and your store, Bastah decides how the data is used.",
              "التجّار: من ينشئ حسابًا في بسطة ليدير متجرًا. بالنسبة لحسابك ومتجرك، تحدّد بسطة كيفية استخدام البيانات.",
            ),
            bi(
              "Customers: people who visit a store on Bastah or order from it. Each store's merchant decides how their customers' data is used, and Bastah keeps and processes it on the merchant's behalf. Every store also has its own privacy page, and questions about an order go to that store first.",
              "العملاء: من يزور متجرًا على بسطة أو يطلب منه. يحدّد تاجر كل متجر كيفية استخدام بيانات عملائه، وتحفظها بسطة وتعالجها نيابةً عنه. ولكل متجر صفحة خصوصية خاصة به، والأسئلة المتعلقة بطلبٍ ما توجَّه إلى المتجر أولًا.",
            ),
          ),
        ],
      },
      {
        title: bi("What we collect from merchants", "ما نجمعه من التجّار"),
        body: [
          list(
            bi(
              "When you sign up: your name, email, Jordan mobile number and a password. We confirm your email with a code. Your password is never kept as you typed it: we keep only a one-way hash of it (scrypt), which can't be turned back into the password.",
              "عند إنشاء الحساب: اسمك وبريدك الإلكتروني ورقم هاتفك الأردني وكلمة مرور. نؤكّد بريدك برمز نرسله إليه. لا نحفظ كلمة المرور كما كتبتها أبدًا، بل نحفظ بصمة مشفّرة باتجاه واحد (scrypt) لا يمكن إرجاعها إلى كلمة المرور.",
            ),
            bi(
              "Details you choose to add in Settings: your date of birth, gender and city.",
              "بيانات تختار إضافتها في الإعدادات: تاريخ ميلادك وجنسك ومدينتك.",
            ),
            bi(
              "Your store: its name and link, design, products and prices, the pictures and files you upload, its pages, its delivery and payment choices, and the other settings you save.",
              "متجرك: اسمه ورابطه وتصميمه ومنتجاته وأسعاره، والصور والملفات التي ترفعها، وصفحاته، وخيارات التوصيل والدفع، وسائر الإعدادات التي تحفظها.",
            ),
            bi(
              "Papers you send us to check, such as proof for your own delivery courier.",
              "المستندات التي ترسلها إلينا للتحقق منها، مثل إثبات مندوب التوصيل الخاص بك.",
            ),
            bi(
              "Support tickets, bug reports and ideas you send us, with any pictures you attach.",
              "تذاكر الدعم وبلاغات الأخطاء والأفكار التي ترسلها إلينا، مع أي صور ترفقها.",
            ),
            bi(
              "A record of the main actions on your account (signing in and out, changing your password, email or store link), to help you and to keep the account safe. It never holds your products, orders or customers.",
              "سجلّ بأهم ما يجري على حسابك (تسجيل الدخول والخروج، وتغيير كلمة المرور أو البريد أو رابط المتجر)، لنساعدك ونحافظ على أمان حسابك. لا يتضمن هذا السجل منتجاتك أو طلباتك أو عملاءك أبدًا.",
            ),
          ),
        ],
      },
      {
        title: bi("What stores collect from their customers", "ما تجمعه المتاجر من عملائها"),
        body: [
          bi(
            "Bastah keeps these for the store's merchant, on the merchant's behalf:",
            "تحفظ بسطة هذه البيانات لتاجر المتجر ونيابةً عنه:",
          ),
          list(
            bi(
              "When you order: your name, mobile number, email if you give one, city and delivery address, any note you add, and what you bought.",
              "عند الطلب: اسمك ورقم هاتفك وبريدك الإلكتروني إن أدخلته، ومدينتك وعنوان التوصيل، وأي ملاحظة تضيفها، وما اشتريته.",
            ),
            bi(
              "Your basket, once you type an email or mobile at checkout, so the store can see baskets left without an order and email you a reminder (3 at most). Baskets untouched for 30 days are deleted.",
              "سلّتك، بعد أن تكتب بريدًا أو رقم هاتف عند إتمام الطلب، ليرى المتجر السلال التي تُركت دون طلب ويرسل إليك تذكيرًا بالبريد (3 مرات على الأكثر). تُحذف السلال التي لم تتغيّر منذ 30 يومًا.",
            ),
            bi(
              "Your email, if you join a store's newsletter or ask to be told when a product is back in stock. The merchant sees only how many people signed up, never the addresses: Bastah uses them only to send the store's emails, and each email has a link to stop them.",
              "بريدك الإلكتروني، إن اشتركت في النشرة البريدية لمتجر أو طلبت إشعارك عند توفّر منتج. لا يرى التاجر إلا عدد المشتركين دون عناوينهم، وتستخدمها بسطة فقط لإرسال رسائل المتجر، وفي كل رسالة رابط لإيقافها.",
            ),
            bi(
              "A report you send us about a store, with your contact details if you give them.",
              "البلاغ الذي ترسله إلينا عن متجر، مع بيانات التواصل إن أدخلتها.",
            ),
            bi(
              "Visit counts: when you open a store's pages, Bastah counts the visit for its merchant without a cookie and without keeping your IP address. We keep only a code made from it that can't be traced back, and that changes every day and in every store. Detailed visit records are kept for 2 days, then only daily totals.",
              "عدد الزيارات: عندما تفتح صفحات متجر، تحسب بسطة الزيارة لتاجره دون ملفات تعريف ارتباط ودون حفظ عنوان IP الخاص بك. نحفظ فقط رمزًا مشتقًّا منه لا يمكن تتبّعه إليك، ويتغيّر كل يوم وفي كل متجر. تُحفظ سجلات الزيارة التفصيلية يومين، ثم المجاميع اليومية فقط.",
            ),
          ),
        ],
      },
      {
        title: bi("How we use it", "كيف نستخدمها"),
        body: [
          list(
            bi("To run your account and your store, and to take, show and deliver orders.", "لتشغيل حسابك ومتجرك، ولاستقبال الطلبات وعرضها وتوصيلها."),
            bi(
              "To know who owns each store and to reach you about your account and store, by email or by phone (including WhatsApp) when needed, for example about your documents, payments, reports from customers or your support tickets.",
              "لنعرف صاحب كل متجر ونتواصل معك بشأن حسابك ومتجرك، عبر البريد الإلكتروني أو الهاتف (ومنه واتساب) عند الحاجة، مثل مستنداتك أو المدفوعات أو بلاغات العملاء أو تذاكر الدعم.",
            ),
            bi(
              "To send the emails the service needs: sign-in and confirmation codes, password resets, notices about orders and support tickets, and each store's emails to its customers (order updates, basket reminders, newsletters, back-in-stock notices).",
              "لإرسال الرسائل التي تحتاجها الخدمة: رموز الدخول والتأكيد، واستعادة كلمة المرور، وإشعارات الطلبات وتذاكر الدعم، ورسائل كل متجر إلى عملائه (تحديثات الطلب، وتذكير السلّة، والنشرات، وإشعارات توفّر المنتجات).",
            ),
            bi(
              "To keep Bastah safe: limiting repeated sign-in attempts, spotting misuse, and checking stores that customers report.",
              "للحفاظ على أمان بسطة: الحدّ من محاولات الدخول المتكررة، وكشف إساءة الاستخدام، والتحقق من المتاجر التي يبلّغ عنها العملاء.",
            ),
            bi("To answer your support tickets.", "للردّ على تذاكر الدعم."),
            bi(
              "To work out the commission a merchant owes Bastah, send reminders about it, and, if it stays unpaid, claim it through the courts using the merchant's account details and order records.",
              "لاحتساب العمولة المستحقة على التاجر لبسطة، وإرسال التذكير بها، والمطالبة بها أمام المحاكم إذا بقيت غير مدفوعة، باستخدام بيانات حساب التاجر وسجلات طلباته.",
            ),
            bi(
              "To send merchants news from Bastah's team. You can pause or stop these from the link in any of them; emails about your account, such as codes and new orders, still come.",
              "لإرسال أخبار فريق بسطة إلى التجّار. يمكنك إيقافها مؤقتًا أو نهائيًا من الرابط الموجود في أيٍّ منها، وتبقى رسائل حسابك، مثل الرموز والطلبات الجديدة، تصلك.",
            ),
          ),
          bi(
            "We do not sell personal data, and we do not use advertising or tracking cookies.",
            "لا نبيع البيانات الشخصية، ولا نستخدم ملفات تعريف ارتباط إعلانية أو للتتبّع.",
          ),
        ],
      },
      {
        title: bi("Who else sees it", "من يطّلع عليها أيضًا"),
        body: [
          list(
            bi(
              "The merchant: sees the orders and customers of their own store only.",
              "التاجر: يرى طلبات متجره وعملاءه فقط.",
            ),
            bi(
              "Bastah's staff: a small team works in Bastah's staff console (Diwan), each with their own sign-in, an emailed code at every sign-in, and access limited by role. Their actions are logged. Staff see merchants' accounts and stores, and mostly counts about orders; they see a customer's name, phone and address only for orders delivered by Bastah Ship, so the order can be delivered.",
              "فريق بسطة: فريق صغير يعمل في لوحة موظفي بسطة (ديوان)، لكلٍّ منهم دخوله الخاص، مع رمز يصله بالبريد عند كل دخول، وصلاحيات محدودة بحسب دوره. تُسجَّل أعمالهم. يرى الفريق حسابات التجّار ومتاجرهم، وأعدادًا عن الطلبات في الغالب، ولا يرى اسم العميل وهاتفه وعنوانه إلا في الطلبات التي يوصلها شحن بسطة، كي يتمكن من توصيلها.",
            ),
            bi(
              "Couriers: for Bastah Ship orders, the courier gets what is needed to pick the order up and deliver it. A merchant who uses their own courier shares the order with them.",
              "مندوبو التوصيل: في طلبات شحن بسطة، يحصل المندوب على ما يلزم لاستلام الطلب وتوصيله. والتاجر الذي يستخدم مندوبه الخاص هو من يشارك الطلب معه.",
            ),
            bi(
              "Companies that help us run Bastah: Cloudflare, which carries traffic to Bastah and protects it from attacks, and Resend, which delivers Bastah's emails. They get only what they need for this.",
              "شركات تساعدنا في تشغيل بسطة: Cloudflare التي تنقل حركة الزيارات إلى بسطة وتحميها من الهجمات، وResend التي توصل رسائل بسطة البريدية. ولا تحصل إلا على ما تحتاجه لذلك.",
            ),
            bi("Authorities, when Jordanian law requires it.", "الجهات الرسمية، عندما يفرض القانون الأردني ذلك."),
          ),
        ],
      },
      {
        title: bi("How we protect it", "كيف نحميها"),
        body: [
          list(
            bi("Every connection to Bastah is encrypted (HTTPS).", "كل اتصال ببسطة مشفّر (HTTPS)."),
            bi(
              "Private data in our database (names, emails, phones, store data, orders, tickets and papers) is encrypted, with a key kept outside the database.",
              "البيانات الخاصة في قاعدة بياناتنا (الأسماء والبريد والهواتف وبيانات المتاجر والطلبات والتذاكر والمستندات) مشفّرة، بمفتاح يُحفظ خارج قاعدة البيانات.",
            ),
            bi("Passwords are kept only as a one-way hash.", "تُحفظ كلمات المرور كبصمة مشفّرة باتجاه واحد فقط."),
            bi(
              "You can turn on 2-step sign-in: a code sent to your email at every sign-in.",
              "يمكنك تفعيل الدخول بخطوتين: رمز يُرسل إلى بريدك عند كل تسجيل دخول.",
            ),
            bi(
              "An account is signed in on one device at a time: signing in on another one signs the first out.",
              "يبقى الحساب مسجّلًا على جهاز واحد في كل مرة: تسجيل الدخول من جهاز آخر يُخرج الجهاز الأول.",
            ),
          ),
          bi(
            "No system is perfectly safe. If a breach affects your data, we will tell you and the authorities as the law requires.",
            "لا يوجد نظام آمن تمامًا. إذا تعرّضت بياناتك لاختراق، فسنُبلغك ونُبلغ الجهات المختصة وفق ما يفرضه القانون.",
          ),
        ],
      },
      {
        title: bi("Cookies and your browser", "ملفات تعريف الارتباط ومتصفحك"),
        body: [
          list(
            bi("A sign-in cookie that keeps you signed in, for up to 60 days.", "ملف تعريف ارتباط لتسجيل الدخول يُبقيك مسجّلًا لمدة تصل إلى 60 يومًا."),
            bi("Short-lived cookies while you sign up or enter a code.", "ملفات قصيرة الأجل أثناء إنشاء الحساب أو إدخال رمز."),
            bi("A cookie that remembers the language you chose, for a year.", "ملف يتذكّر اللغة التي اخترتها، لمدة سنة."),
            bi(
              "Your light or dark choice, a store's basket, and, while you are signed in, a working copy of your store are kept in your browser. Logging out removes your store's copy.",
              "يُحفظ في متصفحك اختيارك للوضع الفاتح أو الداكن، وسلّة التسوّق في المتجر، ونسخة عمل من متجرك أثناء تسجيل دخولك. تسجيل الخروج يحذف نسخة متجرك.",
            ),
          ),
          bi("There are no advertising or analytics cookies.", "لا توجد ملفات تعريف ارتباط إعلانية أو تحليلية."),
        ],
      },
      {
        title: bi("How long we keep it", "مدة الاحتفاظ بها"),
        body: [
          list(
            bi("Your account and store: while your account is open.", "حسابك ومتجرك: ما دام حسابك مفتوحًا."),
            bi(
              "Orders: while your account is open. Archiving an order only hides it from your order board; no order is ever deleted automatically.",
              "الطلبات: ما دام حسابك مفتوحًا. أرشفة الطلب تُخفيه من لوحة الطلبات فقط، ولا يُحذف أيّ طلب تلقائيًا.",
            ),
            bi(
              "Customers' names, phone numbers and addresses on orders: 3 years from the order, then they are erased. The order's items, amounts and date stay, so the store's records and reports still add up.",
              "أسماء العملاء وأرقام هواتفهم وعناوينهم في الطلبات: 3 سنوات من تاريخ الطلب، ثم تُمحى. وتبقى أصناف الطلب ومبالغه وتاريخه كي تبقى سجلات المتجر وتقاريره صحيحة.",
            ),
            bi("Baskets left without an order: 30 days.", "السلال المتروكة دون طلب: 30 يومًا."),
            bi("Detailed visit records: 2 days; after that only daily totals.", "سجلات الزيارة التفصيلية: يومان، ثم المجاميع اليومية فقط."),
            bi(
              "Where you signed in from, kept as a code and never as your address: 90 days, to spot sign-ins from unusual places.",
              "الأماكن التي سجّلت الدخول منها، محفوظة كرمز وليس كعنوان: 90 يومًا، لكشف محاولات الدخول من أماكن غير معتادة.",
            ),
          ),
          bi(
            "When you ask us to close your account, you can first download all your orders in one file. We keep your data for 90 days in case you come back, then delete it, except what the law requires us to keep.",
            "عندما تطلب منّا إغلاق حسابك، يمكنك أولًا تنزيل كل طلباتك في ملف واحد. ونحتفظ ببياناتك 90 يومًا في حال عدت، ثم نحذفها، باستثناء ما يُلزمنا القانون بالاحتفاظ به.",
          ),
        ],
      },
      {
        title: bi("Your rights", "حقوقك"),
        body: [
          bi(
            "Under Jordan's Personal Data Protection Law you can ask to know what data we hold about you, get a copy, correct it, have it deleted, withdraw your consent (for example to marketing emails), or object to how it is used.",
            "بموجب قانون حماية البيانات الشخصية الأردني، يحق لك أن تطلب معرفة البيانات التي نحتفظ بها عنك، والحصول على نسخة منها، وتصحيحها، وحذفها، وسحب موافقتك (على الرسائل التسويقية مثلًا)، والاعتراض على طريقة استخدامها.",
          ),
          bi(
            "Merchants can change most of their details themselves in Settings. Customers should ask the store first, since the merchant decides about their data; you can also write to us at {email}. You may also complain to the authority responsible for personal data protection in Jordan.",
            "يستطيع التاجر تعديل معظم بياناته بنفسه من الإعدادات. أما العميل فيتوجّه إلى المتجر أولًا لأن التاجر هو من يقرّر بشأن بياناته، ويمكنه أيضًا مراسلتنا على {email}. كما يحق لك تقديم شكوى إلى الجهة المسؤولة عن حماية البيانات الشخصية في الأردن.",
          ),
        ],
      },
      {
        title: bi("Changes to this policy", "التغييرات على هذه السياسة"),
        body: [
          bi(
            "When we change this policy, we update this page and the date at the top. We tell merchants about important changes by email or in their dashboard.",
            "عندما نغيّر هذه السياسة، نحدّث هذه الصفحة والتاريخ في أعلاها. ونُبلغ التجّار بالتغييرات المهمة عبر البريد أو في لوحة التحكم.",
          ),
        ],
      },
      {
        title: bi("Contact us", "تواصل معنا"),
        body: [
          bi(
            "Bastah, Amman, Jordan. Commercial registration {number}. Email: {email}.",
            "بسطة، عمّان، الأردن. رقم السجل التجاري {number}. البريد الإلكتروني: {email}.",
          ),
        ],
      },
    ],
  },

  terms: {
    updated: "2026-12-12",
    title: bi("Terms and conditions", "الشروط والأحكام"),
    description: bi(
      "The terms for using Bastah to create an account and run an online store: accounts, what merchants sell, payments, Bastah's commission, delivery, suspension and the law that applies.",
      "شروط استخدام بسطة لإنشاء حساب وإدارة متجر إلكتروني: الحسابات، وما يبيعه التجّار، والدفع، وعمولة بسطة، والتوصيل، والإيقاف، والقانون المعمول به.",
    ),
    intro: bi(
      "These terms apply when you use Bastah to create an account and run an online store. Bastah is run by Bastah, a company registered in Jordan (commercial registration {number}) and based in Amman. By creating an account you agree to these terms and to our {privacy}.",
      "تسري هذه الشروط عند استخدامك بسطة لإنشاء حساب وإدارة متجر إلكتروني. تدير بسطة شركة بسطة المسجّلة في الأردن (رقم السجل التجاري {number}) ومقرّها عمّان. بإنشائك حسابًا فإنك توافق على هذه الشروط وعلى {privacy}.",
    ),
    sections: [
      {
        title: bi("What Bastah is", "ما هي بسطة"),
        body: [
          bi(
            "Bastah lets you build an online store at Bastah's address followed by your store's link, take orders, and manage your products, delivery and marketing. Bastah is the platform, not the seller: each sale is between the store's merchant and the customer. We keep improving Bastah, so features may change.",
            "تتيح لك بسطة إنشاء متجر إلكتروني على عنوان بسطة متبوعًا برابط متجرك، واستقبال الطلبات، وإدارة منتجاتك والتوصيل والتسويق. بسطة هي المنصة وليست البائع: كل عملية بيع تتم بين تاجر المتجر والعميل. نطوّر بسطة باستمرار، لذا قد تتغيّر بعض الميزات.",
          ),
        ],
      },
      {
        title: bi("Your account", "حسابك"),
        body: [
          list(
            bi("Give true details: your name, email and Jordan mobile number.", "أدخل بيانات صحيحة: اسمك وبريدك الإلكتروني ورقم هاتفك الأردني."),
            bi(
              "Keep your password to yourself. You are responsible for what is done with your account; we recommend turning on 2-step sign-in.",
              "احتفظ بكلمة المرور لنفسك. أنت مسؤول عمّا يتم عبر حسابك، وننصحك بتفعيل الدخول بخطوتين.",
            ),
            bi("Tell us at once at {email} if you think someone else used your account.", "أبلغنا فورًا على {email} إذا اعتقدت أن شخصًا آخر استخدم حسابك."),
            bi(
              "We may ask for your ID and your commercial registration before your store can sell, and keep them as the record of who runs the store.",
              "قد نطلب هويتك وسجلك التجاري قبل أن يبدأ متجرك بالبيع، ونحتفظ بهما سجلًّا لمن يدير المتجر.",
            ),
          ),
        ],
      },
      {
        title: bi("Your store and what you sell", "متجرك وما تبيعه"),
        body: [
          list(
            bi(
              "Sell only goods and services that are lawful in Jordan. No fake, stolen or banned goods, and no misleading descriptions or pictures.",
              "بِع فقط السلع والخدمات المسموح بها قانونًا في الأردن. لا سلع مقلّدة أو مسروقة أو محظورة، ولا أوصاف أو صور مضلّلة.",
            ),
            bi("Keep your prices and product details accurate. Prices are in Jordanian dinars.", "حافظ على دقة أسعارك وتفاصيل منتجاتك. الأسعار بالدينار الأردني."),
            bi(
              "Deliver what you sell as promised, with Bastah Ship, your own courier, or pickup from your store.",
              "سلّم ما تبيعه كما وعدت، عبر شحن بسطة أو مندوبك الخاص أو الاستلام من متجرك.",
            ),
            bi(
              "Follow Jordan's consumer protection law with your customers, including refunds and honest advertising.",
              "التزم بقانون حماية المستهلك الأردني مع عملائك، بما في ذلك الاسترداد والإعلان الصادق.",
            ),
            bi(
              "Publish a return policy and keep to it. Your store starts with return, terms and privacy pages that you can edit; what they say is your responsibility.",
              "انشر سياسة إرجاع والتزم بها. يبدأ متجرك بصفحات للإرجاع والشروط والخصوصية يمكنك تعديلها، وأنت مسؤول عن مضمونها.",
            ),
            bi(
              "Use your customers' details only to serve their orders and for messages they can stop, in line with the law and your store's privacy page.",
              "استخدم بيانات عملائك فقط لخدمة طلباتهم ولرسائل يمكنهم إيقافها، وفق القانون وصفحة الخصوصية في متجرك.",
            ),
            bi(
              "Your store's link can't be offensive or look like one of Bastah's own pages.",
              "لا يجوز أن يكون رابط متجرك مسيئًا أو أن يشبه إحدى صفحات بسطة نفسها.",
            ),
          ),
        ],
      },
      {
        title: bi("Payments", "الدفع"),
        body: [
          bi(
            "Customers pay the merchant directly, in the ways the store offers: cash on delivery, a CliQ transfer to the merchant's own account, and later card or Apple Pay through the merchant's own payment account. Bastah never receives or holds customers' money. The merchant confirms when a payment has arrived, and refunds are between the merchant and the customer. Bastah does not ask for or keep customers' card details.",
            "يدفع العملاء للتاجر مباشرة بالطرق التي يوفّرها المتجر: الدفع عند الاستلام، أو التحويل عبر كليك (CliQ) إلى حساب التاجر نفسه، ولاحقًا البطاقة أو Apple Pay عبر حساب الدفع الخاص بالتاجر. لا تستلم بسطة أموال العملاء ولا تحتفظ بها. يؤكّد التاجر وصول الدفعة، والاسترداد يتم بين التاجر والعميل. لا تطلب بسطة بيانات بطاقات العملاء ولا تحتفظ بها.",
          ),
          bi(
            "Your store starts with cash on delivery, and CliQ opens with your store's Bastah Card once your store has delivered enough orders; your dashboard shows your card and how many delivered orders are left. Card (Visa and Mastercard) and Apple Pay are coming later, and will also need approval from your own payment provider. The Bastah Card is your store's level on Bastah, not a payment card. We may change these numbers; we tell you first, and a way to pay you already have stays open.",
            "يبدأ متجرك بالدفع عند الاستلام، ويُفتح كليك مع «بطاقة بسطة» الخاصة بمتجرك عندما يسلّم متجرك عددًا كافيًا من الطلبات، وتعرض لوحة تحكمك بطاقتك وعدد الطلبات المُسلَّمة المتبقية. أما البطاقة (Visa وMastercard) وApple Pay فستتوفّر لاحقًا، وستحتاج أيضًا إلى موافقة مزوّد الدفع الخاص بك. و«بطاقة بسطة» هي مستوى متجرك على بسطة، وليست بطاقة دفع. قد نغيّر هذه الأعداد، ونُبلغك قبل ذلك، وتبقى طريقة الدفع التي فُتحت لك مفتوحة.",
          ),
        ],
      },
      {
        title: bi("Bastah's commission", "عمولة بسطة"),
        body: [
          list(
            bi(
              "Bastah charges a commission on each order your store delivers, at the rate shown in your dashboard when the order is placed. An order cancelled before delivery has no commission.",
              "تتقاضى بسطة عمولة عن كل طلب يسلّمه متجرك، بالنسبة الظاهرة في لوحة تحكمك وقت تقديم الطلب. ولا عمولة على طلب أُلغي قبل تسليمه.",
            ),
            bi(
              "Because customers pay you directly, you pay Bastah its commission yourself, within 72 hours, in the ways shown in your dashboard. The 72 hours start when your store's return period for the order ends; if your store has no return period, they start when the order is delivered. If the customer returns the order within the return period, no commission is due on it. The dashboard shows what you owe and the time left to pay.",
              "لأن العملاء يدفعون لك مباشرة، تدفع أنت عمولة بسطة خلال 72 ساعة، بالطرق الظاهرة في لوحة تحكمك. وتبدأ الـ72 ساعة عند انتهاء فترة الإرجاع في متجرك لهذا الطلب، فإن لم تكن لمتجرك فترة إرجاع تبدأ عند تسليم الطلب. وإذا أعاد العميل الطلب خلال فترة الإرجاع فلا عمولة عليه. وتعرض لوحة التحكم ما عليك والوقت المتبقي للدفع.",
            ),
            bi(
              "Commission is subject to sales tax as Jordanian law requires, and Bastah gives you a tax invoice for every payment. If the law requires you to withhold income tax from a commission, send us the withholding certificate; without it, the full amount stays due.",
              "تخضع العمولة لضريبة المبيعات وفق القانون الأردني، وتصدر لك بسطة فاتورة ضريبية عن كل دفعة. وإذا أوجب القانون عليك اقتطاع ضريبة دخل من العمولة، أرسل إلينا شهادة الاقتطاع، وإلا يبقى المبلغ كاملًا مستحقًّا.",
            ),
            bi(
              "If you think a commission is wrong, for example for an order that was returned, write to us at {email} within 14 days of the order being delivered, before it falls due if you can. We check it against the order and correct it if it is wrong.",
              "إذا رأيت أن عمولة ما غير صحيحة، مثلًا عن طلب أُرجع، راسلنا على {email} خلال 14 يومًا من تسليم الطلب، وقبل موعد استحقاقها إن أمكن. نراجعها مع الطلب ونصحّحها إن كانت خاطئة.",
            ),
            bi(
              "The orders your store marks as delivered, and the records Bastah keeps of them, are the basis of the commission you owe.",
              "الطلبات التي يحدّدها متجرك على أنها مُسلَّمة، والسجلات التي تحتفظ بها بسطة عنها، هي أساس العمولة المستحقة عليك.",
            ),
          ),
        ],
      },
      {
        title: bi("When a commission is not paid", "عند عدم دفع العمولة"),
        body: [
          list(
            bi(
              "When the 72 hours pass, the commission is overdue without any further notice being needed. We still remind you, and give you a grace period of 7 days to pay.",
              "عند انتهاء الـ72 ساعة تصبح العمولة متأخرة دون حاجة إلى إنذار أو إخطار آخر. ومع ذلك نذكّرك، ونمنحك مهلة سماح مدتها 7 أيام للدفع.",
            ),
            bi(
              "If the commission is still unpaid after the grace period, Bastah may stop new ways to pay from opening, then pause your store until it is paid. We tell you before your store is paused. Your orders, products and customers' details stay safe: you can still sign in to your dashboard to see and download them, and the store opens again once you pay.",
              "إذا بقيت العمولة غير مدفوعة بعد مهلة السماح، يحق لبسطة إيقاف فتح طرق دفع جديدة، ثم إيقاف متجرك مؤقتًا حتى الدفع. ونُبلغك قبل إيقاف متجرك. تبقى طلباتك ومنتجاتك وبيانات عملائك محفوظة: يمكنك الدخول إلى لوحة تحكمك لعرضها وتنزيلها، ويعود متجرك عند الدفع.",
            ),
            bi(
              "Bastah may also claim the unpaid amount through the competent Jordanian courts, and enforce the judgment through the Execution Department, together with the costs and fees the court awards. To do so, Bastah may use your account details and the records of your orders and payments.",
              "ويحق لبسطة أيضًا المطالبة بالمبلغ غير المدفوع أمام المحاكم الأردنية المختصة، وتنفيذ الحكم عبر دائرة التنفيذ، مع الرسوم والمصاريف التي تحكم بها المحكمة. ولهذا الغرض يحق لبسطة استخدام بيانات حسابك وسجلات طلباتك ودفعاتك.",
            ),
            bi(
              "Closing your account or your store does not cancel a commission you already owe.",
              "إغلاق حسابك أو متجرك لا يُسقط عمولة مستحقة عليك.",
            ),
          ),
        ],
      },
      {
        title: bi("Bastah Ship and couriers", "شحن بسطة ومندوبو التوصيل"),
        body: [
          list(
            bi(
              "Bastah Ship is Bastah's delivery service in the cities it serves, at the price shown in your dashboard. Bastah's team marks each order delivered or not delivered, and you see it on the order.",
              "شحن بسطة هو خدمة التوصيل التابعة لبسطة في المدن التي يخدمها، بالسعر الظاهر في لوحة تحكمك. يحدّد فريق بسطة لكل طلب ما إذا سُلّم أو لم يُسلَّم، وتظهر لك الحالة على الطلب.",
            ),
            bi(
              "To offer home delivery with your own courier, send us proof for that courier first: customers can choose it once Bastah's team approves it. You are responsible for your own courier.",
              "لتوفير التوصيل إلى المنزل عبر مندوبك الخاص، أرسل إلينا إثباتًا لهذا المندوب أولًا: يمكن للعملاء اختياره بعد موافقة فريق بسطة. وأنت المسؤول عن مندوبك.",
            ),
          ),
        ],
      },
      {
        title: bi("Content and ownership", "المحتوى والملكية"),
        body: [
          bi(
            "What you put in your store (text, pictures, logos, products) stays yours. You allow Bastah to store, copy and show it as needed to run your store, for example showing your pictures in your store and in previews of links to it. Only upload what you have the right to use.",
            "ما تضعه في متجرك (النصوص والصور والشعارات والمنتجات) يبقى ملكك. وتسمح لبسطة بحفظه ونسخه وعرضه بالقدر اللازم لتشغيل متجرك، مثل عرض صورك في متجرك وفي معاينات روابطه. لا ترفع إلا ما يحق لك استخدامه.",
          ),
          bi(
            "Bastah's name, logo, themes and software belong to Bastah. Using a theme lets you use it in your store; it does not make it yours.",
            "اسم بسطة وشعارها وثيماتها وبرمجياتها ملك لبسطة. استخدامك لثيم يتيح لك استعماله في متجرك، ولا يجعله ملكًا لك.",
          ),
        ],
      },
      {
        title: bi("What is not allowed", "ما هو غير مسموح"),
        body: [
          list(
            bi("Pretending to be Bastah, or using a store to collect passwords or payment details by deceit.", "انتحال صفة بسطة، أو استخدام متجر لجمع كلمات المرور أو بيانات الدفع بالخداع."),
            bi("Sending spam, or messages to people who did not agree to get them.", "إرسال رسائل مزعجة، أو رسائل لأشخاص لم يوافقوا على تلقّيها."),
            bi("Attacking, overloading or copying Bastah in bulk, or getting into what isn't yours.", "مهاجمة بسطة أو إثقالها أو نسخها على نطاق واسع، أو الدخول إلى ما لا يخصّك."),
          ),
        ],
      },
      {
        title: bi("Suspension", "الإيقاف"),
        body: [
          bi(
            "Bastah may suspend a store or an account that breaks these terms or the law, including after checking reports from customers, or that leaves a commission unpaid after the grace period. A suspended store can't be visited, and you can contact us at {email} about it. You can pause your own store at any time, and you can ask us to close your account.",
            "يحق لبسطة إيقاف متجر أو حساب يخالف هذه الشروط أو القانون، بما في ذلك بعد التحقق من بلاغات العملاء، أو يترك عمولة غير مدفوعة بعد مهلة السماح. لا يمكن زيارة المتجر الموقوف، ويمكنك التواصل معنا بشأنه على {email}. ويمكنك إيقاف متجرك مؤقتًا في أي وقت، وأن تطلب منّا إغلاق حسابك.",
          ),
        ],
      },
      {
        title: bi("Limits of our responsibility", "حدود مسؤوليتنا"),
        body: [
          bi(
            "We work to keep Bastah running and your data safe, but we can't promise it will never be interrupted. Bastah is not a party to sales between merchants and customers, and is not responsible for the goods, their delivery by a merchant's own courier, or what a store says about them. As far as the law allows, Bastah is not liable for indirect losses such as lost profits.",
            "نعمل على إبقاء بسطة متاحة وبياناتك آمنة، لكن لا يمكننا أن نضمن عدم انقطاعها أبدًا. بسطة ليست طرفًا في البيع بين التجّار والعملاء، وليست مسؤولة عن السلع، ولا عن توصيلها عبر مندوب التاجر الخاص، ولا عمّا يقوله المتجر عنها. وفي الحدود التي يسمح بها القانون، لا تتحمّل بسطة المسؤولية عن الخسائر غير المباشرة مثل فوات الأرباح.",
          ),
        ],
      },
      {
        title: bi("Changes to these terms", "التغييرات على هذه الشروط"),
        body: [
          bi(
            "When we change these terms, we update this page and the date at the top, and tell merchants about important changes by email or in their dashboard. A change to the commission rate or to the time to pay applies only to orders placed at least 30 days after we tell you; if you don't accept it, you can close your store before then and pay only what was already due. Using Bastah after a change means you accept the new terms.",
            "عندما نغيّر هذه الشروط، نحدّث هذه الصفحة والتاريخ في أعلاها، ونُبلغ التجّار بالتغييرات المهمة عبر البريد أو في لوحة التحكم. ولا يسري تغيير نسبة العمولة أو مدة الدفع إلا على الطلبات المقدَّمة بعد 30 يومًا على الأقل من إبلاغك، وإن لم تقبله يمكنك إغلاق متجرك قبل ذلك ودفع ما كان مستحقًّا فقط. استمرارك في استخدام بسطة بعد التغيير يعني قبولك للشروط الجديدة.",
          ),
        ],
      },
      {
        title: bi("Law and courts", "القانون والمحاكم"),
        body: [
          bi(
            "These terms are governed by the laws of the Hashemite Kingdom of Jordan, and the courts of Amman decide any dispute about them. You accept them electronically when you create your account; Bastah keeps a record of that acceptance (the version, date and time), and it binds you as a signed contract would. If the Arabic and English texts differ, the Arabic text applies.",
            "تخضع هذه الشروط لقوانين المملكة الأردنية الهاشمية، وتختص محاكم عمّان بالنظر في أي نزاع بشأنها. تقبل هذه الشروط إلكترونيًا عند إنشاء حسابك، وتحتفظ بسطة بسجلّ لهذا القبول (النسخة والتاريخ والوقت)، ويُلزمك كما يُلزمك العقد الموقّع. وإذا اختلف النصّان العربي والإنجليزي، يُعتمد النص العربي.",
          ),
        ],
      },
      {
        title: bi("Contact us", "تواصل معنا"),
        body: [
          bi(
            "Bastah, Amman, Jordan. Commercial registration {number}. Email: {email}.",
            "بسطة، عمّان، الأردن. رقم السجل التجاري {number}. البريد الإلكتروني: {email}.",
          ),
        ],
      },
    ],
  },
};
