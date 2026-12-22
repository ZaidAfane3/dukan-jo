import { bi, type Bi } from "./words";

/* The words of the Shipping page (/solutions/shipping and /en/solutions/shipping, components/site/shipping.tsx), in both
   languages. Plain data, so the page's server files read the title and description for its metadata.
   The approved mock-up's words, as written (Dukkan-Dashboard-Redesign shipping.html / shipping-en.html, owner's decision
   7 Dec 2026). Where the mock-up holds a place for Bastah Ship's price and cities («بانتظار التأكيد»), the page shows
   them live from Diwan (platform setting "dukkan_ship", components/platformPublic.ts). */

export const SHIPPING_META = {
  title: bi("Shipping", "الشحن"),
  description: bi(
    "Bastah Ship is our own delivery at a flat price per order, or add the courier you already use. Track every order from pickup to the doorstep, from one dashboard.",
    "شحن بسطة توصيل خاص بسعر ثابت لكل طلب، أو أضف شركة التوصيل التي تعمل معها. تتبّع كل طلب من الاستلام حتى باب البيت، من لوحة واحدة.",
  ),
};

type Row = { eyebrow: Bi; title: Bi; points: Bi[] };

export const SHIPPING = {
  crumb: bi("Shipping", "الشحن"),
  eyebrow: bi("Shipping", "الشحن"),
  title: { before: bi("From your store to the", "من المتجر حتى"), highlight: bi("doorstep", "باب البيت"), after: bi(".", ".") },
  lead: bi(
    "Bastah Ship: our own delivery at a flat price per order. Already have a courier? Add them and keep working together.",
    "شحن بسطة: توصيلنا الخاص بسعر ثابت لكل طلب. لديك شركة توصيل؟ أضفها وواصل العمل معها.",
  ),
  shotAlt: bi("Order statuses in Bastah: new, processing, out for delivery, delivered", "حالات الطلبات في بسطة: جديد، قيد التنفيذ، جاري التوصيل، تم التوصيل"),
  options: {
    eyebrow: bi("Your options", "خياراتك"),
    title: bi("Choose the delivery that suits you.", "اختر طريقة الشحن التي تناسبك."),
    points: [
      bi("Bastah Ship at a flat price per order.", "شحن بسطة بسعر ثابت لكل طلب."),
      bi("Add the courier you already work with.", "أضف شركة التوصيل التي تعمل معها."),
      bi("Automatic free delivery when an order reaches an amount you set.", "توصيل مجاني تلقائي عندما يبلغ الطلب مبلغًا تحدّده."),
    ],
  } satisfies Row,
  methods: {
    title: bi("Shipping methods", "طرق الشحن"),
    ship: bi("Bastah Ship", "شحن بسطة"),
    perOrder: bi("per order", "لكل طلب"),
    /* the mock-up's note in place of Bastah Ship's price (owner, 7 Dec: keep "to confirm") */
    priceSoon: bi("Price to confirm", "السعر بانتظار التأكيد"),
    own: bi("Your own courier", "شركة التوصيل الخاصة بك"),
    pickup: bi("Pick up from the store", "الاستلام من المتجر"),
  },
  tracking: {
    eyebrow: bi("Tracking", "التتبّع"),
    title: bi("Track every order, step by step.", "تتبّع كل طلب خطوة بخطوة."),
    points: [
      bi("Confirmed, preparing, shipped, delivered.", "تم التأكيد، قيد التجهيز، تم الشحن، تم التسليم."),
      bi("Every order’s status in the orders dashboard.", "حالة كل طلب في لوحة الطلبات."),
      bi("Your customer knows where the order is at every step.", "يعرف عميلك أين طلبه في كل لحظة."),
    ],
  } satisfies Row,
  /* «طلبك في الطريق» (components/LiveCards.tsx OrderTracking), with the mock-up's words */
  order: {
    title: bi("Your order is on its way", "طلبك في الطريق"),
    number: bi("Order #1042", "طلب #1042"),
    arrives: bi("Arrives today", "يصل اليوم"),
    courier: bi("Bastah Ship", "شحن بسطة"),
    steps: [bi("Confirmed", "تم التأكيد"), bi("Preparing", "قيد التجهيز"), bi("Shipped", "تم الشحن"), bi("Delivered", "تم التسليم")],
  },
  /* the price and cities set in Diwan, put after the delivery answer in place of "to confirm" once they're known */
  livePrice: bi("{price}, {cities}", "{price}، {cities}"),
  faq: [
    {
      q: bi("How are orders delivered?", "كيف يتم توصيل الطلبات؟"),
      a: bi(
        "Bastah Ship is our own delivery at a flat price per order. Already have a courier? Add them and keep working together. Every order is tracked from pickup to the doorstep. The flat price and the cities covered",
        "شحن بسطة هو توصيلنا الخاص بسعر ثابت لكل طلب. وإذا كانت لديك شركة توصيل، أضفها وواصل العمل معها. وتتبّع كل طلب من الاستلام حتى باب البيت. سعر الشحن الثابت والمدن المشمولة",
      ),
      /* the mock-up's last sentence, its price and cities marked "to confirm" (owner, 7 Dec) */
      pending: bi("To confirm with Bastah", "بانتظار التأكيد من بسطة"),
    },
    {
      q: bi("When do I get my sales money?", "متى تصلني المبيعات؟"),
      a: bi("Right away. Customers pay you directly: a CliQ transfer goes to your own account, and cash is paid on delivery.", "مباشرةً. يدفع لك الزبون دون وسيط: تحويل كليك يصل إلى حسابك أنت، والنقد يُدفع عند الاستلام."),
    },
    {
      q: bi("Do I need technical experience?", "هل أحتاج إلى خبرة تقنية؟"),
      a: bi(
        "No. Setup is guided step by step: store identity, customer service number, store link, first product, shipping method and store design. In the store designer you click any element and edit it live.",
        "لا. الإعداد موجَّه خطوة بخطوة: هوية المتجر، ورقم خدمة العملاء، ورابط المتجر، وأول منتج، وطريقة الشحن، وتصميم المتجر. وفي مصمّم المتجر تضغط على أي عنصر وتعدّله مباشرة.",
      ),
    },
  ],
};
