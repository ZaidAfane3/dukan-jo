import type { Lang } from "./content";
import { arCount, arFew, countNum } from "./arCount";
import { feeOpenWords } from "./feeOpen";
import { jordanDaysAgo } from "./jordanTime";

/* Copy for the Orders and Invoice customization pages, and the words printed on the A4 invoice. */

export const STATUS_KEYS = ["pending", "processing", "shipping", "delivered", "cancelled", "refunded"] as const;
export type StatusKey = (typeof STATUS_KEYS)[number];

/** The four stages of the order board, in order: an order moves one stage at a time (Orders.tsx). Cancelled and refunded
    are not on the board (owner decides, 13 Dec 2026: they stay as statuses, reached from the order panel). */
export const BOARD_STAGES = ["pending", "processing", "shipping", "delivered"] as const satisfies readonly StatusKey[];
export type Stage = (typeof BOARD_STAGES)[number];

/** Each status's solid pill (the mock-up's stage colours, owner 10 Dec 2026): background and text. Cancelled and
    refunded keep a muted red of their own. */
export const STATUS_PILL: Record<StatusKey, string> = {
  pending: "bg-[#F6B27A] text-[#4A2206]",
  processing: "bg-[#9CC9F2] text-[#0B2E4F]",
  shipping: "bg-[#C6B5F2] text-[#2A1A55]",
  delivered: "bg-success-fill text-fg", /* success: Emerald with Dark words (purple palette, 16 Dec 2026) */
  cancelled: "bg-[#F3C4BD] text-[#5C1A12]",
  refunded: "bg-silver text-dk-ink-2",
};

type OrdersCopy = {
  menu: string[];
  sourceLabel: string;
  sources: string[];
  tabs: string[];
  newOrder: string;
  searchPh: string;
  all: string;
  statuses: Record<StatusKey, string>;
  currency: string;
  listEmpty: string;
  listEmptyHint: string;
  noMatch: string;
  pickOne: string;
  details: string;
  items: string;
  size: string;
  colour: string;
  orderNo: string;
  date: string;
  channel: string;
  channels: string[];
  customer: string;
  phone: string;
  /* the customer's email, for an order he placed with his email alone (owner, 15 Dec 2026: pickup or nothing delivered) */
  email: string;
  total: string;
  status: string;
  delete: string;
  /* opens the order's A4 invoice (components/InvoiceSheet.tsx OrderInvoice), when Diwan has invoice printing on */
  invoiceBtn: string;
  /* a deleted order in the archive: its mark, and the heading over the reason he gave */
  deleted: string;
  deletedWhy: string;
  /* a hand order that was ever a sale can't be deleted (R31, orderDeleteRule.ts everSale): why, in place of Delete */
  deleteSold: string;
  /* its history could not be checked yet (or the check failed): Delete waits */
  deleteChecking: string;
  deleteCheckFailed: string;
  deleteReason: string;
  deleteReasonPh: string;
  deleteReasonHint: string;
  deleteYes: string;
  cancel: string;
  create: string;
  formTitle: string;
  namePh: string;
  errName: string;
  errTotal: string;
  paid: string;
  unpaid: string;
  paymentHint: string;
  /* an order a customer placed on the public store: no payment is taken yet */
  testOrder: string;
  testOrderHint: string;
  /* how a store order is paid, worked out from its way to pay and its status (Orders.tsx payLine): cash is paid on
     delivery (or at pickup) and is "Paid (cash)" once delivered; card and CliQ take nothing yet */
  cashPickup: string;
  paidCash: string;
  cashHint: string;
  cashPickupHint: string;
  cashNoneHint: string;
  testCard: string;
  testCliq: string;
  /* a card or CliQ store order: nothing is charged online, so he marks it paid once the customer paid him ("Payment
     received", POST /api/orders/<id>/paid: its stock is taken then); paid, it says so, also once cancelled */
  payDueHint: string;
  paidCard: string;
  paidCliq: string;
  cancelledPaid: string;
  payReceived: string;
  payReceivedAsk: string;
  payReceivedYes: string;
  payReceivedNo: string;
  paySaving: string;
  payFailed: string;
  /* such an order moved on (Processing, Out for delivery, Delivered) before its payment was marked received */
  payNotYet: string;
  /* reaching the customer from the order: a call, WhatsApp with a first message ({n}: order number, {store}: store name) */
  whatsapp: string;
  /* «راسل العميل»: a message Bastah emails to the customer (components/CustomerMail.tsx) */
  messageCustomer: string;
  waText: string;
  waTextNoStore: string;
  /* an order Bastah Ship delivers: where its delivery is (Bastah's staff mark it) */
  shipTitle: string;
  shipStates: { waiting: string; delivered: string; failed: string };
  shipWhy: string;
  /* a status change of such an order did not reach the server */
  statusFailed: string;
  /* the order changed meanwhile (another tab or device): it was loaded again */
  statusChanged: string;
  /* its products came back through return requests: it stays refunded, or the open return is finished first */
  statusReturned: string;
  statusReturnOpen: string;
  /* confirming an order (it takes its stock then), or bringing it back out of cancelled or refunded: a product no longer
     has enough stock for it ({items}) */
  noStock: string;
  /* the same, for a line whose size or colour the product no longer has ({items}) */
  sizeGone: string;
  /* the same two when an Undo would take the stock again */
  undoNoStock: string;
  undoSizeGone: string;
  /* a cancel gave the stock back, but some pieces had no size left to go back to ({items}) */
  notBack: string;
  /* "+ New order" waits for the store's orders, so its number follows theirs */
  newOrderWait: string;
  /* the orders from his public store come a page at a time */
  storeShown: string;
  /* the same with a status picked ({status}: its name), or a search typed: only those orders are counted */
  storeShownStatus: string;
  storeShownFound: string;
  /* an empty board column whose orders are older than the ones loaded; the same with a filter on */
  stageOlder: string;
  stageNoMatch: string;
  loadMore: string;
  loadingMore: string;
  moreFailed: string;
  /* the first list of his store orders did not come (server error or offline), and the button that asks again */
  loadFailed: string;
  retry: string;
  note: string;
  deliveryNote: string;
  payNames: { cliq: string; cash: string; card: string };
  /* cash on delivery in one word, beside its banknote where the room is small (an order's card, the home page's list, the
     reports' ring) */
  cashShort: string;
  cancelledPay: string;
  refundedPay: string;
  changeStatus: string;
  statusAsk: string;
  statusYes: string;
  statusNo: string;
  phoneHint: string;
  fulfil: string;
  fulfilDelivery: string;
  fulfilPickup: string;
  city: string;
  cityPh: string;
  address: string;
  addressPh: string;
  errCity: string;
  errAddress: string;
  pickedUp: string;
  ago: string;
  title: string;
};

