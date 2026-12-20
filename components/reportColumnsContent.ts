/* The words of the report file's column picker (components/ReportsPanels.tsx CreateForm, rules in reportPicker.ts):
   each section's name, and the «؟» beside every column: one or two plain sentences on what the column counts and when,
   true to how components/reportColumns.ts works it out (owner, 20 Dec 2026). Arabic and English in step. The picker's
   other words (the sets, the bar) are with the panel's in reportsContent.ts files. */

import type { GroupKey } from "./reportPicker";

type Pair = readonly [string, string];

/** Each section's name */
export const GROUP_NAMES: Record<GroupKey, Pair> = {
  money: ["المبيعات والمبالغ", "Sales and amounts"],
  orders: ["الطلبات", "Orders"],
  pay: ["الدفع", "Payments"],
  costs: ["التكاليف والربح", "Costs and profit"],
  tax: ["المرتجعات والضريبة", "Refunds and tax"],
  stock: ["المخزون", "Stock"],
  visits: ["الزيارات", "Visits"],
  objection: ["الاعتراضات", "Objections"],
  details: ["التفاصيل", "Details"],
};

/* shared by the day files (Sales, Orders, Visitors) */
const DAY: Pair = [
  "اليوم الذي تخصه أرقام هذا الصف (بتوقيت الأردن). في فترة أطول من 400 يوم يصبح كل صف شهرًا.",
  "The day this row's numbers belong to (Jordan time). In a period longer than 400 days, each row is a month.",
];
const SOLD: Pair = [
  "عدد الطلبات التي أصبحت مبيعات في هذا اليوم: وُصّلت للعميل، أو سُجّلت مدفوعة.",
  "How many orders became sales that day: delivered to the customer, or marked as paid.",
];
const PLACED: Pair = [
  "عدد الطلبات التي وصلتك في هذا اليوم. الطلبات التجريبية لا تُحسب.",
  "How many orders you got that day. Test orders are not counted.",
];
const NAME_ONLY: Pair = [
  "اسم العميل فقط. الهاتف والعنوان والبريد لا تكون في الملف أبدًا.",
  "The customer's name only. Their phone, address and email are never in the file.",
];
const FREE_DELIVERY: Pair = [
  "رسوم التوصيل التي دفعتها أنت حين ألغاها خصم التوصيل المجاني عن العميل. ولمندوبك الخاص هي تقدير.",
  "Delivery fees you paid yourself because a free delivery discount took them off for the customer. For your own courier it is an estimate.",
];

