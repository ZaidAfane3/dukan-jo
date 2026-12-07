import { bi, type Bi } from "./words";

/* The words of the Payments page (/solutions/payments and /en/solutions/payments, components/site/payments.tsx), in both
   languages. Plain data, so the page's server files read the title and description for its metadata.
   Only what the app does: a store's ways to pay are cash on delivery, CliQ and card (components/diwan/platformSettings.ts
   PAY_METHODS). Dukkan's team turns each one on or off in Diwan, and the merchant picks which of those his store offers
   (Delivery page, setup). No Visa / Apple Pay / wallets by name, no payout times. */

export const PAYMENTS_META = {
  title: bi("Payments", "المدفوعات"),
  description: bi(
    "CliQ, cash on delivery and card in your Dukkan store. Choose the ways to pay your store offers, and follow every payment in your orders and reports.",
    "كليك والدفع عند الاستلام والبطاقة في متجرك على دكان. اختر طرق الدفع التي يقدّمها متجرك، وتابع كل دفعة في طلباتك وتقاريرك.",
  ),
};

type Row = { eyebrow: Bi; title: Bi; points: Bi[] };

export const PAYMENTS = {
  crumb: bi("Payments", "المدفوعات"),
  eyebrow: bi("Payments", "المدفوعات"),
  title: { before: bi("Familiar payment methods your customers already", "طرق دفع مألوفة"), highlight: bi("trust", "يثق"), after: bi(".", "بها عملاؤك.") },
  lead: bi("CliQ, cash on delivery and card, in one store. You choose which of them your store offers.", "كليك والدفع عند الاستلام والبطاقة، في متجر واحد. وتختار أنت منها ما يقدّمه متجرك."),
  shotAlt: bi("Order management in Dukkan", "إدارة الطلبات في دكان"),
  checkout: {
    eyebrow: bi("At checkout", "عند الدفع"),
    title: bi("Ways to pay your customers already know.", "طرق دفع يعرفها عملاؤك."),
    points: [
      bi("CliQ for instant transfers.", "كليك للتحويل الفوري."),
      bi("Cash on delivery for those who prefer it, or cash when collecting from your store.", "الدفع عند الاستلام لمن يفضّله، أو نقدًا عند الاستلام من المتجر."),
      bi("Card, for customers who prefer to pay by card.", "البطاقة لمن يفضّل الدفع بها."),
      bi("Buy directly, with no account needed.", "شراء مباشر دون تعقيد أو إنشاء حساب."),
    ],
  } satisfies Row,
  picker: {
    title: bi("Choose a payment method", "اختر طريقة الدفع"),
    card: bi("Card", "البطاقة"),
    cliq: bi("CliQ", "كليك"),
    cod: bi("Cash on delivery", "الدفع عند الاستلام"),
    /* a made-up order's total, and the button's words for each way (the store's checkout button is "Place the order") */
    total: bi("Total", "الإجمالي"),
    amount: bi("23.00 JOD", "23.00 د.أ"),
    button: {
      cliq: bi("Place order, pay with CliQ", "أكّد الطلب، وادفع عبر كليك"),
      card: bi("Place order, pay by card", "أكّد الطلب، وادفع بالبطاقة"),
      cod: bi("Place order, pay on delivery", "أكّد الطلب، وادفع عند الاستلام"),
    },
    done: bi("Done, your order is in", "تم، وصل طلبك"),
  },
  money: {
    eyebrow: bi("Your money", "أموالك"),
    title: bi("Follow your store’s payments in one place.", "تابع مدفوعات متجرك في مكان واحد."),
    points: [
      bi("See paid and cash on delivery orders in one place.", "تابع المدفوع والدفع عند الاستلام في مكان واحد."),
      bi("A payment methods report inside your store reports.", "تقرير طرق الدفع ضمن تقارير متجرك."),
      bi("Dukkan’s team sets the ways to pay available; you choose which of them your store offers.", "يحدّد فريق دكان طرق الدفع المتاحة، وتختار أنت منها ما يقدّمه متجرك."),
    ],
  } satisfies Row,
  /* a picture of the report (made-up amounts, like the landing page's cards) */
  report: {
    label: bi("Payment methods used", "طرق الدفع المستخدمة"),
    sub: bi("This week", "هذا الأسبوع"),
    currency: bi("JOD", "د.أ"),
    rows: [
      { kind: "cliq" as const, amount: 61 },
      { kind: "card" as const, amount: 61.5 },
      { kind: "cod" as const, amount: 18.5 },
    ],
  },
  faq: [
    {
      q: bi("Which payment methods can my customers use?", "ما طرق الدفع التي يستطيع عملائي استخدامها؟"),
      a: bi(
        "CliQ, cash on delivery and card. Dukkan’s team sets which of them are available, and you choose which ones your customers see at checkout.",
        "كليك والدفع عند الاستلام والبطاقة. يحدّد فريق دكان المتاح منها، وتختار أنت ما يظهر لعملائك عند الدفع.",
      ),
    },
    {
      q: bi("How do customers pay with CliQ?", "كيف يدفع العميل عبر كليك؟"),
      a: bi(
        "After the customer places the order, your store sends them your CliQ alias to pay. Once the money arrives, you mark the order’s payment as received.",
        "بعد أن يؤكد العميل طلبه، يرسل له متجرك اسم كليك الخاص بك ليدفع. وعندما يصلك المبلغ، تسجّل دفعة الطلب كمستلمة.",
      ),
    },
    {
      q: bi("How much does it cost to create a store on Dukkan?", "كم تكلفة إنشاء متجر على دكان؟"),
      a: bi("You can start free. Some ready made themes in the theme store are paid.", "يمكنك أن تبدأ مجانًا. بعض الثيمات الجاهزة في متجر الثيمات مدفوعة."),
    },
    {
      q: bi("Can my customers buy without creating an account?", "هل يستطيع عملائي الشراء بدون إنشاء حساب؟"),
      a: bi("Yes. Customers buy directly, with no account needed: they write their name and how to reach them, and place the order.", "نعم. الشراء مباشر دون تعقيد أو إنشاء حساب: يكتب العميل اسمه ووسيلة التواصل معه ويؤكد طلبه."),
    },
  ],
};