export const ordersCopy: Record<Lang, OrdersCopy> = {
  en: {
    menu: ["Manage orders", "Invoice customization"],
    sourceLabel: "Where did the order come from?",
    sources: ["WhatsApp", "Instagram", "Phone call", "In person", "Other"],
    tabs: ["Manage orders", "Invoice customization"],
    newOrder: "Manual order",
    searchPh: "Search by order number, customer name or phone",
    all: "All orders",
    statuses: {
      pending: "New",
      processing: "Preparing",
      shipping: "Out for delivery",
      delivered: "Delivered",
      cancelled: "Cancelled",
      refunded: "Refunded",
    },
    currency: "JOD",
    listEmpty: "No orders yet",
    listEmptyHint: "Orders from your store show up here. You can also add an order yourself.",
    noMatch: "No orders match your search",
    pickOne: "Select an order to see its details",
    details: "Order details",
    items: "What was ordered",
    size: "Size",
    colour: "Colour",
    orderNo: "Order number",
    date: "Order date",
    channel: "Order source",
    channels: ["Manual order", "Online store"],
    customer: "Customer",
    phone: "Mobile number",
    email: "Email",
    total: "Total",
    status: "Order status",
    delete: "Delete order",
    invoiceBtn: "Invoice",
    deleted: "Deleted",
    deletedWhy: "Why it was deleted",
    deleteSold: "This order was counted in your sales; cancel it instead",
    deleteChecking: "Checking this order's history…",
    deleteCheckFailed: "This order's history couldn't be checked, so it can't be deleted now. Try again later.",
    deleteReason: "Why are you deleting this order?",
    deleteReasonPh: "The reason stays on the order in the archive, and reaches Bastah in case anything goes wrong.",
    deleteReasonHint: "Write at least {min} characters.",
    deleteYes: "Yes, delete",
    cancel: "Cancel",
    create: "Create the order",
    formTitle: "Manual order",
    namePh: "Customer name",
    errName: "Write the customer's name.",
    errTotal: "Enter an amount above zero",
    paid: "Paid",
    unpaid: "Unpaid",
    paymentHint: "You can send the customer a payment link to complete the order.",
    testOrder: "Test order, not paid",
    testOrderHint: "Placed on your store's page while payment is not open yet. Nothing was charged.",
    cashPickup: "Cash on pickup",
    paidCash: "Paid (cash)",
    cashHint: "The customer pays when the order arrives. Mark it Delivered once you have the cash.",
    cashPickupHint: "The customer pays at your store when collecting the order. Mark it Delivered once you have the cash.",
    cashNoneHint: "The customer pays you in cash. Nothing in this order is delivered. Mark it Delivered once you have the cash.",
    testCard: "Card (test, nothing charged)",
    testCliq: "CliQ (test, nothing charged)",
    payDueHint: "Nothing was charged on your store's page. Once the customer has paid you, press “Payment received”.",
    paidCard: "Paid (card)",
    paidCliq: "Paid (CliQ)",
    cancelledPaid: "Cancelled after it was paid",
    payReceived: "Payment received",
    payReceivedAsk: "Mark this order as paid? This takes the pieces from your stock.",
    payReceivedYes: "Yes, it's paid",
    payReceivedNo: "Not yet",
    paySaving: "Saving…",
    payFailed: "The payment couldn't be saved. Check your connection and try again.",
    payNotYet: "Payment not received yet. The pieces stay in your stock until you press “Payment received”.",
    whatsapp: "WhatsApp",
    messageCustomer: "Message customer",
    waText: "Hello, about your order #{n} from {store}",
    waTextNoStore: "Hello, about your order #{n}",
    shipTitle: "Bastah Ship delivery",
    shipStates: { waiting: "Waiting for Bastah Ship to deliver it", delivered: "Delivered by Bastah Ship", failed: "Bastah Ship couldn't deliver it" },
    shipWhy: "Why",
    statusFailed: "The status couldn't be saved. Check your connection and try again.",
    statusReturned: "Every product of this order was returned, so it stays Refunded.",
    statusReturnOpen: "Products of this order came back. Record the money you returned in Return requests first.",
    statusChanged: "This order was changed elsewhere in the meantime. It now shows its latest status: change it again if you need to.",
    noStock: "Not enough stock left for this order: {items}. Add stock on the Products page, then try again.",
    undoNoStock: "Can't undo: not enough stock left for {items}.",
    undoSizeGone: "Can't undo: this size or colour is no longer on the product: {items}.",
    sizeGone: "This size or colour is no longer on the product: {items}. Add it back on the Products page, then try again.",
    notBack: "Some pieces could not go back to stock because their size no longer exists: {items}. Update the stock on the Products page.",
    newOrderWait: "Wait until your store's orders have loaded.",
    storeShown: "Showing {n} of {total} orders from your store page",
    storeShownStatus: "Showing {n} of {total} orders from your store page: {status}",
    storeShownFound: "Showing {n} of {total} matching orders from your store page",
    stageOlder: "Orders here are older and not loaded yet.",
    stageNoMatch: "No match in the orders loaded so far.",
    loadMore: "Load more",
    loadingMore: "Loading…",
    moreFailed: "Couldn't load more. Try again.",
    loadFailed: "Your orders couldn't be loaded. Check your connection and try again.",
    retry: "Try again",
    note: "Customer note",
    /* the customer's note for the courier, typed at checkout (a delivered order only) */
    deliveryNote: "Delivery notes",
    payNames: { cliq: "CliQ", cash: "Cash on delivery", card: "Card" },
    cashShort: "Cash",
    cancelledPay: "Cancelled, not paid",
    refundedPay: "Refunded to the customer",
    changeStatus: "Change order status",
    statusAsk: "Change this order to \"{status}\"?",
    statusYes: "Yes, change it",
    statusNo: "No, keep it",
    phoneHint: "Optional",
    fulfil: "Delivery",
    fulfilDelivery: "Deliver to the customer",
    fulfilPickup: "Customer picks it up",
    city: "City",
    cityPh: "Choose a city",
    address: "Address",
    addressPh: "Area, street, building no.",
    errCity: "Choose the delivery city",
    errAddress: "Write the address so the order arrives.",
    pickedUp: "Picked up from the store",
    ago: "ago",
    title: "Orders",
  },
  ar: {
    menu: ["إدارة الطلبات", "تخصيص الفواتير"],
    sourceLabel: "من أين جاء الطلب؟",
    sources: ["واتساب", "إنستغرام", "اتصال هاتفي", "حضوري", "أخرى"],
    tabs: ["إدارة الطلبات", "تخصيص الفواتير"],
    newOrder: "طلب يدوي",
    searchPh: "ابحث برقم الطلب، اسم العميل، أو رقم الجوال",
    all: "كل الطلبات",
    statuses: {
      pending: "جديد",
      processing: "قيد التجهيز",
      shipping: "خرج للتوصيل",
      delivered: "تم التوصيل",
      cancelled: "ملغي",
      refunded: "مسترجع",
    },
    currency: "د.أ",
    listEmpty: "لا توجد طلبات بعد",
    listEmptyHint: "ستظهر هنا طلبات متجرك، ويمكنك أيضًا إضافة طلب بنفسك.",
    noMatch: "لا توجد طلبات مطابقة لبحثك",
    pickOne: "اختر طلبًا لعرض تفاصيله",
    details: "تفاصيل الطلب",
    items: "المنتجات المطلوبة",
    size: "المقاس",
    colour: "اللون",
    orderNo: "رقم الطلب",
    date: "تاريخ الطلب",
    channel: "مصدر الطلب",
    channels: ["طلب يدوي", "المتجر الإلكتروني"],
    customer: "العميل",
    phone: "رقم الجوال",
    email: "البريد الإلكتروني",
    total: "الإجمالي",
    status: "حالة الطلب",
    delete: "حذف الطلب",
    invoiceBtn: "الفاتورة",
    deleted: "محذوف",
    deletedWhy: "سبب الحذف",
    deleteSold: "هذا الطلب دخل في مبيعاتك؛ ألغِه بدلًا من حذفه",
    deleteChecking: "جارٍ التحقق من سجل هذا الطلب…",
    deleteCheckFailed: "تعذّر التحقق من سجل هذا الطلب، لذا لا يمكن حذفه الآن. حاول لاحقًا.",
    deleteReason: "لماذا تحذف هذا الطلب؟",
    deleteReasonPh: "يبقى السبب على الطلب في الأرشيف، ويصل إلى بسطة في حال حدوث أي مشكلة.",
    deleteReasonHint: "اكتب {min} أحرف على الأقل.",
    deleteYes: "نعم، احذف",
    cancel: "إلغاء",
    create: "إنشاء الطلب",
    formTitle: "طلب يدوي",
    namePh: "اسم العميل",
    errName: "اكتب اسم العميل.",
    errTotal: "أدخل مبلغًا أكبر من صفر",
    paid: "مدفوع",
    unpaid: "غير مدفوع",
    paymentHint: "يمكنك إرسال رابط الدفع للعميل لإكمال الطلب.",
    testOrder: "طلب تجريبي، غير مدفوع",
    testOrderHint: "وصل من صفحة متجرك قبل تفعيل الدفع. لم يُخصم أي مبلغ.",
    cashPickup: "الدفع نقدًا عند الاستلام من المتجر",
    paidCash: "مدفوع (نقدًا)",
    cashHint: "يدفع العميل عند وصول الطلب. غيّر الحالة إلى «تم التوصيل» بعد استلام المبلغ.",
    cashPickupHint: "يدفع العميل في متجرك عند استلام الطلب. غيّر الحالة إلى «تم التوصيل» بعد استلام المبلغ.",
    cashNoneHint: "يدفع لك العميل نقدًا، ولا شيء في هذا الطلب يحتاج إلى توصيل. غيّر الحالة إلى «تم التوصيل» بعد استلام المبلغ.",
    testCard: "بطاقة (تجريبي، لم يُخصم شيء)",
    testCliq: "كليك (تجريبي، لم يُخصم شيء)",
    payDueHint: "لم يُخصم أي مبلغ عبر صفحة متجرك. بعد أن يدفع لك العميل، اضغط «تم استلام الدفع».",
    paidCard: "مدفوع (بطاقة)",
    paidCliq: "مدفوع (كليك)",
    cancelledPaid: "أُلغي بعد أن دُفع",
    payReceived: "تم استلام الدفع",
    payReceivedAsk: "هل تريد تسجيل هذا الطلب كمدفوع؟ سيتم خصم القطع من مخزونك.",
    payReceivedYes: "نعم، تم الدفع",
    payReceivedNo: "ليس بعد",
    paySaving: "جارٍ الحفظ…",
    payFailed: "تعذّر حفظ الدفع. تأكد من اتصالك وحاول مرة أخرى.",
    payNotYet: "لم يُستلم الدفع بعد. تبقى القطع في مخزونك حتى تضغط «تم استلام الدفع».",
    whatsapp: "واتساب",
    messageCustomer: "راسل العميل",
    waText: "مرحبًا، بخصوص طلبك رقم {n} من {store}",
    waTextNoStore: "مرحبًا، بخصوص طلبك رقم {n}",
    shipTitle: "التوصيل عبر شحن بسطة",
    shipStates: { waiting: "بانتظار أن يوصله شحن بسطة", delivered: "سلّمه شحن بسطة", failed: "تعذّر على شحن بسطة تسليمه" },
    shipWhy: "السبب",
    statusFailed: "تعذّر حفظ الحالة. تأكد من اتصالك وحاول مرة أخرى.",
    statusReturned: "عادت كل منتجات هذا الطلب، فيبقى «مسترجع».",
    statusReturnOpen: "عادت منتجات من هذا الطلب. سجّل المبلغ الذي أعدته في طلبات الإرجاع أولًا.",
    statusChanged: "تغيّر هذا الطلب من مكان آخر في هذه الأثناء. تظهر الآن آخر حالة له: غيّرها مرة أخرى إن احتجت.",
    noStock: "لا يكفي المخزون المتبقي لهذا الطلب: {items}. أضف مخزونًا من صفحة المنتجات ثم حاول مرة أخرى.",
    undoNoStock: "تعذّر التراجع: لا يكفي المخزون المتبقي: {items}.",
    undoSizeGone: "تعذّر التراجع: هذا المقاس أو اللون لم يعد موجودًا في المنتج: {items}.",
    sizeGone: "هذا المقاس أو اللون لم يعد موجودًا في المنتج: {items}. أعد إضافته من صفحة المنتجات ثم حاول مرة أخرى.",
    notBack: "بعض القطع لم تعد إلى المخزون لأن مقاسها لم يعد موجودًا: {items}. عدّل المخزون من صفحة المنتجات.",
    newOrderWait: "انتظر حتى يكتمل تحميل طلبات متجرك.",
    storeShown: "يظهر {n} من أصل {total} من طلبات صفحة متجرك",
    storeShownStatus: "يظهر {n} من أصل {total} من طلبات صفحة متجرك: {status}",
    storeShownFound: "يظهر {n} من أصل {total} من الطلبات المطابقة من صفحة متجرك",
    stageOlder: "الطلبات هنا أقدم ولم تُحمّل بعد.",
    stageNoMatch: "لا نتائج ضمن الطلبات المحمّلة حتى الآن.",
    loadMore: "عرض المزيد",
    loadingMore: "جارٍ التحميل…",
    moreFailed: "تعذّر تحميل المزيد. حاول مجددًا.",
    loadFailed: "تعذّر تحميل طلباتك. تحقق من الاتصال وحاول مرة أخرى.",
    retry: "حاول مرة أخرى",
    note: "ملاحظة العميل",
    deliveryNote: "ملاحظات التوصيل",
    payNames: { cliq: "كليك", cash: "الدفع عند الاستلام", card: "بطاقة" },
    cashShort: "نقدًا",
    cancelledPay: "ملغي، لم يُدفع",
    refundedPay: "أُعيد المبلغ للعميل",
    changeStatus: "تغيير حالة الطلب",
    statusAsk: "هل تريد تغيير حالة هذا الطلب إلى «{status}»؟",
    statusYes: "نعم، غيّر الحالة",
    statusNo: "لا، أبقِها كما هي",
    phoneHint: "اختياري",
    fulfil: "التوصيل",
    fulfilDelivery: "توصيل للعميل",
    fulfilPickup: "يستلمه العميل من المتجر",
    city: "المدينة",
    cityPh: "اختر المدينة",
    address: "العنوان",
    addressPh: "الحي، الشارع، رقم البناية",
    errCity: "اختر مدينة التوصيل",
    errAddress: "اكتب العنوان ليصل الطلب.",
    pickedUp: "استلام من المتجر",
    ago: "منذ",
    title: "الطلبات",
  },
};

