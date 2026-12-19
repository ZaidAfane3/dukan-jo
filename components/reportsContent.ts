/* The words of the merchant Reports page (components/Reports.tsx, ReportsActivity.tsx, reportFiles.ts), in the
   mock-up's own words (redesign: V.reports, wip/heatmap.js, wip/home-products-reports.js section 14), Arabic and English
   in step. The older section reports (?section=) keep their words in content.ts reports and Reports.tsx. */

import { arCount } from "./undo";

/* Arabic counted nouns (1 طلب واحد · 2 طلبان · 3–10 طلبات · 11–99 طلبًا · 100 طلب), English one or many */
const orders = (n: number, ar: boolean) =>
  ar ? arCount(n, { one: "طلب واحد", two: "طلبان", few: "طلبات", many: "طلبًا" }) : `${n.toLocaleString("en-US")} ${n === 1 ? "order" : "orders"}`;
const visits = (n: number, ar: boolean) =>
  ar ? arCount(n, { one: "زيارة واحدة", two: "زيارتان", few: "زيارات", many: "زيارة" }) : `${n.toLocaleString("en-US")} ${n === 1 ? "visit" : "visits"}`;
/* "in the last N months" (the calendar's span), with the Arabic dual and plural */
const lastMonths = (n: number, ar: boolean) =>
  ar ? (n === 1 ? "خلال آخر شهر" : n === 2 ? "خلال آخر شهرين" : n <= 10 ? `خلال آخر ${n} أشهر` : `خلال آخر ${n} شهرًا`) : `in the last ${n} month${n > 1 ? "s" : ""}`;

