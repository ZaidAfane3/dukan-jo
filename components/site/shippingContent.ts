import { bi, type Bi } from "./words";

/* The words of the Shipping page (/solutions/shipping and /en/solutions/shipping, components/site/shipping.tsx), in both
   languages. Plain data, so the page's server files read the title and description for its metadata.
   Only what the app does: Dukkan Ship's price and the cities it picks up from are set by Dukkan's staff in Diwan
   (platform setting "dukkan_ship"), so no price or city is written here: the page reads them live
   (components/platformPublic.ts). A merchant's own courier is offered to customers once Dukkan's team approves a proof
   for it (components/Delivery.tsx); pickup from the store and free delivery above an amount (Marketing) exist. Customers
   have no order tracking page, so nothing says they follow the order. */

export const SHIPPING_META = {
  title: bi("Shipping", "الشحن"),
  description: bi(
    "Dukkan Ship, our own delivery at a flat price per order, or the courier you already work with, plus pickup from your store. Follow every order to the doorstep.",
    "شحن دكان، توصيلنا الخاص بسعر ثابت لكل طلب، أو شركة التوصيل التي تعمل معها، والاستلام من المتجر. تابع كل طلب حتى باب البيت.",
  ),
};

type Row = { eyebrow: Bi; title: Bi; points: Bi[] };

export const SHIPPING = {
  crumb: bi("Shipping", "الشحن"),
  eyebrow: bi("Shipping", "الشحن"),
  title: { before: bi("From your store to the", "من المتجر حتى"), highlight: bi("doorstep", "باب البيت"), after: bi(".", ".") },
  lead: bi(
    "Dukkan Ship: our own delivery at a flat price per order. Already have a courier? Add them and keep working together.",
    "شحن دكان: توصيلنا الخاص بسعر ثابت لكل طلب. لديك شركة توصيل؟ أضفها وواصل العمل معها.",
  ),
  shotAlt: bi("Order statuses in Dukkan: new, processing, out for delivery, delivered", "حالات الطلبات في دكان: جديد، قيد التنفيذ، جاري التوصيل، تم التوصيل"),
  options: {
    eyebrow: bi("Your options", "خياراتك"),
    title: bi("Choose the delivery that suits you.", "اختر طريقة الشحن التي تناسبك."),
    points: [
      bi("Dukkan Ship at a flat price per order, picked up from your store.", "شحن دكان بسعر ثابت لكل طلب، يستلم الطلب من متجرك."),
      bi("Add the courier you already work with: it is turned on once Dukkan’s team approves a proof from them.", "أضف شركة التوصيل التي تعمل معها، وتُفعَّل بعد موافقة فريق دكان على إثبات منها."),
      bi("Pickup from your store for customers who prefer it.", "الاستلام من المتجر لمن يفضّله."),
      bi("Automatic free delivery when an order reaches an amount you set.", "توصيل مجاني تلقائي عندما يبلغ الطلب مبلغًا تحدّده."),
    ],
  } satisfies Row,
  methods: {
    title: bi("Shipping methods", "طرق الشحن"),
    ship: bi("Dukkan Ship", "شحن دكان"),
    perOrder: bi("per order", "لكل طلب"),
    own: bi("Your own courier", "شركة التوصيل الخاصة بك"),
    pickup: bi("Pickup from the store", "الاستلام من المتجر"),
  },
  tracking: {
    eyebrow: bi("Tracking", "التتبّع"),
    title: bi("Follow every order, step by step.", "تابع كل طلب خطوة بخطوة."),
    points: [
      bi("New, processing, out for delivery, delivered.", "جديد، قيد التنفيذ، جاري التوصيل، تم التوصيل."),
      bi("Every order’s status in the orders dashboard.", "حالة كل طلب في لوحة الطلبات."),
      bi("With Dukkan Ship, you are notified when an order is delivered, or why it couldn’t be.", "مع شحن دكان يصلك إشعار عند تسليم الطلب، أو بسبب تعذّر تسليمه."),
    ],
  } satisfies Row,
  /* the order on its way (components/LiveCards.tsx OrderTracking), with the merchant's own words for each status
     (components/ordersContent.ts) */
  order: {
    title: bi("An order on its way", "طلب في الطريق"),
    number: bi("Order #1042", "طلب #1042"),
    arrives: bi("Out for delivery", "جاري التوصيل"),
    courier: bi("Dukkan Ship", "شحن دكان"),
    steps: [bi("New", "جديد"), bi("Processing", "قيد التنفيذ"), bi("Out for delivery", "جاري التوصيل"), bi("Delivered", "تم التوصيل")],
  },
  faq: [
    {
      q: bi("How are orders delivered?", "كيف يتم توصيل الطلبات؟"),
      a: bi(
        "Dukkan Ship is our own delivery at a flat price per order: it picks the order up from your store and takes it to your customer. Already have a courier? Add them and send a proof from them; once Dukkan’s team approves it, your customers can choose it at checkout. You can also let customers collect orders from your store.",
        "شحن دكان هو توصيلنا الخاص بسعر ثابت لكل طلب: يستلم الطلب من متجرك ويوصله إلى عميلك. وإذا كانت لديك شركة توصيل، أضفها وأرسل إثباتًا منها، وبعد موافقة فريق دكان يختارها عملاؤك عند الطلب. ويمكنك أيضًا أن تتيح لعملائك الاستلام من المتجر.",
      ),
    },
    {
      q: bi("How much does Dukkan Ship cost, and where does it work?", "كم سعر شحن دكان، وأين يعمل؟"),
      a: bi(
        "Dukkan Ship has one flat price per order, set by Dukkan’s team, along with the cities it picks orders up from. You see both when you choose how you deliver.",
        "لشحن دكان سعر ثابت لكل طلب يحدّده فريق دكان، ومعه المدن التي يستلم منها الطلبات. وتراهما عند اختيار طريقة التوصيل.",
      ),
      /* added once the server's settings are read: the price and cities as Diwan has them now */
      live: { now: bi("Today: {price}, picking up from {cities}.", "حاليًا: {price}، ويستلم من {cities}.") },
    },
    {
      q: bi("Can customers collect their order themselves?", "هل يستطيع العميل استلام طلبه بنفسه؟"),
      a: bi(
        "Yes. Turn on pickup from your store: the customer chooses it at checkout without writing an address, and your store tells them where and when to collect it.",
        "نعم. فعّل الاستلام من المتجر، فيختاره العميل عند الطلب دون كتابة عنوان، ويرسل له متجرك مكان ووقت الاستلام.",
      ),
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