/* The order board, its archive and the order panel (Orders.tsx), in the mock-up's words (redesign, 13 Dec 2026:
   work-in-progress-dashboard-diwan.html V.orders / V.archive, wip/manual-order.js). {n}: an order number, {x}: a count,
   {status}: a status's name. */
const boardEn = {
  eyebrow: "Orders",
  titleA: "Every order, ",
  titleAccent: "step by step",
  sub: "From the moment it's placed to the customer's door.",
  helpTitle: "How the board works",
  helpText: "Drag a card to change its status, click it to open the order, or Ctrl+click to select several orders. ",
  filter: "Filter",
  select: "Select",
  doneSelecting: "Done selecting",
  board: "Board",
  table: "Table",
  selectStage: "Select every order in this stage",
  selectAll: "Select all",
  dropHere: "Drop an order here",
  archive: "Archive",
  archiveIdle: "Drag a delivered order here when you are done with it, or click to open the archive.",
  archiveDrop: "Drop here to move it to the archive",
  archiveNope: "Only delivered orders go to the archive",
  archiveOpen: "Open the archive",
  noSkip: "You can't skip a stage",
  noSkipMove: "Move it to «{status}» first",
  archivedOne: "Order #{n} moved to the archive",
  archivedOneHint: "Find it in «Archive»",
  archivedMany: (n: number) => `${countNum(n)} orders moved to the archive`,
  archivedManyHint: "Find them in «Archive»",
  archivedSome: "{x} of {n} orders moved to the archive",
  archivedSomeHint: "The rest didn't move and are still selected. Try them again.",
  /* the ones he moved off Delivered in another tab or on another device ({list}: their numbers) */
  archiveStayed: (list: string, n: number) => (n === 1 ? `Order ${list} is no longer Delivered, so it stayed on the board.` : `Orders ${list} are no longer Delivered, so they stayed on the board.`),
  archiveFirst: "Move it to Delivered first",
  selectedOne: "1 order selected",
  selectedMany: (n: number) => `${countNum(n)} orders selected`,
  selectedRegion: "Selected orders",
  nextStage: "Move to the next stage",
  toArchive: "Move to the archive",
  printAll: "Print invoices",
  clearSelection: "Clear selection",
  movedNext: "Moved {x} to their next stage",
  movedNextKept: "Delivered ones stayed as they are",
  movedNextEach: "Each order moved on one stage",
  filterTitle: "Filter orders",
  filterStatus: "Status",
  filterTime: "Order date",
  filterDays: { 7: "Last 7 days", 30: "Last 30 days", 90: "Last 3 months" },
  clearAll: "Clear all",
  city: "City",
  product: "Contains product",
  payment: "Payment",
  pieces: "Pieces",
  pieceChoices: ["1 item", "2 items", "3 items or more"],
  showing: "Showing {x} of {y} orders",
  allShown: "All orders shown",
  done: "Done",
  all: "All",
  archived: "Archived",
  colCustomer: "Customer",
  colPayment: "Payment",
  colStatus: "Status",
  colTotal: "Total",
  changeTitle: "Change order status",
  from: "From",
  to: "to",
  mailNote: "The customer will get an email telling them their order status changed.",
  discard: "Discard",
  proceed: "Continue",
  updated: "Order #{n} updated",
  updatedPanel: "Order updated",
  backTitle: "Put the order back on the board",
  backNote: "The order shows again in the Delivered column on the order board. Nothing in the order itself changes.",
  backYes: "Put it back",
  backDone: "Order #{n} is back on the board",
  backDoneHint: "You'll find it under Delivered",
  /* moved on in another tab or on another device: it left the archive then */
  backAlready: "Order #{n} is already on the board: {status}",
  /* a cancelled or refunded order put back: it shows in the orders list under its status */
  backNoteIn: (status: string) => `The order shows again in the orders list under «${status}». Nothing in the order itself changes.`,
  backDoneHintIn: (status: string) => `You'll find it in the orders list under «${status}»`,
  order: "Order",
  close: "Close",
  copied: "Copied",
  items: "Items",
  subtotal: "Subtotal",
  delivery: "Delivery",
  noCharge: "No charge",
  free: "Free",
  feeByStore: feeOpenWords.en.byStore,
  total: "Total",
  method: "Method",
  pickup: "Pickup",
  pickupNote: "The customer comes to the store",
  address: "Address",
  fee: "Delivery fee",
  coupon: "Coupon",
  payState: "Payment status",
  unpaid: "Not paid yet",
  ways: { dukkan: "Bastah shipping", own: "Store delivery", pickup: "Pickup from the store" },
  journey: "Order journey",
  stepDone: "Done",
  invoice: "Invoice",
  moveTo: "Move to: ",
  /* the Archive page */
  archiveTitle: "Archive",
  archiveSub: "Delivered orders you are done with, and every cancelled, refunded or deleted order. Open any order to see its details, or put it back on the board.",
  backToOrders: "Back to orders",
  archiveSetTitle: "Move delivered orders to the archive",
  archiveSetText: "You choose when they leave the board. You can always drag a delivered order onto «Archive» yourself.",
  archiveWhen: (h: number) => (h === 0 ? "Only when I move them" : ({ 48: "After 2 days", 72: "After 3 days", 168: "After a week", 336: "After 2 weeks", 720: "After a month" } as Record<number, string>)[h] ?? `After ${h} hours`),
  archiveSaved: "Saved",
  archiveSavedOff: "Delivered orders stay until you move them",
  savedRule: (when: string) => `Delivered orders move to the archive ${when}`,
  archiveSearch: "Search by order number or customer",
  noResults: "No results",
  archiveEmpty: "Nothing in the archive yet",
  chipEmpty: "No orders here",
  archiveEmptyWait: (when: string) => `Drag an order from Delivered onto «Archive», or wait ${when} after delivery.`,
  archiveEmptyManual: "Drag an order from Delivered onto «Archive» when you are done with it.",
  deliveredAgo: (days: number) => (days >= 2 ? `Delivered ${countNum(days)} days ago` : "Delivered recently"),
  backBtn: "Back to the board",
  /* the rule under «Archived» and in the board's «?» */
  ruleAuto: (when: string) => `Delivered orders move to the archive ${when} of delivery, or drag one onto it. Cancelled and refunded orders move there at once.`,
  ruleManual: "Delivered orders stay until you drag them onto «Archive». Cancelled and refunded orders move there at once.",
  archiveOff: "The archive is switched off by Bastah for now.",
  /* the manual order (wip/manual-order.js) */
  manual: "Manual order",
  manualSub: "For an order that came by phone or message.",
  errPhone: "A 9-digit Jordanian mobile starting 77, 78 or 79.",
  name: "Name",
  products: "Products",
  productLabel: "Product",
  soldOut: "Sold out",
  less: "Less",
  more: "More",
  removeProduct: "Remove product",
  addProduct: "Add a product",
  quantity: "Quantity",
  pickupNoFee: "The customer comes to the store, with no delivery fee.",
  feeLabel: "Delivery fee",
  errFee: "A fee in JOD, like 2.50",
  errProducts: "Add a product to the order.",
  errTooBig: "One order can come to at most 1,000,000 JOD. Make the quantity smaller.",
  soon: "Coming soon!",
  note: "Note (optional)",
  created: "Order created",
  noProducts: "Add products on the Products page first.",
  /* a store registered for sales tax whose page has not heard Bastah's tax rates yet (reportFacts.ts handOrderTax) */
  taxWaiting: "Bastah's sales tax rates haven't loaded yet, so this order's products will be saved without a tax rate.",
};
export type BoardCopy = typeof boardEn;

