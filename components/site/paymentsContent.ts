import { bi, type Bi } from "./words";

/* The words of the Payments page (/solutions/payments and /en/solutions/payments, components/site/payments.tsx), in both
   languages. Plain data, so the page's server files read the title and description for its metadata.
   The approved mock-up's words, as written (Dukkan-Dashboard-Redesign payments.html / payments-en.html, owner's decision
   7 Dec 2026), with its Visa, Apple Pay and CliQ logos. */

export const PAYMENTS_META = {
  title: bi("Payments", "المدفوعات"),
  description: bi(
    "Accept Visa, Apple Pay, CliQ and cash on delivery in your Dukkan store. Activate payments within a day, with payouts after the customer’s return period ends, or after one day.",
    "اقبل الدفع بفيزا وابل باي وكليك والدفع عند الاستلام في متجرك على دكان. فعّل المدفوعات خلال يوم واحد، وتصلك المبالغ بعد انتهاء فترة الإرجاع لدى الزبون أو بعد يوم واحد.",
  ),
};

type Row = { eyebrow: Bi; title: Bi; points: Bi[] };

export const PAYMENTS = {
  crumb: bi("Payments", "المدفوعات"),
  eyebrow: bi("Payments", "المدفوعات"),
  title: { before: bi("Familiar payment methods your customers already", "طرق دفع مألوفة"), highlight: bi("trust", "يثق"), after: bi(".", "بها عملاؤك.") },
  lead: bi("Cards, wallets and local payment methods, in one store. Activate payments within a day.", "بطاقات ومحافظ إلكترونية ووسائل دفع محلية، في متجر واحد. فعّل المدفوعات خلال يوم واحد."),
  shotAlt: bi("Order management in Dukkan", "إدارة الطلبات في دكان"),
  checkout: {
    eyebrow: bi("At checkout", "عند الدفع"),
    title: bi("Every way your customer likes to pay.", "كل طريقة دفع يعرفها عميلك."),
    points: [
      bi("Visa and Apple Pay for cards and wallets.", "فيزا وابل باي للبطاقات والمحافظ."),
      bi("CliQ for instant transfers.", "كليك للتحويل الفوري."),
      bi("Cash on delivery for those who prefer it.", "الدفع عند الاستلام لمن يفضّله."),
      bi("Buy directly, with no account needed.", "شراء مباشر دون تعقيد أو إنشاء حساب."),
    ],
  } satisfies Row,
  /* the checkout picture: the mock-up's four ways, its total and its button's words for each way */
  picker: {
    title: bi("Choose a payment method", "اختر طريقة الدفع"),
    visa: bi("Visa", "Visa"),
    ap: bi("Apple Pay", "Apple Pay"),
    cliq: bi("CliQ", "كليك"),
    cod: bi("Cash on delivery", "الدفع عند الاستلام"),
    /* the cash on delivery tile's short words (the Arabic tile says only «عند الاستلام») */
    codTile: bi("Cash on delivery", "عند الاستلام"),
    total: bi("Total", "الإجمالي"),
    amount: bi("23.00 JOD", "23.00 د.أ"),
    button: {
      visa: bi("Pay 23.00 JOD by card", "ادفع 23.00 د.أ بالبطاقة"),
      ap: bi("Pay 23.00 JOD", "ادفع 23.00 د.أ"),
      cliq: bi("Send 23.00 JOD with CliQ", "حوّل 23.00 د.أ عبر كليك"),
      cod: bi("Place order, pay on delivery", "أكّد الطلب، وادفع عند الاستلام"),
    },
    done: bi("Done, your order is in", "تم، وصل طلبك"),
  },
  money: {
    eyebrow: bi("Your money", "أموالك"),
    title: bi("Your money arrives after the return period, or after one day.", "تصلك أموالك بعد انتهاء فترة الإرجاع، أو بعد يوم واحد."),
    points: [
      bi("Activate payments within a day.", "فعّل المدفوعات خلال يوم واحد."),
      bi("See paid and cash on delivery orders in one place.", "تابع المدفوع والدفع عند الاستلام في مكان واحد."),
      bi("A payments report inside your store reports.", "تقرير مدفوعات ضمن تقارير متجرك."),
    ],
  } satisfies Row,
  /* «مدفوعات دكان»: the mock-up's report picture and its amounts */
  report: {
    label: bi("Dukkan payments", "مدفوعات دكان"),
    sub: bi("Total this week", "المجموع هذا الأسبوع"),
    currency: bi("JOD", "د.أ"),
    names: { visa: bi("Visa", "فيزا"), ap: bi("Apple Pay", "ابل باي"), cliq: bi("CliQ", "كليك"), cod: bi("Cash on delivery", "الدفع عند الاستلام") },
    toConfirm: bi("To confirm", "بانتظار التأكيد"),
    rows: [
      { kind: "visa" as const, amount: 37 },
      { kind: "ap" as const, amount: 24.5 },
      { kind: "cliq" as const, amount: 61 },
      { kind: "cod" as const, amount: 18.5 },
    ],
  },
  faq: [
    {
      q: bi("Which payment methods can my customers use?", "ما طرق الدفع التي يستطيع عملائي استخدامها؟"),
      a: bi(
        "Visa, Apple Pay, CliQ and cash on delivery: cards, wallets and local payment methods your customers already know and trust.",
        "فيزا وابل باي وكليك والدفع عند الاستلام، أي بطاقات ومحافظ إلكترونية ووسائل دفع محلية يعرفها عملاؤك ويثقون بها.",
      ),
    },
    {
      q: bi("When do I get my sales money?", "متى تصلني المبيعات؟"),
      a: bi("After the customer’s return period ends, or after one day.", "بعد انتهاء فترة الإرجاع لدى الزبون، أو بعد يوم واحد."),
    },
    {
      q: bi("How much does it cost to create a store on Dukkan?", "كم تكلفة إنشاء متجر على دكان؟"),
      a: bi(
        "You can start free, and your first 5 orders are free. Some ready made themes in the theme store are paid; for example the Misk theme is 19.99 JOD.",
        "يمكنك أن تبدأ مجانًا، وأول 5 طلبات مجانية. بعض الثيمات الجاهزة في متجر الثيمات مدفوعة، فمثلًا ثيم «مِسك» سعره 19.99 د.أ.",
      ),
    },
    {
      q: bi("Can my customers buy without creating an account?", "هل يستطيع عملائي الشراء بدون إنشاء حساب؟"),
      a: bi(
        "Yes. Customers buy directly, with no account needed, and can sign in with their mobile number or email.",
        "نعم. الشراء مباشر دون تعقيد أو إنشاء حساب، ويمكن للعميل تسجيل الدخول برقم جواله أو ببريده الإلكتروني.",
      ),
    },
  ],
};