/* month names for the custom range's text (the date picker's own, components/dash/DatePicker.tsx) */
const AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function words(ar: boolean) {
  const t = (a: string, e: string) => (ar ? a : e);
  return {
    eyebrow: t("التقارير", "Reports"),
    /* the title's last word is in the accent font */
    title: [t("أرقامك ", "Your numbers, "), t("بوضوح", "clearly")] as const,
    sub: t("المبيعات، الزوار، الدفع، والأوقات الأنشط.", "Sales, visitors, payments and your busiest hours."),
    /* the page's period: the last 7 days, the last 30 days (chosen first), the last 365 days */
    periods: [t("7 أيام", "7 days"), t("30 يوماً", "30 days"), t("السنة", "Year")],
    periodLabel: t("الفترة", "Period"),
    /* the fourth choice: a start and an end day he picks (the shared date picker's pair); once picked, the choice shows
       the range itself (rangeText) */
    custom: t("فترة مخصصة", "Custom range"),
    customTitle: t("اختر الفترة", "Choose the range"),
    customStart: t("بداية الفترة", "Start of the range"),
    customEnd: t("نهاية الفترة", "End of the range"),
    customHint: t("ليوم واحد، اختر اليوم نفسه مرتين.", "For one day, pick the same day twice."),
    /* «1 – 15 ديسمبر 2026», «28 نوفمبر – 15 ديسمبر 2026», «28 ديسمبر 2025 – 3 يناير 2026»; English as the date picker
       writes dates ("Dec 1 – 15, 2026"); Western digits in both */
    rangeText: (from: Date, to: Date) => {
      const M = ar ? AR_MONTHS : EN_MONTHS;
      const [d1, m1, y1, d2, m2, y2] = [from.getDate(), from.getMonth(), from.getFullYear(), to.getDate(), to.getMonth(), to.getFullYear()];
      const one = y1 === y2 && m1 === m2 && d1 === d2;
      if (ar) {
        if (one) return `${d1} ${M[m1]} ${y1}`;
        if (y1 === y2 && m1 === m2) return `${d1} – ${d2} ${M[m1]} ${y1}`;
        if (y1 === y2) return `${d1} ${M[m1]} – ${d2} ${M[m2]} ${y1}`;
        return `${d1} ${M[m1]} ${y1} – ${d2} ${M[m2]} ${y2}`;
      }
      if (one) return `${M[m1]} ${d1}, ${y1}`;
      if (y1 === y2 && m1 === m2) return `${M[m1]} ${d1} – ${d2}, ${y1}`;
      if (y1 === y2) return `${M[m1]} ${d1} – ${M[m2]} ${d2}, ${y1}`;
      return `${M[m1]} ${d1}, ${y1} – ${M[m2]} ${d2}, ${y2}`;
    },
    manage: t("إدارة التقارير", "Manage reports"),
    create: t("إنشاء تقرير", "Create report"),
    /* the owner's decision (decisions-later.md, Reports 12): the old side menu's sections become one button; it opens
       the three sections below (sec), the owner's model being a store-performance report (18 Dec 2026) */
    sections: t("أقسام التقارير", "Report sections"),
    currency: t("د.أ", "JOD"),
    kpis: [t("صافي المبيعات", "Net sales"), t("الطلبات", "Orders"), t("الزيارات", "Visits"), t("عملاء جدد", "New customers")],
    /* a change badge with nothing earlier to compare with */
    noCompare: t("لا توجد أرقام سابقة للمقارنة", "Nothing earlier to compare with"),
    /* visits are counted for a store signed in and open at its link (server/storeVisits.ts) */
    visitsOff: t("تُحسب الزيارات لمتجر مسجّل الدخول ومفتوح على رابطه.", "Visits are counted for a store that is signed in and open at its link."),
    dailySales: t("المبيعات اليومية", "Daily sales"),
    thisMonth: t("هذا الشهر", "this month"),
    lastMonth: t("الشهر الماضي", "last month"),
    salesOn: (day: string, amount: string) => `${day} · ${amount}`,
    payments: t("طرق الدفع", "Payment methods"),
    pays: { cash: t("الدفع عند الاستلام", "Cash on delivery"), cliq: t("كليك", "CliQ"), card: t("بطاقة", "Card"), none: t("غير مسجّلة", "Not recorded") },
    /* under the count in the ring's centre */
    ordersUnit: t("طلب", "orders"),
    best: t("الأكثر مبيعاً", "Best sellers"),
    noData: t("لا بيانات بعد", "No data yet"),
    loading: t("جارٍ تحميل أرقامك…", "Loading your numbers…"),
    failed: t("تعذّر تحميل طلباتك. تحقق من الاتصال وحاول مرة أخرى.", "Your orders couldn't be loaded. Check your connection and try again."),
    retry: t("حاول مرة أخرى", "Try again"),

    /* «نشاط متجرك» (wip/heatmap.js) */
    heat: {
      title: t("نشاط متجرك", "Your store's activity"),
      hoursTitle: t("أوقات الذروة", "Busiest times"),
      hoursSub: t("متى يشتري عملاؤك أكثر", "When your customers buy most"),
      perDay: { orders: t("الطلبات يوميًا", "Orders per day"), sales: t("المبيعات يوميًا", "Sales per day"), visits: t("الزيارات يوميًا", "Visits per day") },
      view: t("طريقة العرض", "View"),
      calendar: t("التقويم", "Calendar"),
      byHour: t("حسب الساعة", "By hour"),
      measure: t("المقياس", "Measure"),
      metrics: { orders: t("الطلبات", "Orders"), sales: t("المبيعات", "Sales"), visits: t("الزيارات", "Visits") },
      none: { orders: t("لا طلبات", "No orders"), sales: t("لا مبيعات", "No sales"), visits: t("لا زيارات", "No visits") },
      count: (n: number, metric: "orders" | "visits") => (metric === "orders" ? orders(n, ar) : visits(n, ar)),
      lastMonths: (n: number) => lastMonths(n, ar),
      lastWeeks: (n: number) => t(`خلال آخر ${n} أسابيع`, `in the last ${n} weeks`),
      last30: t("خلال آخر 30 يومًا", "in the last 30 days"),
      busiestDay: t("أكثر يوم: ", "busiest day: "),
      peak: t("الذروة: ", "Peak: "),
      less: t("أقل", "Less"),
      more: t("أكثر", "More"),
      bestTime: t("أفضل وقت لإرسال العروض: ", "Best time to send offers: "),
      aria: t("خريطة نشاط المتجر. ", "Store activity heatmap. "),
      ariaHours: t("خريطة أوقات الذروة. ", "Busiest times heatmap. "),
      empty: t("ستظهر هنا أيام نشاط متجرك بعد أول طلب", "Your store's activity shows here after your first order"),
      days: ar ? ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"] : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
      daysShort: ar ? ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"] : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
      months: ar
        ? ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"]
        : ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
      /* 12-hour times: «9 م» on the grid, «9 م» / "9 pm" in the tooltip, «8–10 مساءً» in sentences */
      hourShort: (h: number) => (ar ? `${h % 12 || 12} ${h < 12 ? "ص" : "م"}` : `${h % 12 || 12}${h < 12 ? "a" : "p"}`),
      hourLong: (h: number) => (ar ? `${h % 12 || 12} ${h < 12 ? "ص" : "م"}` : `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`),
      hourRange: (h1: number, h2: number) => {
        const a = h1 % 12 || 12;
        const b = h2 % 12 || 12;
        if (ar) return `${a}–${b} ${h2 <= 12 ? "صباحًا" : h2 < 18 ? "ظهرًا" : "مساءً"}`;
        return `${a}–${b} ${h2 >= 12 ? "pm" : "am"}`;
      },
    },

    /* «أقسام التقارير»: Summary, Sales and Orders (components/ReportSections.tsx). Each card's «?» is a title, one or two
       plain sentences and, where there is one, how it is worked out (the formula's parts with = + − × ÷ between them) */
    sec: {
      tabsLabel: t("أقسام التقارير", "Report sections"),
      tabs: { summary: t("الملخص", "Summary"), sales: t("المبيعات", "Sales"), orders: t("الطلبات", "Orders") },
      back: t("العودة إلى النظرة العامة", "Back to the overview"),
      gross: {
        title: t("إجمالي المبيعات", "Gross sales"),
        desc: t(
          "قيمة الطلبات المباعة قبل الخصومات: سعر كل منتج × كميته، مع رسوم التوصيل. الطلبات الملغاة والمستردة لا تدخل فيه.",
          "What your sold orders were worth before discounts: each product's price × its quantity, plus delivery fees. Cancelled and refunded orders aren't in it.",
        ),
        formula: [t("إجمالي المبيعات", "Gross sales"), "=", t("صافي المبيعات", "Net sales"), "+", t("الخصومات", "Discounts")],
      },
      net: {
        title: t("صافي المبيعات", "Net sales"),
        desc: t(
          "ما دفعه العملاء فعلًا بعد الخصومات، مع رسوم التوصيل. يُحسب الطلب حين يُسلَّم، والطلب الذي أضفته بنفسك حين يصبح مدفوعًا.",
          "What customers actually paid after discounts, delivery fees included. An order counts once it's delivered, and one you added yourself once it's paid.",
        ),
        formula: [t("صافي المبيعات", "Net sales"), "=", t("إجمالي المبيعات", "Gross sales"), "−", t("الخصومات", "Discounts")],
      },
      costs: {
        title: t("إجمالي التكاليف", "Total costs"),
        desc: t(
          "كل ما تعرفه بسطة من تكاليف طلباتك: ما كلّفتك المنتجات، ورسوم التوصيل، وعمولة بسطة.",
          "Every cost of your orders that Bastah knows: what the products cost you, delivery fees and Bastah's commission.",
        ),
        formula: [t("إجمالي التكاليف", "Total costs"), "=", t("تكلفة المنتجات", "Cost of goods"), "+", t("رسوم التوصيل", "Delivery fees"), "+", t("عمولة بسطة", "Bastah commission")],
      },
      profit: {
        title: t("صافي الربح", "Net profit"),
        desc: t(
          "ما يبقى لك من المنتجات التي لها سعر تكلفة، بعد تكلفتها وعمولة بسطة. المنتجات بلا سعر تكلفة لا تُحسب، كي لا تظهر ربحًا كاملًا.",
          "What you keep on the products that have a cost price, after their cost and Bastah's commission. Products with no cost price are left out, so they never show as 100% profit.",
        ),
        formula: [t("صافي الربح", "Net profit"), "=", t("ما دُفع في منتجات لها تكلفة", "Paid for products with a cost"), "−", t("تكلفتها", "Their cost"), "−", t("عمولة بسطة عليها", "Bastah commission on them")],
      },
      summary: {
        title: t("ملخص الأداء", "Performance summary"),
        desc: t(
          "أرقام الفترة سطرًا سطرًا، وبجانب كل منها نسبة تغيّره عن الفترة التي قبلها بنفس عدد الأيام.",
          "The period's figures line by line, each with how much it changed from the period just before it, of the same number of days.",
        ),
      },
      discounts: {
        title: t("الخصومات", "Discounts"),
        desc: t("ما خصمته أكواد الخصم والعروض التلقائية من الطلبات المباعة.", "What discount codes and automatic offers took off your sold orders."),
      },
      cogs: {
        title: t("تكلفة المنتجات المباعة", "Cost of goods sold"),
        desc: t(
          "ما كلّفتك المنتجات التي بعتها، من سعر التكلفة المكتوب في كل منتج. المنتجات بلا سعر تكلفة لا تدخل فيه.",
          "What the products you sold cost you, from the cost price on each product. Products with no cost price aren't in it.",
        ),
        formula: [t("تكلفة المنتجات", "Cost of goods"), "=", t("سعر التكلفة", "Cost price"), "×", t("الكمية المباعة", "Quantity sold")],
      },
      delivery: {
        title: t("رسوم التوصيل", "Delivery fees"),
        desc: t(
          "رسوم التوصيل التي دفعها العملاء في الطلبات المباعة. تذهب إلى شركة التوصيل، فتُحسب تكلفة.",
          "The delivery fees customers paid on your sold orders. They go to the courier, so they count as a cost.",
        ),
      },
      commission: {
        title: t("عمولة بسطة", "Bastah commission"),
        desc: t(
          "نسبة بسطة من طلبات متجرك الإلكتروني التي سُلِّمت، على المنتجات بعد الخصم ودون رسوم التوصيل. الطلبات التي تضيفها بنفسك بلا عمولة. يُحسب الطلب في يوم طلبه مثل باقي أسطر الملخص، أما المحفظة فتحسبه في يوم تسليمه، فإن اختلف رقمها لهذه الأيام ظهر تحت هذا السطر.",
          "Bastah's share of your delivered online-store orders, on the products after discounts and without the delivery fee. Orders you add yourself have none. An order counts on the day it was placed, like every line of this summary; your Wallet counts it on the day it was delivered, so when its figure for these days differs, it shows under this line.",
        ),
        formula: [t("عمولة بسطة", "Bastah commission"), "=", t("المنتجات بعد الخصم", "Products after discounts"), "×", t("نسبة العمولة", "Commission rate")],
      },
      /* under the commission line: the rate it was worked out at (each order keeps the rate it was placed at: one rate
         when every order of the period had it, none delivered yet: the store's rate now), or that the orders had
         different rates; and when Bastah's answer to an objection set some of it */
      rateNote: (rate: string) => t(`بنسبة ${rate}% من كل طلب مُسلَّم`, `${rate}% of each delivered order`),
      rateMixed: t("بنسبة كل طلب يوم طلبه", "At each order's rate from the day it was placed"),
      /* the Wallet's commission for the same days (it counts an order on the day it was delivered), when it differs */
      walletNote: (amount: string) => t(`في المحفظة لهذه الأيام: ${amount} (تُحسب يوم التسليم)`, `In your Wallet for these days: ${amount} (counted on the day delivered)`),
      rateAnswered: t("مع ردّ بسطة على اعتراضك", "With Bastah's answer to your objection"),
      /* no cost price on anything sold: the profit is not known, and this says how to get it */
      addCosts: t("أضف سعر التكلفة لمنتجاتك لترى الربح.", "Add cost prices to your products to see profit."),
      /* what customers paid for products with no cost price: in net sales, not in the profit, so the cards add up */
      costless: (amount: string) => t(`لا يدخل في الربح: ${amount} دُفعت في منتجات بلا سعر تكلفة`, `Not in the profit: ${amount} paid for products with no cost price`),
      unknownCost: (n: number) =>
        t(`${n === 1 ? "قطعة مباعة واحدة" : `${n} من القطع المباعة`} بلا سعر تكلفة، فلم تُحسب`, `${n === 1 ? "1 sold item has" : `${n} sold items have`} no cost price, so ${n === 1 ? "it isn't" : "they aren't"} counted`),

      sales: {
        title: t("المبيعات", "Sales"),
        desc: t("ما دفعه العملاء في الطلبات المباعة، يومًا بيوم خلال الفترة.", "What customers paid on sold orders, day by day across the period."),
      },
      orders: {
        title: t("عدد الطلبات", "Number of orders"),
        desc: t(
          "كل الطلبات التي وصلت في الفترة أيًّا كانت حالتها، يومًا بيوم. الطلبات التجريبية بالبطاقة أو كليك (لم يُخصم فيها شيء) لا تُحسب.",
          "Every order placed in the period, whatever its status, day by day. Card or CliQ test orders (nothing was charged) aren't counted.",
        ),
      },
      average: {
        title: t("متوسط قيمة الطلب", "Average order value"),
        desc: t("ما يدفعه العميل في الطلب الواحد في المتوسط.", "What a customer pays per order, on average."),
        formula: [t("متوسط قيمة الطلب", "Average order value"), "=", t("صافي المبيعات", "Net sales"), "÷", t("الطلبات المباعة", "Sold orders")],
      },
      repeat: {
        title: t("معدل تكرار الشراء", "Repeat purchase rate"),
        desc: t(
          "نسبة عملاء الفترة الذين اشتروا أكثر من مرة خلالها. نميّز العميل برقم هاتفه أو بريده.",
          "The share of the period's customers who bought more than once in it. A customer is told apart by phone number or email.",
        ),
        formula: [t("معدل تكرار الشراء", "Repeat rate"), "=", t("عملاء اشتروا أكثر من مرة", "Customers who came back"), "÷", t("كل العملاء", "All customers"), "×", "100"],
      },
      repeatItems: [t("عملاء اشتروا أكثر من مرة", "Customers who came back"), t("كل العملاء", "All customers")],
      refund: {
        title: t("معدل الاسترداد", "Refund rate"),
        desc: t("نسبة طلبات الفترة التي أُعيد لعملائها مبلغها.", "The share of the period's orders whose money was given back to the customer."),
        formula: [t("معدل الاسترداد", "Refund rate"), "=", t("الطلبات المستردة", "Refunded orders"), "÷", t("كل الطلبات", "All orders"), "×", "100"],
      },
      refundItems: [t("الطلبات المستردة", "Refunded orders"), t("كل الطلبات", "All orders")],
      recovery: {
        title: t("معدل استرجاع السلات المتروكة", "Abandoned cart recovery rate"),
        desc: t(
          "نسبة السلات المتروكة التي عاد أصحابها وأتمّوا الطلب.",
          "The share of abandoned carts whose customer came back and placed the order.",
        ),
        formula: [t("معدل الاسترجاع", "Recovery rate"), "=", t("سلات أصبحت طلبات", "Carts that became orders"), "÷", t("كل السلات المتروكة", "All abandoned carts"), "×", "100"],
      },
      recoveryItems: [t("سلات أصبحت طلبات", "Carts that became orders"), t("كل السلات المتروكة", "All abandoned carts")],
      /* the carts are counted for 7 or 30 days only (server/storeCarts.ts): a year or a custom range shows the last 30 */
      last30: t("آخر 30 يومًا", "Last 30 days"),
      cartsOff: t("تُحفظ السلات المتروكة لمتجر مسجّل الدخول ومفتوح على رابطه.", "Abandoned carts are kept for a store that is signed in and open at its link."),
      cartsFailed: t("تعذّر تحميل السلات المتروكة.", "Your abandoned carts couldn't be loaded."),
      salesByChannel: {
        title: t("المبيعات حسب القناة", "Sales by channel"),
        desc: t(
          "من أين جاءت مبيعاتك: متجرك الإلكتروني، أو الطلبات التي أضفتها بنفسك حسب مصدرها (واتساب، إنستغرام…).",
          "Where your sales came from: your online store, or the orders you added yourself by where they came from (WhatsApp, Instagram…).",
        ),
      },
      /* the same title as the activity card's by-hour view, which it is */
      peak: {
        title: t("أوقات الذروة", "Busiest times"),
        desc: t(
          "في أي يوم وساعة تصلك الطلبات أكثر. كلما كان المربع أغمق كانت الطلبات أكثر.",
          "Which days and hours bring you the most orders. The darker the square, the more orders.",
        ),
      },
      topProducts: {
        title: t("الأكثر مبيعًا بالقيمة", "Top products by sales"),
        desc: t(
          "المنتجات التي جلبت أكبر مبلغ في الفترة: سعرها × الكمية المباعة، قبل الخصومات.",
          "The products that brought in the most in the period: their price × the quantity sold, before discounts.",
        ),
      },
      promotions: {
        title: t("مبيعات العروض", "Discount sales"),
        desc: t(
          "أكواد الخصم والعروض التلقائية التي استُخدمت في الطلبات المباعة، ومبلغ تلك الطلبات.",
          "The discount codes and automatic offers used on your sold orders, and what those orders brought in.",
        ),
      },
      options: {
        title: t("الخيارات الأكثر مبيعًا", "Top product options"),
        desc: t(
          "الألوان والمقاسات التي جلبت أكبر مبلغ في الفترة، مع اسم منتجها.",
          "The colours and sizes that brought in the most in the period, with their product's name.",
        ),
      },
      categories: {
        title: t("المبيعات حسب التصنيف", "Sales by category"),
        desc: t(
          "مبيعات الفترة على تصنيفات منتجاتك (قبل الخصومات). المنتج الذي له أكثر من تصنيف يُحسب في أولها.",
          "The period's sales over your products' categories (before discounts). A product in several categories counts in its first one.",
        ),
      },
      brands: {
        title: t("المبيعات حسب العلامة التجارية", "Sales by brand"),
        desc: t(
          "مبيعات الفترة على العلامات التجارية التي كتبتها في منتجاتك (قبل الخصومات).",
          "The period's sales over the brands you wrote on your products (before discounts).",
        ),
      },
      noBrands: t("اكتب العلامة التجارية في منتجاتك لترى مبيعات كل علامة.", "Write the brand on your products to see each brand's sales."),

      perCustomer: {
        title: t("متوسط الطلبات لكل عميل", "Average orders per customer"),
        desc: t(
          "كم طلبًا طلبه العميل الواحد في المتوسط خلال الفترة. الطلبات الملغاة والمستردة والطلبات بلا هاتف أو بريد لا تُحسب.",
          "How many orders one customer placed on average in the period. Cancelled and refunded orders, and orders with no phone or email, aren't counted.",
        ),
        formula: [t("متوسط الطلبات لكل عميل", "Orders per customer"), "=", t("طلبات العملاء", "Customers' orders"), "÷", t("عدد العملاء", "Customers")],
      },
      /* under the average: what it comes from */
      perCustomerFrom: (o: number, c: number) =>
        ar ? `${orders(o, true)} من ${arCount(c, { one: "عميل واحد", two: "عميلين", few: "عملاء", many: "عميلًا" })}` : `${orders(o, false)} from ${c.toLocaleString("en-US")} ${c === 1 ? "customer" : "customers"}`,
      noCourier: {
        title: t("طلبات بلا شركة توصيل", "Orders with no courier"),
        desc: t(
          "طلبات توصيل لم تُسلَّم بعد ولم يُختر لها شحن بسطة ولا مندوبك. اختر لها طريقة التوصيل من صفحة الطلبات لتخرج إلى العميل.",
          "Delivery orders not delivered yet that have no courier chosen: neither Bastah Ship nor your own. Choose one on the Orders page so they go out.",
        ),
      },
      openOrders: t("فتح الطلبات", "Open orders"),
      cancel: {
        title: t("معدل الإلغاء", "Cancellation rate"),
        desc: t("نسبة الطلبات الملغاة من طلبات الفترة.", "The share of the period's orders that were cancelled."),
        formula: [t("معدل الإلغاء", "Cancellation rate"), "=", t("الطلبات الملغاة", "Cancelled orders"), "÷", t("كل الطلبات", "All orders"), "×", "100"],
      },
      cancelItems: [t("الطلبات الملغاة", "Cancelled orders"), t("كل الطلبات", "All orders")],
      ordersByChannel: {
        title: t("الطلبات حسب القناة", "Orders by channel"),
        desc: t(
          "كم طلبًا جاء من متجرك الإلكتروني، وكم طلبًا أضفته بنفسك حسب مصدره.",
          "How many orders came from your online store, and how many you added yourself, by where they came from.",
        ),
      },
      ways: {
        title: t("الطلبات حسب طريقة التسليم", "Orders by delivery way"),
        desc: t(
          "كيف تصل طلبات الفترة إلى عملائك: شحن بسطة، أو مندوبك الخاص، أو الاستلام من المتجر.",
          "How the period's orders reach your customers: Bastah Ship, your own courier, or pickup from the store.",
        ),
      },
      wayNames: { dukkan: t("شحن بسطة", "Bastah Ship"), own: t("مندوبك الخاص", "Your own courier"), pickup: t("استلام من المتجر", "Pickup from the store"), nothing: t("لا شيء للتوصيل", "Nothing to deliver"), none: t("لم تُختر بعد", "Not chosen yet") },
      pending: {
        title: t("طلبات بانتظار التجهيز", "Orders waiting to go out"),
        desc: t(
          "طلبات الفترة التي لم تخرج إلى العميل بعد: جديدة، أو قيد المراجعة، أو قيد التجهيز.",
          "The period's orders that haven't gone out to the customer yet: new, in review, or being prepared.",
        ),
      },
      /* a channel: the online store, an order he added with no source saved */
      online: t("المتجر الإلكتروني", "Online store"),
      manual: t("أضفته بنفسك", "Added by you"),
      otherCategory: t("بلا تصنيف", "No category"),
      units: (n: number) => (ar ? arCount(n, { one: "قطعة واحدة", two: "قطعتان", few: "قطع", many: "قطعة" }) : `${n.toLocaleString("en-US")} ${n === 1 ? "unit" : "units"}`),
      ordersN: (n: number) => orders(n, ar),
      /* under a big count: "order" / «طلب» (Arabic keeps «طلب» under any number) */
      orderUnit: (n: number) => (ar ? "طلب" : n === 1 ? "order" : "orders"),
      noData: t("لا بيانات في هذه الفترة", "No data in this period"),
    },

    /* «إدارة التقارير» and «إنشاء تقرير» (wip/home-products-reports.js section 14) */
    files: {
      /* the panels' titles (the same words as the buttons that open them) */
      manageTitle: t("إدارة التقارير", "Manage reports"),
      createTitle: t("إنشاء تقرير", "Create report"),
      close: t("إغلاق", "Close"),
      cancel: t("إلغاء", "Cancel"),
      empty: t("لا توجد تقارير بعد", "No reports yet"),
      emptyHint: t("أنشئ تقريرًا لتنزيله بصيغة Excel (CSV) أو PDF.", "Create a report to download it as Excel (CSV) or PDF."),
      download: t("تنزيل", "Download"),
      remove: t("حذف", "Delete"),
      name: t("اسم التقرير", "Report name"),
      placeholder: t("مثال: مبيعات الشهر", "For example: This month's sales"),
      nameError: t("اكتب اسمًا للتقرير.", "Give the report a name."),
      type: t("نوع التقرير", "Report type"),
      period: t("الفترة", "Period"),
      format: t("صيغة الملف", "File format"),
      formats: ["Excel (CSV)", "PDF"],
      /* by the saved section number (components/reportColumns.ts FILES); the form offers them in TYPE_ORDER */
      types: [t("المبيعات", "Sales"), t("الطلبات", "Orders"), t("العملاء", "Customers"), t("الزوار", "Visitors"), t("السلات المتروكة", "Abandoned carts"), t("المدفوعات", "Payments"), t("المخزون", "Inventory"), t("الطلبات بالتفصيل", "Order lines"), t("كشف عمولة بسطة", "Bastah commission statement")],
      /* the columns he ticks for the file (the same for the CSV and the PDF) */
      columns: t("أعمدة الملف", "Columns in the file"),
      columnsCount: (n: number, all: number) => (ar ? `${n} من ${all}` : `${n} of ${all}`),
      /* the saved report's line in «إدارة التقارير» */
      columnsLine: (n: number, all: number) => (ar ? `الأعمدة: ${n} من ${all}` : `Columns: ${n} of ${all}`),
      selectAll: t("تحديد الكل", "Select all"),
      selectNone: t("إلغاء الكل", "Select none"),
      columnsError: t("اختر عمودًا واحدًا على الأقل.", "Pick at least one column."),
      edit: t("تعديل", "Edit"),
      editTitle: t("تعديل التقرير", "Edit report"),
      saveEdit: t("حفظ التعديل", "Save changes"),
      updated: t("تم تعديل التقرير", "Report updated"),
      ranges: [t("آخر 7 أيام", "Last 7 days"), t("آخر 30 يومًا", "Last 30 days"), t("هذا الشهر", "This month")],
      saved: t("تم حفظ التقرير", "Report saved"),
      printHint: t("اختر «حفظ بصيغة PDF» في نافذة الطباعة", "Choose “Save as PDF” in the print window"),
      downloaded: t("تم تنزيل التقرير", "Report downloaded"),
      deleted: t("تم حذف التقرير", "Report deleted"),
      /* a report whose numbers could not be read now (the orders, the visits or the carts): nothing is downloaded */
      notMade: t("تعذّر إنشاء الملف الآن. حاول مرة أخرى.", "The file couldn't be made now. Try again."),
      /* the file's own words */
      fileWords: {
        report: t("التقرير", "Report"),
        store: t("المتجر", "Store"),
        type: t("نوع التقرير", "Report type"),
        period: t("الفترة", "Period"),
        created: t("تاريخ الإنشاء", "Created"),
        fallbackName: t("تقرير", "Report"),
        brand: t("بسطة", "Bastah"),
        day: t("اليوم", "Day"),
        totalSales: t("إجمالي المبيعات", "Total sales"),
        discounts: t("الخصومات", "Discounts"),
        netSales: t("صافي المبيعات", "Net sales"),
        orders: t("الطلبات", "Orders"),
        cancelled: t("ملغاة", "Cancelled"),
        average: t("متوسط الطلب", "Average order"),
        customer: t("العميل", "Customer"),
        spent: t("المشتريات", "Spent"),
        city: t("المدينة", "City"),
        visits: t("الزيارات", "Visits"),
        views: t("مشاهدات الصفحات", "Page views"),
        products: t("المنتجات", "Products"),
        total: t("المجموع", "Total"),
        cartStatus: t("حالة السلة", "Cart status"),
        reminded: t("تم إرسال تذكير", "Reminder sent"),
        notReminded: t("لم يتم التذكير", "Not reminded"),
        recovered: t("أصبحت طلبًا", "Became an order"),
        method: t("طريقة الدفع", "Payment method"),
        amount: t("المبلغ", "Amount"),
        product: t("المنتج", "Product"),
        price: t("السعر", "Price"),
        inStock: t("المتوفر", "In stock"),
        status: t("الحالة", "Status"),
        soldOut: t("نفد", "Sold out"),
        low: t("قارب على النفاد", "Running low"),
        available: t("متوفر", "In stock"),
        unlimited: t("بلا حد", "No limit"),
        /* a report with no rows says why, instead of an empty table */
        none: t("لا بيانات في هذه الفترة", "No data in this period"),
        notTracked: t("لا يُتتبّع بعد لهذا المتجر", "Not tracked yet for this store"),
      },
    },
  };
}

const AR = words(true);
const EN = words(false);
export type ReportsWords = typeof AR;
export const reportsCopy: Record<"ar" | "en", ReportsWords> = { ar: AR, en: EN };