export const boardCopy: Record<Lang, BoardCopy> = {
  en: boardEn,
  ar: {
    eyebrow: "الطلبات",
    titleA: "كل طلب، ",
    titleAccent: "خطوة بخطوة",
    sub: "من لحظة الطلب حتى باب العميل.",
    helpTitle: "كيف تعمل اللوحة",
    helpText: "اسحب البطاقة لتغيير حالة الطلب، أو انقر لفتح تفاصيله، أو اضغط Ctrl مع النقر لتحديد أكثر من طلب. ",
    filter: "تصفية",
    select: "تحديد",
    doneSelecting: "إنهاء التحديد",
    board: "لوحة",
    table: "جدول",
    selectStage: "تحديد كل طلبات المرحلة",
    selectAll: "تحديد الكل",
    dropHere: "اسحب طلباً إلى هنا",
    archive: "الأرشيف",
    archiveIdle: "اسحب طلبًا مسلَّمًا إلى هنا عندما تنتهي منه، أو انقر لعرض الأرشيف.",
    archiveDrop: "أفلت هنا لنقله إلى الأرشيف",
    archiveNope: "الأرشيف للطلبات المسلَّمة فقط",
    archiveOpen: "عرض الأرشيف",
    noSkip: "لا يمكن تخطّي مرحلة",
    noSkipMove: "انقله إلى «{status}» أولًا",
    archivedOne: "نُقل الطلب #{n} إلى الأرشيف",
    archivedOneHint: "تجده في «الأرشيف»",
    archivedMany: (n: number) => `${arFew(n) ? "نُقلت" : "نُقل"} ${arCount(n, { one: "طلب واحد", two: "طلبان", few: "طلبات", many: "طلبًا" })} إلى الأرشيف`,
    archivedManyHint: "تجدها في «الأرشيف»",
    archivedSome: "نُقل {x} من أصل {n} من الطلبات إلى الأرشيف",
    archivedSomeHint: "الباقي لم يُنقل وما زال محددًا. حاول نقله مرة أخرى.",
    archiveStayed: (list: string, n: number) => (n === 1 ? `الطلب ${list} لم يعد «تم التوصيل»، فبقي على اللوحة.` : n === 2 ? `الطلبان ${list} لم يعودا «تم التوصيل»، فبقيا على اللوحة.` : `الطلبات ${list} لم تعد «تم التوصيل»، فبقيت على اللوحة.`),
    archiveFirst: "انقل الطلب إلى «تم التوصيل» أولًا",
    selectedOne: "طلب واحد محدد",
    selectedMany: (n: number) => arCount(n, { one: "طلب واحد محدد", two: "طلبان محددان", few: "طلبات محددة", many: "طلبًا محددًا" }),
    selectedRegion: "الطلبات المحددة",
    nextStage: "نقل إلى المرحلة التالية",
    toArchive: "نقل إلى الأرشيف",
    printAll: "طباعة الفواتير",
    clearSelection: "إلغاء التحديد",
    movedNext: "نُقل {x} إلى مراحلها التالية",
    movedNextKept: "المسلَّمة بقيت كما هي",
    movedNextEach: "كل طلب تقدّم مرحلة واحدة",
    filterTitle: "تصفية الطلبات",
    filterStatus: "الحالة",
    filterTime: "تاريخ الطلب",
    filterDays: { 7: "آخر 7 أيام", 30: "آخر 30 يومًا", 90: "آخر 3 أشهر" },
    clearAll: "مسح الكل",
    city: "المدينة",
    product: "يحتوي على المنتج",
    payment: "طريقة الدفع",
    pieces: "عدد القطع",
    pieceChoices: ["قطعة واحدة", "قطعتان", "3 قطع أو أكثر"],
    showing: "يظهر {x} من أصل {y} من الطلبات",
    allShown: "كل الطلبات ظاهرة",
    done: "تم",
    all: "الكل",
    archived: "المؤرشفة",
    colCustomer: "العميل",
    colPayment: "الدفع",
    colStatus: "الحالة",
    colTotal: "المجموع",
    changeTitle: "تغيير حالة الطلب",
    from: "من",
    to: "إلى",
    mailNote: "سيصل إلى العميل بريد إلكتروني يخبره بتغيير حالة طلبه.",
    discard: "تراجع",
    proceed: "متابعة",
    updated: "تم تحديث الطلب #{n}",
    updatedPanel: "تم تحديث الطلب",
    backTitle: "إعادة الطلب إلى اللوحة",
    backNote: "سيظهر الطلب من جديد في عمود «تم التوصيل» على لوحة الطلبات. لن يتغيّر شيء في الطلب نفسه.",
    backYes: "إعادة إلى اللوحة",
    backDone: "أُعيد الطلب #{n} إلى اللوحة",
    backDoneHint: "تجده في «تم التوصيل»",
    backAlready: "الطلب #{n} موجود على اللوحة أصلًا: {status}",
    backNoteIn: (status: string) => `سيظهر الطلب من جديد في قائمة الطلبات ضمن «${status}». لن يتغيّر شيء في الطلب نفسه.`,
    backDoneHintIn: (status: string) => `تجده في قائمة الطلبات ضمن «${status}»`,
    order: "طلب",
    close: "إغلاق",
    copied: "تم النسخ",
    items: "المنتجات",
    subtotal: "المجموع الفرعي",
    delivery: "التوصيل",
    noCharge: "بدون رسوم",
    free: "مجاني",
    feeByStore: feeOpenWords.ar.byStore,
    total: "الإجمالي",
    method: "الطريقة",
    pickup: "الاستلام",
    pickupNote: "يأتي العميل إلى المتجر",
    address: "العنوان",
    fee: "رسوم التوصيل",
    coupon: "كود الخصم",
    payState: "حالة الدفع",
    unpaid: "غير مدفوع بعد",
    ways: { dukkan: "شحن بسطة", own: "توصيل المتجر", pickup: "استلام من المتجر" },
    journey: "مسار الطلب",
    stepDone: "تم",
    invoice: "الفاتورة",
    moveTo: "نقل إلى: ",
    archiveTitle: "الأرشيف",
    archiveSub: "الطلبات المسلَّمة التي انتهيت منها، وكل طلب ملغي أو مسترجع أو محذوف. افتح أي طلب لرؤية تفاصيله، أو أعده إلى اللوحة.",
    backToOrders: "العودة إلى الطلبات",
    archiveSetTitle: "نقل الطلبات المسلَّمة إلى الأرشيف",
    archiveSetText: "تختار متى تختفي من اللوحة. تستطيع دائمًا سحب أي طلب مسلَّم إلى «الأرشيف» بنفسك.",
    archiveWhen: (h: number) => (h === 0 ? "يدويًا فقط" : ({ 48: "بعد يومين", 72: "بعد 3 أيام", 168: "بعد أسبوع", 336: "بعد أسبوعين", 720: "بعد شهر" } as Record<number, string>)[h] ?? `بعد ${arCount(h, { one: "ساعة", two: "ساعتين", few: "ساعات", many: "ساعة" })}`),
    archiveSaved: "حُفظ الاختيار",
    archiveSavedOff: "تبقى الطلبات المسلَّمة حتى تنقلها بنفسك",
    savedRule: (when: string) => `تنتقل الطلبات المسلَّمة إلى الأرشيف ${when}`,
    archiveSearch: "ابحث برقم الطلب أو اسم العميل",
    noResults: "لا نتائج",
    archiveEmpty: "لا طلبات في الأرشيف بعد",
    chipEmpty: "لا طلبات هنا",
    archiveEmptyWait: (when: string) => `اسحب طلبًا من «تم التوصيل» إلى «الأرشيف»، أو انتظر ${when} بعد توصيله.`,
    archiveEmptyManual: "اسحب طلبًا من «تم التوصيل» إلى «الأرشيف» متى انتهيت منه.",
    deliveredAgo: (days: number) => (days >= 2 ? `سُلِّم قبل ${arCount(days, { one: "يوم", two: "يومين", few: "أيام", many: "يومًا" })}` : "سُلِّم قبل قليل"),
    backBtn: "إعادة إلى اللوحة",
    ruleAuto: (when: string) => `تنتقل الطلبات المسلَّمة إلى الأرشيف ${when} من توصيلها، أو اسحبها إليه. وتنتقل الطلبات الملغاة والمسترجعة إليه فورًا.`,
    ruleManual: "لا تنتقل الطلبات المسلَّمة وحدها؛ اسحبها إلى «الأرشيف» متى انتهيت منها. وتنتقل الطلبات الملغاة والمسترجعة إليه فورًا.",
    archiveOff: "أوقفت بسطة الأرشيف حاليًا.",
    manual: "طلب يدوي",
    manualSub: "لطلب وصلك بالهاتف أو الرسائل.",
    errPhone: "رقم جوال أردني من 9 أرقام يبدأ بـ 77 أو 78 أو 79.",
    name: "الاسم",
    products: "المنتجات",
    productLabel: "المنتج",
    soldOut: "نفد",
    less: "أنقص",
    more: "زِد",
    removeProduct: "احذف المنتج",
    addProduct: "أضف منتجًا",
    quantity: "الكمية",
    pickupNoFee: "يأتي العميل إلى المتجر، بدون رسوم توصيل.",
    feeLabel: "رسوم التوصيل",
    errFee: "رسوم بالدينار، مثل 2.50",
    errProducts: "أضف منتجًا إلى الطلب.",
    errTooBig: "أقصى قيمة للطلب الواحد 1,000,000 دينار. قلّل الكمية.",
    soon: "قريبًا!",
    note: "ملاحظة (اختياري)",
    created: "أُنشئ الطلب",
    noProducts: "أضف منتجات من صفحة المنتجات أولًا.",
    taxWaiting: "لم تصل نسب ضريبة المبيعات من بسطة بعد، لذا ستُحفظ منتجات هذا الطلب دون نسبة ضريبة.",
  },
};