/** The «؟» beside each column, by the saved section number and the column's id */
export const COLUMN_HELP: Record<number, Record<string, Pair>> = {
  /* Sales: one row per day */
  0: {
    day: DAY,
    sold: SOLD,
    gross: ["ثمن المنتجات المباعة في هذا اليوم قبل الخصومات، دون التوصيل.", "The price of the products sold that day, before discounts and without delivery."],
    discounts: ["ما خصمته الخصومات من ثمن المنتجات المباعة في هذا اليوم.", "How much discounts took off the price of the products sold that day."],
    net: ["ما دفعه العملاء ثمنًا للمنتجات المباعة في هذا اليوم بعد الخصومات، دون التوصيل.", "What customers paid for the products sold that day, after discounts and without delivery."],
    delivery: ["رسوم التوصيل التي دفعها العملاء على الطلبات المباعة في هذا اليوم.", "The delivery fees customers paid on the orders sold that day."],
    charged: ["كل ما دفعه العملاء على الطلبات المباعة في هذا اليوم: صافي المبيعات مع رسوم التوصيل.", "Everything customers paid on the orders sold that day: net sales plus delivery fees."],
    cash: ["من كل ما دفعه العملاء في هذا اليوم: ما دُفع نقدًا عند الاستلام.", "Of everything customers paid that day: the part paid in cash on delivery."],
    cliq: ["من كل ما دفعه العملاء في هذا اليوم: ما دُفع عبر كليك.", "Of everything customers paid that day: the part paid by CliQ."],
    card: ["من كل ما دفعه العملاء في هذا اليوم: ما دُفع بالبطاقة.", "Of everything customers paid that day: the part paid by card."],
    payNone: ["من كل ما دفعه العملاء في هذا اليوم: ما كان على طلبات أضفتها بنفسك دون تحديد طريقة الدفع.", "Of everything customers paid that day: the part on orders you added yourself without saying how they paid."],
    onWayCount: ["الطلبات التي وصلتك في هذا اليوم وكانت ما زالت في الطريق في نهاية الفترة، لم يُدفع ثمنها بعد.", "Orders you got that day that were still on their way at the end of the period, not paid yet."],
    onWayAmount: ["صافي مبيعات تلك الطلبات التي ما زالت في الطريق: مال تتوقعه حين تُسلَّم.", "The net sales of those orders still on their way: money you expect once they are delivered."],
    commission: ["عمولة بسطة على طلبات متجرك، في يوم أصبح كل طلب مبيعًا، بعد طرح ما أُعيد منها عند الإرجاع. الطلبات التي تضيفها بنفسك بلا عمولة.", "Bastah's commission on your store's orders, on the day each became a sale, less any given back on refunds. Orders you add yourself have none."],
    commissionAnswers: ["جزء العمولة الذي غيّرته ردود بسطة على اعتراضاتك في هذا اليوم (غالبًا بالسالب). وهو داخل عمود العمولة أصلًا.", "The part of the commission that Bastah's answers to your objections changed that day (usually below 0). It is already inside the commission column."],
    cogs: ["كم كلّفتك المنتجات المباعة في هذا اليوم، من سعر التكلفة المحفوظ وقت البيع، بعد طرح البضاعة المرتجعة. الطلبات التي تكلفتها غير معروفة لا تُحسب.", "What the products sold that day cost you, from the cost price saved when they sold, less goods returned. Orders with an unknown cost are left out."],
    cogsBack: ["تكلفة البضاعة التي رجعت مع المرتجعات في هذا اليوم، بالسالب. وهي مطروحة من تكلفة البضاعة أصلًا.", "The cost of the goods that came back with refunds that day, below 0. It is already taken off the cost of goods."],
    cogsUnknown: ["عدد القطع المباعة في هذا اليوم التي ليس لها سعر تكلفة، فلا تُعرف تكلفتها ولا ربحها.", "How many pieces sold that day have no cost price, so their cost and profit can't be worked out."],
    freeDelivery: FREE_DELIVERY,
    vatDue: ["ضريبة المبيعات داخل مبيعاتك بعد طرح الضريبة التي أُعيدت مع المرتجعات.", "The sales tax inside your sales, less the tax given back with refunds."],
    costs: ["كل تكاليف الطلبات المعروفة تكلفتها كاملة: تكلفة البضاعة وعمولة بسطة والتوصيل المجاني وضريبة المبيعات المستحقة.", "All the costs of the orders whose every cost is known: cost of goods, Bastah commission, free delivery and sales tax due."],
    profit: ["ما بقي لك: صافي المبيعات بعد المرتجعات ناقص إجمالي التكاليف، للطلبات المعروفة تكلفتها كاملة.", "What you kept: net sales after refunds minus total costs, for the orders whose every cost is known."],
    unknownCost: ["صافي مبيعات الطلبات التي فيها منتج بلا سعر تكلفة. لا تدخل في الربح.", "The net sales of orders with a product that has no cost price. They are left out of the profit."],
    handTotalOnly: ["طلبات مباعة أضفتها بنفسك بالمجموع فقط دون منتجات، فتكلفتها غير معروفة.", "Sold orders you added yourself with only a total and no products, so their cost is unknown."],
    refundsCount: ["عدد الطلبات المباعة التي أُرجعت أو أُلغيت في هذا اليوم، أيًّا كان يوم بيعها.", "How many sold orders were refunded or cancelled that day, whatever day they were sold."],
    refundsAmount: ["المال الذي أُعيد للعملاء في هذا اليوم، مع رسوم التوصيل.", "The money given back to customers that day, delivery fees included."],
    refundsNet: ["جزء المنتجات مما أُعيد في هذا اليوم: صافي المبيعات دون التوصيل.", "The products' part of what was given back that day: net sales, without delivery."],
    afterRefunds: ["صافي المبيعات ناقص صافي المرتجعات: ما جلبته المنتجات فعلًا.", "Net sales minus the refunds' net sales: what the products really brought in."],
    vat: ["ضريبة المبيعات الموجودة داخل أسعار المنتجات المباعة في هذا اليوم.", "The sales tax already inside the prices of the products sold that day."],
    vatRefunds: ["ضريبة المبيعات التي أُعيدت مع مرتجعات هذا اليوم.", "The sales tax given back with that day's refunds."],
  },
  /* Orders: one row per day, each order as it stood at the end of the period */
  1: {
    day: DAY,
    placed: PLACED,
    sold: SOLD,
    delivered: ["من طلبات هذا اليوم: كم منها وُصّل حتى نهاية الفترة.", "Of the orders you got that day: how many were delivered by the end of the period."],
    cancelled: ["من طلبات هذا اليوم: كم منها كان ملغيًا في نهاية الفترة.", "Of the orders you got that day: how many were cancelled at the end of the period."],
    refunded: ["من طلبات هذا اليوم: كم منها كان مسترجعًا في نهاية الفترة.", "Of the orders you got that day: how many were refunded at the end of the period."],
    open: ["من طلبات هذا اليوم: كم منها لم ينتهِ بعد في نهاية الفترة: جديد، أو قيد المراجعة، أو قيد التجهيز، أو خرج للتوصيل.", "Of the orders you got that day: how many were not finished at the end of the period: new, in review, being prepared or out for delivery."],
    store: ["من طلبات هذا اليوم: ما طلبه العملاء من متجرك.", "Of the orders you got that day: the ones customers placed on your store."],
    hand: ["من طلبات هذا اليوم: ما أضفته بنفسك (من واتساب أو إنستغرام أو اتصال مثلًا).", "Of the orders you got that day: the ones you added yourself (from WhatsApp, Instagram or a call, for example)."],
    dukkan: ["من طلبات هذا اليوم: كم منها يُوصَّل بشحن بسطة.", "Of the orders you got that day: how many go with Bastah Ship."],
    own: ["من طلبات هذا اليوم: كم منها يوصّله مندوبك الخاص.", "Of the orders you got that day: how many go with your own courier."],
    pickup: ["من طلبات هذا اليوم: كم منها يستلمه العميل من المتجر.", "Of the orders you got that day: how many the customer picks up from the store."],
    units: ["عدد القطع المباعة في هذا اليوم، في الطلبات التي أصبحت مبيعات.", "How many pieces were sold that day, on the orders that became sales."],
    average: ["صافي المبيعات مقسومًا على الطلبات المباعة: ما يجلبه الطلب الواحد في المتوسط، دون التوصيل.", "Net sales divided by sold orders: what one sold order brings on average, without delivery."],
  },
  /* Order lines: one row per order placed in the period */
  7: {
    number: ["رقم الطلب، وهو نفسه رقم الفاتورة.", "The order's number. It is also its invoice number."],
    placedAt: ["يوم الطلب ووقته (بتوقيت الأردن).", "The day and time the order was placed (Jordan time)."],
    deliveredAt: ["يوم توصيل الطلب أول مرة، إن وُصّل حتى نهاية الفترة.", "The day the order was first delivered, if it was by the end of the period."],
    status: ["أين كان الطلب في نهاية الفترة: جديد، أو قيد التجهيز، أو تم التوصيل، أو ملغي…", "Where the order stood at the end of the period: new, being prepared, delivered, cancelled…"],
    channel: ["من أين جاء الطلب: من متجرك، أو أضفته بنفسك (ومن أين).", "Where the order came from: your store, or added by you (and from where)."],
    customer: NAME_ONLY,
    city: ["المدينة التي يُوصَّل إليها الطلب.", "The city the order goes to."],
    products: ["كل منتج في الطلب، مع مقاسه أو لونه وكميته.", "Each product in the order, with its size or colour and how many."],
    gross: ["ثمن منتجات الطلب قبل الخصم، دون التوصيل.", "The price of the order's products before the discount, without delivery."],
    discount: ["ما خصمه الخصم من ثمن منتجات الطلب.", "How much the discount took off the order's products."],
    discountCode: ["اسم الخصم أو الكود الذي استُخدم في الطلب.", "The name of the discount or code used on the order."],
    delivery: ["رسوم التوصيل التي دفعها العميل على هذا الطلب.", "The delivery fee the customer paid on this order."],
    way: ["كيف يُوصَّل الطلب (شحن بسطة، أو مندوبك الخاص، أو استلام من المتجر) وبأي سرعة.", "How the order is delivered (Bastah Ship, your own courier or pickup) and how fast."],
    total: ["كل ما يدفعه العميل على الطلب: المنتجات بعد الخصم مع التوصيل.", "Everything the customer pays on the order: the products after the discount, plus delivery."],
    pay: ["كيف يدفع العميل: عند الاستلام، أو كليك، أو بطاقة.", "How the customer pays: cash on delivery, CliQ or card."],
    paid: ["في نهاية الفترة: مدفوع، أو للتحصيل، أو طلب تجريبي لم يُحصَّل فيه شيء.", "At the end of the period: paid, still to collect, or a test order where nothing was charged."],
    rate: ["النسبة التي تأخذها بسطة من طلب المتجر هذا. الطلبات التي تضيفها بنفسك بلا عمولة.", "The percent Bastah takes from this store order. Orders you add yourself have none."],
    commission: ["عمولة بسطة على هذا الطلب حتى نهاية الفترة. فارغ إن لم تكن عليه عمولة.", "Bastah's commission on this order by the end of the period. Empty when it has none."],
    cogs: ["كم كلّفتك منتجات الطلب، من سعر التكلفة المحفوظ وقت البيع. «التكلفة غير معروفة» إن كان فيه منتج بلا تكلفة.", "What the order's products cost you, from the cost price saved when it sold. «Cost unknown» if a product has none."],
    paidAt: ["اليوم الذي أصبح فيه الطلب مدفوعًا، إن بقي مدفوعًا في نهاية الفترة.", "The day the order became paid, if it was still paid at the end of the period."],
    cancelledAt: ["يوم إلغاء الطلب، إن بقي ملغيًا في نهاية الفترة.", "The day the order was cancelled, if it was still cancelled at the end of the period."],
    refundedAt: ["يوم استرجاع الطلب، إن بقي مسترجعًا في نهاية الفترة.", "The day the order was refunded, if it was still refunded at the end of the period."],
    vat: ["ضريبة المبيعات الموجودة داخل أسعار هذا الطلب.", "The sales tax inside this order's prices."],
    freeDelivery: FREE_DELIVERY,
  },
  /* Customers: one row per customer who bought in the period */
  2: {
    customer: ["اسم العميل من أحدث طلباته. الهاتف والعنوان والبريد لا تكون في الملف أبدًا.", "The customer's name, from their newest order. Their phone, address and email are never in the file."],
    city: ["المدينة في أحدث طلبات العميل.", "The city on the customer's newest order."],
    orders: ["عدد طلباته التي أصبحت مبيعات في الفترة.", "How many of their orders became sales in the period."],
    spent: ["كل ما دفعه على تلك الطلبات، مع التوصيل.", "Everything they paid on those orders, delivery included."],
    average: ["صافي مبيعاته مقسومًا على طلباته: ما يجلبه طلبه الواحد في المتوسط، دون التوصيل.", "Their net sales divided by their orders: what one of their orders brings on average, without delivery."],
    first: ["يوم أول شراء له من متجرك.", "The day of their first purchase from your store."],
    last: ["يوم آخر شراء له، حتى نهاية الفترة.", "The day of their last purchase, up to the end of the period."],
    lost: ["كم من طلباته في الفترة كان ملغيًا أو مسترجعًا في نهايتها.", "How many of their orders in the period were cancelled or refunded at its end."],
  },
  /* Payments: one row per way to pay */
  5: {
    method: ["طريقة دفع العملاء: عند الاستلام، أو كليك، أو بطاقة. «غير مسجّلة» لطلبات أضفتها دون تحديدها.", "How customers paid: cash on delivery, CliQ or card. «Not recorded» is for orders you added without saying how."],
    orders: ["الطلبات التي دُفعت في الفترة، مع طلبات الفترة التي ما زالت للتحصيل في نهايتها. التجريبية لا تُحسب.", "The orders paid in the period, plus the period's orders still to collect at its end. Test orders are not counted."],
    received: ["المال المستلم: ما دفعه العملاء على الطلبات التي أصبحت مبيعات في الفترة، مع التوصيل.", "Money received: what customers paid on the orders that became sales in the period, delivery included."],
    toCollect: ["مال ما زال للتحصيل على طلبات الفترة التي كانت ما زالت في الطريق في نهايتها.", "Money still to collect on the period's orders that were still on their way at its end."],
    total: ["المستلم مع ما زال للتحصيل.", "Received plus still to collect."],
    test: ["طلبات تجريبية بالبطاقة أو كليك في الفترة: لم يُحصَّل فيها شيء، فلا تُحسب.", "Test orders by card or CliQ in the period: nothing was charged, so they are not counted."],
    refunded: ["المال الذي أُعيد للعملاء في الفترة، حسب طريقة دفعهم.", "The money given back to customers in the period, by the way they paid."],
  },
  /* Inventory: one row per product */
  6: {
    product: ["اسم المنتج. المنتج الذي حذفته وبيع في الفترة له صف خاص.", "The product's name. A product you deleted that sold in the period has its own row."],
    category: ["تصنيفات المنتج.", "The product's categories."],
    brand: ["العلامة التجارية للمنتج.", "The product's brand."],
    price: ["سعر المنتج قبل التخفيض، كما هو الآن.", "The product's price before any sale price, as it is now."],
    sale: ["سعر التخفيض للمنتج كما هو الآن. فارغ إن لم يكن له تخفيض.", "The product's sale price as it is now. Empty when it has none."],
    cost: ["كم تكلّفك القطعة الواحدة، كما هو محفوظ في المنتج الآن.", "What one piece costs you, as saved on the product now."],
    inStock: ["كم قطعة كانت لديك في نهاية الفترة. «بلا حد» إن كنت لا تعدّ مخزونه.", "How many pieces you had at the end of the period. «No limit» if you don't count its stock."],
    options: ["كم قطعة لديك من كل مقاس ولون الآن (اليوم، لا في نهاية الفترة).", "How many pieces of each size and colour you have now (today, not at the end of the period)."],
    status: ["في نهاية الفترة: متوفر، أو قارب على النفاد، أو نفد.", "At the end of the period: in stock, running low or sold out."],
    value: ["القطع المتوفرة في نهاية الفترة مضروبة في سعر التكلفة اليوم.", "The pieces in stock at the end of the period times today's cost price."],
    units: ["كم قطعة بيعت من هذا المنتج في الفترة.", "How many pieces of this product were sold in the period."],
    shown: ["هل يرى العملاء المنتج في متجرك، أم هو مخفي.", "Whether customers can see the product on your store, or it is hidden."],
    sku: ["الرمز الذي وضعته للمنتج، ولكل مقاس أو لون إن كان له رمز.", "Your own code for the product, and for each size or colour that has one."],
    stockAtEnd: ["كم قطعة كانت لديك في نهاية آخر يوم من الفترة. «بلا حد» إن كنت لا تعدّ مخزونه.", "How many pieces you had at the end of the period's last day. «No limit» if you don't count its stock."],
  },
  /* Abandoned carts: one row per cart */
  4: {
    customer: ["اسم العميل فقط، لا هاتفه ولا بريده أبدًا.", "The customer's name only, never their phone or email."],
    products: ["ما كان في السلة، مع المقاس والكمية.", "What was in the cart, with the size and how many."],
    total: ["قيمة منتجات السلة.", "What the products in the cart were worth."],
    left: ["يوم ووقت آخر تعديل للعميل على السلة قبل أن يتركها.", "The day and time the customer last changed the cart before leaving it."],
    status: ["هل أصبحت السلة طلبًا، أم أُرسل تذكير، أم لم يُرسل تذكير بعد.", "Whether the cart became an order, a reminder was sent, or no reminder yet."],
    reminders: ["كم تذكيرًا أُرسل للعميل بشأن هذه السلة.", "How many reminders were sent to the customer about this cart."],
    lastReminder: ["يوم ووقت آخر تذكير.", "The day and time of the last reminder."],
    order: ["رقم الطلب الذي أصبحته السلة، إن أصبحت طلبًا.", "The number of the order the cart became, if it did."],
    orderAt: ["يوم أصبحت السلة ذلك الطلب.", "The day the cart became that order."],
  },
  /* Visitors: one row per day */
  3: {
    day: DAY,
    visitors: ["عدد الأشخاص المختلفين الذين فتحوا متجرك في هذا اليوم. محفوظ لآخر 30 يومًا فقط.", "How many different people opened your store that day. Kept for the last 30 days only."],
    visits: ["عدد مرات دخول الناس إلى متجرك في هذا اليوم. بعد 30 دقيقة دون فتح شيء تبدأ زيارة جديدة.", "How many times people came to your store that day. After 30 minutes without opening anything, a new visit starts."],
    views: ["عدد الصفحات التي فُتحت في متجرك في هذا اليوم. محفوظ لآخر 30 يومًا فقط.", "How many pages were opened on your store that day. Kept for the last 30 days only."],
    orders: PLACED,
    conversion: ["الطلبات مقسومة على الزيارات، بالنسبة المئوية: كم من الزيارات انتهت بطلب.", "Orders divided by visits, in percent: how many visits ended in an order."],
  },
  /* Bastah commission statement: one row per delivered store order */
  8: {
    number: ["رقم طلب المتجر.", "The store order's number."],
    placedAt: ["يوم الطلب.", "The day the order was placed."],
    deliveredAt: ["يوم توصيل الطلب: من يومها تبدأ عمولته.", "The day the order was delivered: its commission starts from then."],
    base: ["ما تُحسب عليه العمولة: منتجات الطلب بعد الخصم، دون التوصيل.", "What the commission is worked out on: the order's products after the discount, without delivery."],
    rate: ["النسبة التي تأخذها بسطة. «حدّدها رد بسطة» حين حدّد ردها على اعتراضك المبلغ.", "The percent Bastah takes. «Set by Bastah's answer» when its answer to your objection set the amount."],
    commission: ["عمولة بسطة على هذا الطلب، بعد أي رد على اعتراض.", "Bastah's commission on this order, after any answer to an objection."],
    dueAt: ["اليوم والوقت الذي يجب دفع العمولة قبله.", "The day and time the commission must be paid by."],
    state: ["أين وصلت العمولة: مستحقة، أو متأخرة، أو مدفوعة، أو معلّقة لاعتراض، أو أُلغيت، أو أُعيدت.", "Where the commission stands: due, late, paid, set aside for an objection, waived or given back."],
    covered: ["كم غطّت دفعاتك المؤكَّدة من هذه العمولة.", "How much of this commission your confirmed payments have covered."],
    left: ["ما بقي عليك دفعه من هذه العمولة.", "What is still left to pay on this commission."],
    objection: ["رقم اعتراضك على هذا الطلب، إن اعترضت.", "The number of your objection on this order, if you made one."],
    reason: ["سبب اعتراضك.", "Why you objected."],
    answer: ["ما قررته بسطة: قيد المراجعة، أو أُلغيت العمولة، أو صُحّح المبلغ، أو بقيت كما هي.", "What Bastah decided: under review, commission waived, amount corrected, or kept as it is."],
    corrected: ["مبلغ العمولة الجديد، حين صحّحته بسطة.", "The new commission amount, when Bastah corrected it."],
  },
};

/** A column's «؟» words in a language; "" when it has none */
export const columnHelp = (section: number, id: string, lang: "ar" | "en"): string => {
  const p = COLUMN_HELP[section]?.[id];
  return p ? p[lang === "ar" ? 0 : 1] : "";
};

/** A section's name in a language */
export const groupName = (key: GroupKey, lang: "ar" | "en"): string => GROUP_NAMES[key][lang === "ar" ? 0 : 1];
