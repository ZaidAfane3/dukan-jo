import type { Lang } from "./content";
import type { GuideKey } from "./welcomeGuidePages";

/* The welcome guide's words (WelcomeGuideCard.tsx). They say nothing that hangs on a plan or a Diwan number. Two of them name
   something Diwan can switch off (both are on by default), so change the card with the switch: "pages" the policies
   Bastah fills (info_pages.auto), "marketing" free delivery (discount_features.ship). A page renamed in the menu has its
   title changed here too. */

type Step = { title: string; text: string };
const steps: Record<Lang, Record<GuideKey, Step>> = {
  ar: {
    home: { title: "الرئيسية: متجرك بنظرة واحدة", text: "أهلًا بك في بسطة! سنعرّفك على لوحة التحكم في 9 خطوات قصيرة. هنا ترى زوار متجرك وطلباتك ومبيعاتك، وتبدأ الأرقام بالظهور مع أول الزوار والطلبات." },
    orders: { title: "الطلبات: من الطلب حتى باب العميل", text: "تصل طلبات متجرك إلى هنا. انقل كل طلب من مرحلة إلى التي بعدها حتى يصل إلى العميل. ويمكنك إضافة طلب بنفسك، مثل طلب جاءك على واتساب." },
    products: { title: "المنتجات: كل ما تبيعه", text: "أضف منتجاتك هنا مع الصور والسعر والكمية والمقاسات. تنقص الكمية تلقائيًا مع كل طلب من متجرك." },
    wallet: { title: "المحفظة: ما دفعه عملاؤك", text: "ترى هنا كم دفع عملاؤك وبأي طريقة. ومن هنا أيضًا تختار طرق الدفع التي تظهر لهم عند الطلب." },
    marketing: { title: "التسويق: بِع أكثر", text: "أنشئ أكواد خصم وتوصيلًا مجانيًا، وذكّر من ترك سلته، وأرسل حملات إلى عملائك. بعض الأدوات متاحة في باقات معيّنة، وستجد ذلك مكتوبًا عندها." },
    store: { title: "المتجر: شكله ورابطه وتوصيله", text: "غيّر ألوان متجرك وخطوطه وصوره من مصمّم المتجر، ويفتح في تبويب جديد. وفي القائمة نفسها رابط متجرك والثيمات وخيارات التوصيل." },
    pages: { title: "الصفحات التعريفية: ثقة العميل", text: "اكتب سياسة الإرجاع وسياسة الخصوصية والشروط، أو دع بسطة تملؤها من قوالبها. ويمكنك إضافة صفحات أخرى مثل «من نحن»." },
    reports: { title: "التقارير: اعرف ما ينجح", text: "تابع مبيعاتك وطلباتك، واعرف أكثر منتجاتك مبيعًا. اختر الفترة التي تريدها من أعلى الصفحة." },
    settings: { title: "الإعدادات والمساعدة", text: "هنا بيانات حسابك وكلمة المرور وباقتك. وإذا احتجت إلينا، فاضغط «المساعدة» فوق الإعدادات واكتب لنا. يمكنك إعادة هذه الجولة في أي وقت من قائمة الحساب." },
  },
  en: {
    home: { title: "Home: your store at a glance", text: "Welcome to Bastah! We'll show you around in 9 short steps. Here you see your visitors, orders and sales. The numbers fill in as your first visitors and orders come." },
    orders: { title: "Orders: from the order to the customer's door", text: "Your store's orders arrive here. Move each order from one stage to the next until it reaches the customer. You can also add an order yourself, like one you got on WhatsApp." },
    products: { title: "Products: everything you sell", text: "Add your products here with pictures, price, quantity and sizes. The quantity goes down by itself with every order from your store." },
    wallet: { title: "Wallet: what your customers paid", text: "See how much your customers paid and how they paid. This is also where you choose the payment methods they see at checkout." },
    marketing: { title: "Marketing: sell more", text: "Make discount codes and free delivery, remind customers who left their cart, and send campaigns. Some tools come with certain plans, and each one says so." },
    store: { title: "Store: its look, link and delivery", text: "Change your store's colors, fonts and pictures in the store designer. It opens in a new tab. The same menu has your store link, themes and delivery options." },
    pages: { title: "Info pages: help customers trust you", text: 'Write your return policy, privacy policy and terms, or let Bastah fill them from its templates. You can add other pages too, like "About us".' },
    reports: { title: "Reports: see what works", text: "Follow your sales and orders, and see your best sellers. Choose the period you want at the top of the page." },
    settings: { title: "Settings and Help", text: 'Your account details, password and plan are here. If you need us, press "Help" above Settings and write to us. You can take this tour again any time from the account menu.' },
  },
};

export const guideWords = {
  ar: {
    steps: steps.ar,
    next: "التالي",
    back: "السابق",
    skip: "تخطي",
    start: "ابدأ",
    count: (n: number, all: number) => `${n} من ${all}`,
    countLong: (n: number, all: number) => `الخطوة ${n} من ${all}`,
    inMenu: "تجدها في القائمة ☰",
    closed: "أُغلقت الجولة",
    closedSub: "تجدها في قائمة الحساب متى أردت.",
    again: "نكمل الجولة؟",
    againText: (n: number, all: number, page: string) => `وصلت إلى الخطوة ${n} من ${all}: ${page}.`,
    goOn: "أكمل الجولة",
  },
  en: {
    steps: steps.en,
    next: "Next",
    back: "Back",
    skip: "Skip",
    start: "Get started",
    count: (n: number, all: number) => `${n} of ${all}`,
    countLong: (n: number, all: number) => `Step ${n} of ${all}`,
    inMenu: "Find it in the menu ☰",
    closed: "Tour closed",
    closedSub: "You'll find it in the account menu any time.",
    again: "Continue the tour?",
    againText: (n: number, all: number, page: string) => `You reached step ${n} of ${all}: ${page}.`,
    goOn: "Continue",
  },
} satisfies Record<Lang, unknown>;