/** How many pieces, as the cards say it: 1 item / 2 items; قطعة واحدة، قطعتان، 3 قطع، 11 قطعة */
export const piecesText = (n: number, lang: Lang) =>
  lang === "ar" ? arCount(n, { one: "قطعة واحدة", two: "قطعتان", few: "قطع", many: "قطعة" }) : `${countNum(n)} ${n === 1 ? "item" : "items"}`;

/** How long ago, as the cards say it: «قبل دقيقة»، «قبل 6 د»، «قبل ساعة»، «قبل ساعتين»، «أمس», "6 min ago", "2 h ago" */
export function agoText(t: number, lang: Lang, now = Date.now()): string {
  const m = Math.max(0, Math.floor((now - t) / 60_000));
  const ar = lang === "ar";
  if (m < 1) return ar ? "الآن" : "Just now";
  if (m < 60) return ar ? (m === 1 ? "قبل دقيقة" : `قبل ${m} د`) : `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return ar ? `قبل ${arCount(h, { one: "ساعة", two: "ساعتين", few: "ساعات", many: "ساعة" })}` : `${h} h ago`;
  /* the days by the calendar in Jordan: 26 hours can be two days ago, and "Yesterday" is only yesterday */
  const d = Math.max(1, jordanDaysAgo(t, now));
  if (d === 1) return ar ? "أمس" : "Yesterday";
  return ar ? `قبل ${arCount(d, { one: "يوم", two: "يومين", few: "أيام", many: "يومًا" })}` : `${d} days ago`;
}

/** When the order was placed, named as such, so it is never read as the time of its stage: "Placed 6 h ago", «أُنشئ الطلب قبل 6 ساعات» */
export function placedAgo(t: number, lang: Lang, now = Date.now()): string {
  const ago = agoText(t, lang, now);
  return lang === "ar" ? `أُنشئ الطلب ${ago}` : `Placed ${ago.replace(/^[JY]/, (c) => c.toLowerCase())}`;
}

type Row = { key: keyof InvoiceSettings; label: string; hint?: string };

/* The «تخصيص الفواتير» page (components/Invoices.tsx), as in the owner's mock-up of 13 Dec 2026 (redesign/wip/store-settings.js,
   item 29): one A4 invoice for every store (no printer receipt and no choice between the two). */
type InvoiceCopy = {
  title: string;
  /* the page head: its small label, its title (the last words in the brand colour) and the line under it */
  eyebrow: string;
  headTitle: string;
  headAccent: string;
  headSub: string;
  reset: string;
  sampleNote: string;
  preview: string;
  /* the order rows' box first, then product, then store (owner, 9 Dec) */
  groups: { title: string; rows: Row[] }[];
  shared: string;
  issueTitle: string;
  invoiceTitle: string;
  invoiceTitleHint: string;
  language: string;
  langs: [string, string];
  storeName: string;
  storeNameHint: string;
  taxNumber: string;
  taxNumberHint: string;
  showLogo: string;
  thanks: string;
  thanksText: string;
  thanksHint: string;
  qr: string;
  qrHint: string;
  saved: string;
  customPh: string;
  sendWhen: string;
  sendWhenHint: string;
  pickStatuses: string;
  design: string;
  logoSize: string;
  logoPos: string;
  positions: Record<Pos, string>;
  primaryFont: string;
  secondaryFont: string;
  bold: string;
  regular: string;
  colorLabel: string;
  watermark: string;
  stamp: string;
  chooseWatermark: string;
  chooseStamp: string;
  opacity: string;
  stampPos: string;
  drop: string;
  dropHint: string;
  badImage: string;
  remove: string;
  save: string;
  unsaved: string;
  /* an order's invoice, opened from the order (components/Orders.tsx) */
  orderInvoice: string;
  print: string;
  close: string;
};

export type InvoiceSettings = {
  /* the invoice's title: empty is «فاتورة» / "Invoice" in the invoice's language */
  customTitle: string;
  invoiceLang: Lang;
  storeName: string;
  /* the seller's sales tax number, for stores registered for sales tax (digits only, may be empty); shown only with taxOn */
  taxOn: boolean;
  taxNumber: string;
  /* the store's logo, the thank-you note (its own words, or the default when empty) and the store's QR code */
  logo: boolean;
  thanks: boolean;
  thanksText: string;
  qr: boolean;
  image: boolean;
  description: boolean;
  zeroTax: boolean;
  summary: boolean;
  notes: boolean;
  policy: boolean;
  receiver: boolean;
  address: boolean;
  contact: boolean;
  /* the one status the invoice is sent at (processing, shipping or delivered), kept as a list of one */
  sendStatuses: StatusKey[];
  logoSize: number;
  logoPos: Pos;
  primaryBold: boolean;
  primaryColor: string;
  secondaryBold: boolean;
  secondaryColor: string;
  /* the watermark and the stamp, printed on the store's invoices while each is on: the picture (its address on Bastah's
     server, "/media/<id>", sent like every store picture, components/media.ts; picture data only while it could not be
     sent yet, or signed out), its opacity and (the stamp) its place. Diwan can switch both off for every store (platform
     setting invoice_marks). */
  watermarkOn: boolean;
  watermarkImage: string;
  watermarkOpacity: number;
  stampOn: boolean;
  stampImage: string;
  stampOpacity: number;
  stampPos: Pos;
};

/** Where the merchant's invoice settings are kept (synced to his account with his other store data, and read by the
    server for the invoice emails and their invoice page, server/invoiceEmails.ts) */
export const INVOICE_KEY = "seen-invoice";

export type Pos = "right" | "center" | "left";

/** The statuses an invoice can be sent at: one of these three (owner, 9 Dec: not awaiting payment or review, cancelled or refunded) */
export const INVOICE_SEND_AT = ["processing", "shipping", "delivered"] as const satisfies readonly StatusKey[];

export const defaultInvoice: InvoiceSettings = {
  customTitle: "",
  invoiceLang: "ar",
  storeName: "",
  taxOn: false,
  taxNumber: "",
  logo: true,
  thanks: true,
  thanksText: "",
  qr: true,
  image: true,
  description: true,
  zeroTax: false,
  summary: true,
  notes: true,
  policy: true,
  receiver: false,
  address: false,
  contact: true,
  sendStatuses: ["delivered"],
  logoSize: 30,
  logoPos: "center",
  primaryBold: true,
  primaryColor: "#000000",
  secondaryBold: false,
  secondaryColor: "#000000",
  watermarkOn: false,
  watermarkImage: "",
  watermarkOpacity: 69,
  stampOn: false,
  stampImage: "",
  stampOpacity: 30,
  stampPos: "left",
};

export const invoiceCopy: Record<Lang, InvoiceCopy> = {
  en: {
    title: "Invoice customization",
    eyebrow: "Invoices",
    headTitle: "An invoice ",
    headAccent: "in your brand",
    headSub: "Every change shows on the invoice at once.",
    reset: "Restore defaults",
    sampleNote: "This is a sample invoice for preview only, not a real document.",
    preview: "Preview",
    shared: "Invoice settings",
    issueTitle: "How the invoice is issued",
    invoiceTitle: "Invoice title",
    invoiceTitleHint: "The title your customer sees on the invoice.",
    language: "Invoice language",
    langs: ["العربية", "English"],
    storeName: "Store name",
    storeNameHint: "Customize the text shown before your store name in the “Issued by” section.",
    taxNumber: "Sales tax number",
    taxNumberHint: "If your store is registered for sales tax, your tax number must show on every invoice.",
    showLogo: "Show the logo",
    thanks: "Thank-you note",
    thanksText: "Thank-you note text",
    thanksHint: "Leave it empty to use the default text.",
    qr: "Store QR code on the invoice",
    qrHint: "The same code as on the store link page, with “Scan to shop again”.",
    saved: "Saved",
    customPh: "Invoice",
    sendWhen: "When is the invoice sent",
    sendWhenHint: "Pick the order status at which the invoice is emailed to the customer automatically (when they gave an email).",
    pickStatuses: "Choose a status",
    design: "Design and branding",
    logoSize: "Logo size",
    logoPos: "Logo position",
    positions: { right: "Right", center: "Center", left: "Left" },
    primaryFont: "Primary text",
    secondaryFont: "Secondary text",
    bold: "Bold",
    regular: "Regular",
    colorLabel: "Color",
    watermark: "Add a watermark",
    stamp: "Add the invoice stamp",
    chooseWatermark: "Upload your watermark",
    chooseStamp: "Upload your stamp",
    opacity: "Opacity",
    stampPos: "Stamp position",
    drop: "Drag the image here and drop it",
    dropHint: "PNG or JPG. It is printed on your invoices.",
    badImage: "Choose a PNG or JPG image.",
    remove: "Remove",
    save: "Save",
    unsaved: "You have unsaved changes",
    orderInvoice: "Invoice for order #",
    print: "Print",
    close: "Close",
    groups: [
      {
        title: "Order and invoice information",
        rows: [
          { key: "zeroTax", label: "Show tax fields when the value is zero", hint: "Applies to real invoices when the tax value is zero." },
          { key: "summary", label: "Show the order summary on the invoice" },
          { key: "notes", label: "Show order notes" },
          { key: "policy", label: "Show return and exchange policy" },
          { key: "receiver", label: "Show the receiver details when someone else collects the order", hint: "Applies when a receiver is named on the order." },
        ],
      },
      {
        title: "Product information",
        rows: [
          { key: "image", label: "Show product image" },
          { key: "description", label: "Show product description" },
        ],
      },
      {
        title: "Store and contact information",
        rows: [
          { key: "address", label: "Show store address" },
          { key: "contact", label: "Show contact details" },
        ],
      },
    ],
  },
  ar: {
    title: "تخصيص الفواتير",
    eyebrow: "الفواتير",
    headTitle: "فاتورة ",
    headAccent: "بهويتك",
    headSub: "كل تغيير يظهر على الفاتورة فوراً.",
    reset: "استعادة الإعدادات الافتراضية",
    sampleNote: "هذه الفاتورة عينة مخصصة لغرض المعاينة فقط، وليست مستندًا حقيقيًا.",
    preview: "معاينة",
    shared: "إعدادات الفاتورة",
    issueTitle: "طريقة إصدار الفاتورة",
    invoiceTitle: "عنوان الفاتورة",
    invoiceTitleHint: "العنوان الذي يظهر للعميل في الفاتورة.",
    language: "لغة الفاتورة",
    langs: ["العربية", "English"],
    storeName: "اسم المتجر",
    storeNameHint: "خصّص النص الظاهر قبل اسم المتجر في قسم «صادرة من».",
    taxNumber: "الرقم الضريبي",
    taxNumberHint: "إذا كان متجرك مسجّلًا في ضريبة المبيعات، يجب أن يظهر رقمك الضريبي على كل فاتورة.",
    showLogo: "إظهار الشعار",
    thanks: "ملاحظة شكر",
    thanksText: "نص ملاحظة الشكر",
    thanksHint: "اتركه فارغًا ليظهر النص الافتراضي.",
    qr: "رمز QR لمتجرك على الفاتورة",
    qrHint: "نفس رمز صفحة رابط المتجر، مع «امسح للتسوق مرة أخرى».",
    saved: "تم الحفظ",
    customPh: "فاتورة",
    sendWhen: "متى تُرسل الفاتورة",
    sendWhenHint: "اختر حالة الطلب التي تُرسل عندها الفاتورة تلقائيًا إلى بريد الزبون (إن كتب بريده).",
    pickStatuses: "اختر الحالة",
    design: "التصميم والعلامة التجارية",
    logoSize: "حجم الشعار",
    logoPos: "موضع الشعار",
    positions: { right: "يمين", center: "وسط", left: "يسار" },
    primaryFont: "الخط الأساسي",
    secondaryFont: "الخط الفرعي",
    bold: "عريض",
    regular: "عادي",
    colorLabel: "اللون",
    watermark: "أضف علامة مائية",
    stamp: "أضف ختم الفاتورة",
    chooseWatermark: "ارفع علامتك المائية",
    chooseStamp: "ارفع ختمك",
    opacity: "الشفافية",
    stampPos: "موضع الختم",
    drop: "اسحب الصورة وأفلتها هنا",
    dropHint: "PNG أو JPG. تُطبع الصورة على فواتيرك.",
    badImage: "اختر صورة PNG أو JPG.",
    remove: "إزالة",
    save: "حفظ",
    unsaved: "لديك تغييرات غير محفوظة",
    orderInvoice: "فاتورة الطلب #",
    print: "طباعة",
    close: "إغلاق",
    groups: [
      {
        title: "معلومات الطلب والفاتورة",
        rows: [
          { key: "zeroTax", label: "إظهار حقول الضريبة عند كون قيمتها صفرًا", hint: "ينطبق هذا الإعداد على الفواتير الفعلية عند كون قيمة الضريبة صفرًا." },
          { key: "summary", label: "إظهار ملخص الطلب في الفاتورة" },
          { key: "notes", label: "إظهار ملاحظة الطلب" },
          { key: "policy", label: "إظهار سياسة الاستبدال والاسترجاع" },
          { key: "receiver", label: "إظهار بيانات المستلم عند استلام الطلب شخص آخر", hint: "ينطبق هذا الإعداد عند وجود مستلم مذكور في الطلب." },
        ],
      },
      {
        title: "معلومات المنتج",
        rows: [
          { key: "image", label: "إظهار صورة المنتج" },
          { key: "description", label: "إظهار وصف المنتجات" },
        ],
      },
      {
        title: "معلومات المتجر والتواصل",
        rows: [
          { key: "address", label: "إظهار عنوان المتجر" },
          { key: "contact", label: "إظهار بيانات التواصل" },
        ],
      },
    ],
  },
};

/* Words printed on the invoice itself, in the invoice's own language. The sample ones (customer, address, note...) are
   only on the page's preview; an order's invoice prints the order's own. */
export const invoiceWords: Record<Lang, Record<string, string>> = {
  en: {
    title: "Invoice",
    no: "Invoice no.",
    orderNo: "Order no.",
    date: "Date",
    from: "Issued by",
    to: "Issued to",
    payment: "Payment details",
    shipping: "Shipping details",
    method: "Payment method",
    amount: "Amount",
    carrier: "Shipped with",
    weight: "Total weight",
    eta: "Expected delivery",
    etaVal: "2 working days",
    product: "Product",
    qty: "Qty",
    price: "Price",
    sum: "Total",
    sub: "Subtotal",
    ship: "Shipping fees",
    tax0: "Sales tax (0%)",
    taxIn: "Sales tax included ({rate}%)",
    taxNo: "Tax no.",
    grand: "Grand total",
    notes: "Order notes",
    deliveryNotes: "Delivery notes",
    contact: "Contact details",
    returns: "Return and exchange policy",
    returnsText: "Items can be exchanged or returned within 7 days of delivery in their original condition.",
    receiver: "Receiver",
    receiverName: "Sample Receiver",
    orderNote: "Please wrap as a gift",
    customer: "Sample Customer",
    address: "Abdali Boulevard, Amman, Jordan",
    product1: "Sample product",
    product2: "Second sample product",
    desc: "The description you wrote on its page",
    carrier1: "Bastah Ship",
    storeAddress: "Store address",
    kg: "kg",
    cur: "JOD",
    sampleDate: "Dec 4, 2026 · 10:42 AM",
    thanks: "Thank you for shopping with us",
    scan: "Scan to shop again",
    /* an order's own invoice: the ways to pay, picking it up, and a coupon's discount (not on the sample) */
    cash: "Cash on delivery",
    cliq: "CliQ",
    card: "Card",
    pickup: "Pickup from the store",
    ownCourier: "The store's courier",
    discount: "Discount",
    size: "Size",
    colour: "Colour",
  },
  ar: {
    title: "فاتورة",
    no: "رقم الفاتورة",
    orderNo: "رقم الطلب",
    date: "التاريخ",
    from: "صادرة من",
    to: "صادرة إلى",
    payment: "تفاصيل الدفع",
    shipping: "تفاصيل الشحن",
    method: "طريقة الدفع",
    amount: "المبلغ",
    carrier: "شركة التوصيل",
    weight: "الوزن الإجمالي",
    eta: "المدة المتوقعة للتسليم",
    etaVal: "يومان عمل",
    product: "المنتج",
    qty: "الكمية",
    price: "السعر",
    sum: "المجموع",
    sub: "الإجمالي الفرعي",
    ship: "رسوم الشحن",
    tax0: "ضريبة المبيعات (0%)",
    taxIn: "ضريبة المبيعات (مشمولة) {rate}%",
    taxNo: "الرقم الضريبي",
    grand: "إجمالي الطلب",
    notes: "ملاحظات على الطلب",
    deliveryNotes: "ملاحظات التوصيل",
    contact: "بيانات التواصل",
    returns: "سياسة الاستبدال والاسترجاع",
    returnsText: "يمكن استبدال المنتجات أو إرجاعها خلال 7 أيام من التسليم بحالتها الأصلية.",
    receiver: "المستلم",
    receiverName: "مستلم تجريبي",
    orderNote: "يرجى التغليف كهدية",
    customer: "عميل تجريبي",
    address: "بوليفارد العبدلي، عمّان، الأردن",
    product1: "منتج تجريبي",
    product2: "منتج تجريبي آخر",
    desc: "وصف المنتج كما كتبته في صفحته",
    carrier1: "شحن بسطة",
    storeAddress: "عنوان المتجر",
    kg: "كجم",
    cur: "د.أ",
    sampleDate: "4 ديسمبر 2026 · 10:42 ص",
    thanks: "شكراً لتسوقك معنا",
    scan: "امسح للتسوق مرة أخرى",
    cash: "الدفع عند الاستلام",
    cliq: "كليك",
    card: "بطاقة",
    pickup: "استلام من المتجر",
    ownCourier: "مندوب المتجر",
    discount: "الخصم",
    size: "المقاس",
    colour: "اللون",
  },
};

/* The invoice page a store's customer opens from his invoice email (app/invoice, components/InvoiceLink.tsx): its bar
   above the sheet in the invoice's language, and what it says when the link opens no invoice (in both languages, as
   the link doesn't say which one he reads) */
export const invoicePageCopy = {
  en: {
    print: "Print or save as PDF",
    printHint: "In the print window, choose “Save as PDF” to keep a copy.",
  },
  ar: {
    print: "اطبع أو احفظ PDF",
    printHint: "في نافذة الطباعة اختر «حفظ بصيغة PDF» لتحتفظ بنسخة.",
  },
  missing: {
    ar: "لم نجد هذه الفاتورة. تأكد من فتح الرابط كما وصلك في البريد.",
    en: "We couldn't find this invoice. Make sure you opened the link exactly as it came in the email.",
  },
  off: {
    ar: "عرض الفواتير من البريد غير متاح الآن. تواصل مع المتجر لتحصل على فاتورتك.",
    en: "Invoices can't be opened from email right now. Contact the store to get your invoice.",
  },
  /* older than Diwan's days (invoice_emails.days) */
  expired: {
    ar: "انتهت صلاحية هذا الرابط. اطلب الفاتورة من المتجر.",
    en: "This link has expired. Ask the store for your invoice.",
  },
  /* its order was cancelled or deleted */
  gone: {
    ar: "هذه الفاتورة لم تعد متاحة. اطلبها من المتجر إن احتجت إليها.",
    en: "This invoice is no longer available. Ask the store for it if you need it.",
  },
  /* opened too many times from one place in a short while */
  slow: {
    ar: "فُتحت هذه الصفحة مرات كثيرة. حاول مرة أخرى بعد دقائق.",
    en: "This page was opened too many times. Try again in a few minutes.",
  },
  /* the server couldn't look just now: the link may be fine */
  failed: {
    ar: "تعذّر فتح الفاتورة الآن. حاول مجددًا بعد قليل.",
    en: "We couldn't open the invoice right now. Try again in a moment.",
  },
  again: { ar: "حاول مجددًا", en: "Try again" },
  /* the store's name and a way to reach it, under "expired" and "gone" */
  store: { ar: "المتجر", en: "Store" },
  contact: { ar: "تواصل مع المتجر", en: "Contact the store" },
} as const;

/** What to say when not every order went to the archive. `left`: how many did not go for no answer or a refusal (still
    selected, to try again); `stayed`: the numbers of the ones no longer delivered. */
export function archiveNote(lang: Lang, { total, left, stayed }: { total: number; left: number; stayed: number[] }): { title: string; hint: string } {
  const b = boardCopy[lang];
  const more = stayed.length - 5;
  const names = stayed.slice(0, 5).map((n) => `\u2066#${n}\u2069`);
  if (more > 0) names.push(lang === "ar" ? `${countNum(more)} غيرها` : `${countNum(more)} more`);
  const last = names.length > 1 ? names.pop() : undefined;
  const list = names.join(lang === "ar" ? "، " : ", ") + (last ? (lang === "ar" ? ` و${last}` : ` and ${last}`) : "");
  const why = stayed.length ? b.archiveStayed(list, stayed.length) : "";
  const moved = total - left - stayed.length;
  if (moved > 0) return { title: b.archivedSome.replace("{x}", countNum(moved)).replace("{n}", countNum(total)), hint: [why, left ? b.archivedSomeHint : ""].filter(Boolean).join(" ") };
  return left ? { title: ordersCopy[lang].statusFailed, hint: why } : { title: why, hint: "" };
}

/** An order's status in words, wherever a list or a file shows it: one he deleted (a cancelled order with his reason:
    records.ts deletedWhy) says «محذوف» */
export const orderStatusName = (x: { status: StatusKey; deletedWhy?: string }, lang: Lang): string => (x.deletedWhy ? ordersCopy[lang].deleted : ordersCopy[lang].statuses[x.status]);
