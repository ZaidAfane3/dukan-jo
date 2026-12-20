/* The words of the merchant Reports page (components/Reports.tsx, ReportsActivity.tsx, reportFiles.ts), in the
   mock-up's own words (redesign: V.reports, wip/heatmap.js, wip/home-products-reports.js section 14), Arabic and English
   in step. The older section reports (?section=) keep their words in content.ts reports and Reports.tsx. */

import type { Period } from "./storeNumbers";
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
const AR_MONTHS_LONG = AR_MONTHS;
const EN_MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const AR_QUARTERS = ["الربع الأول", "الربع الثاني", "الربع الثالث", "الربع الرابع"];

function words(ar: boolean) {
  const t = (a: string, e: string) => (ar ? a : e);
  const rangeText = (from: Date, to: Date) => {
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
  };
  /* a period as it is written: its own name, the month, quarter or year, or the range */
  const periodName = (p: Period): string => {
    const day = (k: string) => {
      const [y, m, d] = k.split("-").map(Number);
      return new Date(y, m - 1, d);
    };
    switch (p.kind) {
      case "last7":
        return t("آخر 7 أيام", "Last 7 days");
      case "last30":
        return t("آخر 30 يومًا", "Last 30 days");
      case "thisMonth":
        return t("هذا الشهر", "This month");
      case "last365":
        return t("آخر 365 يومًا", "Last 365 days");
      case "month":
        return `${(ar ? AR_MONTHS_LONG : EN_MONTHS_LONG)[p.month - 1]} ${p.year}`;
      case "quarter":
        return ar ? `${AR_QUARTERS[p.quarter - 1]} ${p.year}` : `Q${p.quarter} ${p.year}`;
      case "year":
        return String(p.year);
      case "custom":
        return rangeText(day(p.from), day(p.to));
    }
  };
  return {
    eyebrow: t("التقارير", "Reports"),
    /* the title's last word is in the accent font */
    title: [t("أرقامك ", "Your numbers, "), t("بوضوح", "clearly")] as const,
    sub: t("المبيعات، الزوار، الدفع، والأوقات الأنشط.", "Sales, visitors, payments and your busiest hours."),
    /* the page's period: this month (chosen first, its name: periodName); then «فترة أخرى» opens the choice of any month,
       quarter or year (every day a Jordan day; closed months, owner 20 Dec 2026: whole months only) */
    otherPeriod: t("فترة أخرى", "Other period"),
    otherTitle: t("اختر الفترة", "Choose the period"),
    otherKinds: { month: t("أي شهر", "Any month"), quarter: t("أي ربع سنة", "Any quarter"), year: t("أي سنة", "Any year") },
    pickMonth: t("الشهر", "Month"),
    pickQuarter: t("ربع السنة", "Quarter"),
    pickYear: t("السنة", "Year"),
    apply: t("عرض", "Show"),
    jordanTime: t("الأيام بتوقيت الأردن.", "Days are in Jordan time."),
    /* «ديسمبر 2026», «الربع الرابع 2026», «2026» */
    monthText: (y: number, m: number) => `${(ar ? AR_MONTHS_LONG : EN_MONTHS_LONG)[m - 1]} ${y}`,
    quarterText: (y: number, q: number) => (ar ? `${AR_QUARTERS[q - 1]} ${y}` : `Q${q} ${y}`),
    monthName: (m: number) => (ar ? AR_MONTHS_LONG : EN_MONTHS_LONG)[m - 1],
    quarterName: (q: number) => (ar ? AR_QUARTERS[q - 1] : `Q${q}`),
    periodLabel: t("الفترة", "Period"),
    /* «1 – 15 ديسمبر 2026», «28 نوفمبر – 15 ديسمبر 2026», «28 ديسمبر 2025 – 3 يناير 2026»; English as the date picker
       writes dates ("Dec 1 – 15, 2026"); Western digits in both */
    rangeText,
    /* a period as it is written: its own name, the month, quarter or year, or the range */
    periodName,
    /* closed months (owner, 20 Dec 2026): a month that ended is worked out once and saved; the open one is live */
    closedMonth: (date: string) => t(`شهر مُقفل · الأرقام محفوظة كما أُقفلت في ${date}`, `Closed month · figures saved when it closed on ${date}`),
    openMonth: t("الشهر الحالي · لم يُقفل بعد", "This month · not closed yet"),
    /* a quarter or a year: its saved months added up, with the open month live when it is inside */
    closedMonths: t("أشهر مُقفلة · الأرقام محفوظة كما أُقفل كل شهر", "Closed months · figures saved as each month closed"),
    someOpen: t("أشهر مُقفلة محفوظة، والشهر الحالي لم يُقفل بعد", "Closed months saved; this month not closed yet"),
    /* a month that has ended but could not be closed yet (not every order or its visits could be read): worked out now,
       closed on a later visit once it can be read whole */
    notClosed: t("لم يُقفل بعد · لم تُقرأ كل البيانات، فالأرقام محسوبة الآن", "Not closed yet · not all data could be read, so the figures are worked out now"),
    someNotClosed: t("بعض الأشهر لم تُقفل بعد · لم تُقرأ كل البيانات، فأرقامها محسوبة الآن", "Some months not closed yet · not all data could be read, so their figures are worked out now"),
    /* a month before the store was made (C5): nothing happened in it, never closed nor kept */
    beforeStore: t("قبل افتتاح متجرك", "Before your store opened"),
    /* a quarter or a year of a store made this month: the months before it and the open month, none closed yet */
    beforeOpen: t("قبل افتتاح متجرك، والشهر الحالي لم يُقفل بعد", "Before your store opened; this month not closed yet"),
    monthsLabel: t("الأشهر", "Months"),
    /* a report file's period line: its name with the real first and last Jordan day it covers (yyyy-mm-dd), worked out
       when the file is made («آخر 7 أيام: 13 – 19 ديسمبر 2026», "Last 7 days: Dec 13 – 19, 2026"); a custom range is its
       days already */
    periodDays: (p: Period, from: string, to: string): string => {
      const day = (k: string) => {
        const [y, m, d] = k.split("-").map(Number);
        return new Date(y, m - 1, d);
      };
      const days = rangeText(day(from), day(to));
      return p.kind === "custom" ? days : `${periodName(p)}: ${days}`;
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
    /* the daily chart's dashed line for a picked period still running: the same first days of the period before, not all
       of it (storeNumbers.ts periodSpans) */
    sameDaysOf: (name: string) => t(`الأيام نفسها من ${name}`, `Same days of ${name}`),
    salesOn: (day: string, amount: string) => `${day} · ${amount}`,
    payments: t("طرق الدفع", "Payment methods"),
    pays: { cash: t("الدفع عند الاستلام", "Cash on delivery"), cliq: t("كليك", "CliQ"), card: t("بطاقة", "Card"), none: t("غير مسجّلة", "Not recorded") },
    /* under the count in the ring's centre */
    ordersUnit: t("طلب", "orders"),
    best: t("الأكثر مبيعاً", "Best sellers"),
    noData: t("لا بيانات بعد", "No data yet"),
    loading: t("جارٍ تحميل أرقامك…", "Loading your numbers…"),
    failed: t("تعذّر تحميل طلباتك. تحقق من الاتصال وحاول مرة أخرى.", "Your orders couldn't be loaded. Check your connection and try again."),
    /* a month, quarter or year whose figures did not come (the server's closed months) */
    figuresFailed: t("تعذّر تحميل أرقام هذه الفترة. تحقق من الاتصال وحاول مرة أخرى.", "This period's figures couldn't be loaded. Check your connection and try again."),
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
      /* the sales split (owner, 19 Dec 2026), the same on the home page, here and in the files (storeNumbers.ts
         orderSplit / salesFigures): gross − discounts = net; net + delivery = total charged */
      gross: {
        title: t("إجمالي المبيعات", "Gross sales"),
        desc: t(
          "قيمة المنتجات المباعة قبل الخصومات: سعر كل منتج × كميته، دون رسوم التوصيل. الطلب الذي أضفته بنفسك بإجمالي فقط (بلا منتجات) يدخل بإجماليه. الطلبات التي أُلغيت قبل أن تصير مبيعة، والطلبات التجريبية، لا تدخل فيه. والطلب الذي استرجعته أو ألغيته بعد بيعه يبقى في يوم بيعه، ويظهر استرجاعه في المرتجعات يوم الاسترجاع.",
          "What the products you sold were worth before discounts: each product's price × its quantity, without delivery fees. An order you added yourself with only a total (no products) counts with its total. Orders cancelled before they became a sale, and test orders, aren't in it. An order refunded or cancelled after it was sold stays on its sale day, and its refund shows under Refunds on the refund day.",
        ),
        formula: [t("إجمالي المبيعات", "Gross sales"), "=", t("سعر المنتج", "Product price"), "×", t("الكمية", "Quantity")],
      },
      net: {
        title: t("صافي المبيعات", "Net sales"),
        desc: t(
          "قيمة المنتجات المباعة بعد الخصومات، دون رسوم التوصيل. يُحسب طلب المتجر النقدي حين يُسلَّم، وطلب البطاقة أو كليك حين تؤكد استلام دفعته (سُلِّم أم لا)، والطلب الذي أضفته بنفسك بعد مرحلة «جديد». لا تُحسب الطلبات التجريبية. والطلب المسترجع يبقى في يوم بيعه، ويُطرح استرجاعه في يوم الاسترجاع.",
          "What the products you sold came to after discounts, without delivery fees. A cash store order counts once it's delivered, a card or CliQ order once you mark its payment received (delivered or not), and an order you added yourself once it's past “New”. Test orders aren't counted. A refunded order stays on its sale day, and its refund comes off on the refund day.",
        ),
        formula: [t("صافي المبيعات", "Net sales"), "=", t("إجمالي المبيعات", "Gross sales"), "−", t("الخصومات", "Discounts")],
      },
      costs: {
        title: t("إجمالي التكاليف (طلبات معروفة التكلفة)", "Total costs (orders with every cost known)"),
        desc: t(
          "تكاليف الطلبات التي تُعرف تكلفة كل منتجاتها، وهي التي يُحسب منها الربح: تكلفة المنتجات المباعة (بعد طرح البضاعة المرتجعة)، وعمولة بسطة، والتوصيل المجاني الذي تحمّلته، وضريبة المبيعات المستحقة إن كان لمتجرك رقم ضريبي. عمولة الطلبات غير معروفة التكلفة وضريبتها وتوصيلها المجاني لا تدخل هنا (تظهر في سطورها، التي تشمل كل الطلبات). كل منها في يومه، فلا تتغير أرقام فترة انتهت. رسوم التوصيل التي دفعها العملاء ليست تكلفة: تمرّ إلى شركة التوصيل.",
          "The costs of the orders whose every product has a known cost, the ones the profit is worked out from: the cost of the products sold (less the goods that came back), Bastah's commission, the free delivery you paid for, and the sales tax due when your store has a tax number. The commission, tax and free delivery of orders with an unknown cost aren't in it (they show in their own lines, which cover every order). Each on its own day, so a period that ended never changes. Delivery fees customers paid aren't a cost: they pass on to the courier.",
        ),
        /* of the orders whose every cost is known only: the Commission, Free delivery and Sales tax lines cover every order */
        formula: [t("إجمالي التكاليف", "Total costs"), "=", t("تكلفة المنتجات", "Cost of goods"), "+", t("عمولتها", "Their Bastah commission"), "+", t("توصيلها المجاني", "Their free delivery"), "+", t("ضريبتها المستحقة", "Their sales tax due"), t("(للطلبات معروفة التكلفة فقط)", "(orders with every cost known only)")],
      },
      profit: {
        title: t("صافي الربح", "Net profit"),
        desc: t(
          "ما يبقى لك من الطلبات التي تُعرف تكلفة كل منتجاتها: صافي المبيعات بعد المرتجعات، ناقص مبيعات الطلبات غير معروفة التكلفة (تظهر وحدها في «مبيعات بتكلفة غير معروفة»، كي لا تظهر ربحًا كاملًا)، ناقص إجمالي التكاليف. الطلب المسترجع يُطرح ربحه في يوم استرجاعه، وتعود عمولته وضريبته وبضاعته في اليوم نفسه. رسوم التوصيل التي دفعها العملاء لا تدخل في الربح، وضريبة المبيعات ليست مالك.",
          "What you keep from the orders whose every product has a known cost: net sales after refunds, less the sales of orders with an unknown cost (shown apart under “Sales with unknown cost”, so they never show as 100% profit), less total costs. A refunded order's profit is taken off on the day of the refund, with its commission, tax and goods coming back that day. Delivery fees customers paid aren't in the profit, and sales tax isn't your money.",
        ),
        formula: [t("صافي الربح", "Net profit"), "=", t("صافي المبيعات بعد المرتجعات", "Net sales after refunds"), "−", t("مبيعات بتكلفة غير معروفة", "Sales with unknown cost"), "−", t("إجمالي التكاليف", "Total costs")],
      },
      /* the net sales after refunds of the orders with a cost not known (sectionNumbers.ts profitIn `unknown`) */
      unknownLine: {
        title: t("مبيعات بتكلفة غير معروفة (خارج الربح)", "Sales with unknown cost (left out of profit)"),
        desc: t(
          "صافي مبيعات الطلبات التي فيها منتج لم تُحفظ له تكلفة يوم بيعه (أو طلب أضفته بإجمالي فقط)، بعد طرح مرتجعاتها في يوم الاسترجاع. لا تدخل في الربح ولا في إجمالي التكاليف، فصافي المبيعات بعد المرتجعات ناقص هذا السطر ناقص إجمالي التكاليف يساوي الربح تمامًا.",
          "The net sales of the orders with a product whose cost wasn't saved the day it sold (or an order you added with only a total), less their refunds on the refund day. They're in neither the profit nor the total costs, so net sales after refunds less this line less total costs equals the profit exactly.",
        ),
        formula: [t("صافي الربح", "Net profit"), "=", t("صافي المبيعات بعد المرتجعات", "Net sales after refunds"), "−", t("مبيعات بتكلفة غير معروفة", "Sales with unknown cost"), "−", t("إجمالي التكاليف", "Total costs")],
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
        desc: t(
          "ما خصمته أكواد الخصم والعروض التلقائية من المنتجات في الطلبات المباعة. التوصيل المجاني ليس خصمًا هنا: يظهر في «توصيل مجاني تحمّلته».",
          "What discount codes and automatic offers took off the products of your sold orders. A free delivery isn't a discount here: it shows under “Free delivery you paid for”.",
        ),
      },
      cogs: {
        title: t("تكلفة المنتجات المباعة (طلبات معروفة التكلفة)", "Cost of goods sold (orders with every cost known)"),
        desc: t(
          "ما كلّفتك المنتجات التي بعتها في الطلبات التي تُعرف تكلفة كل منتجاتها، من سعر التكلفة المحفوظ مع كل منتج في الطلب يوم بيعه، فلا يغيّره تعديل سعر التكلفة لاحقًا، ناقص تكلفة البضاعة التي عادت إليك بالمرتجعات في يوم الاسترجاع. الطلب الذي فيه منتج لم تُحفظ له تكلفة لا يدخل فيه.",
          "What the products you sold cost you, on the orders whose every product has a known cost, from the cost saved with each product on the order the day it sold, so a later change of the cost price never changes it, less the cost of the goods that came back with refunds, on the day of the refund. An order with a product whose cost wasn't saved isn't in it.",
        ),
        formula: [t("تكلفة المنتجات", "Cost of goods"), "=", t("التكلفة يوم البيع", "Cost on the day sold"), "×", t("الكمية المباعة", "Quantity sold"), "−", t("تكلفة البضاعة المرتجعة", "Cost of goods returned")],
      },
      delivery: {
        title: t("رسوم التوصيل", "Delivery fees"),
        desc: t(
          "ما دفعه العملاء للتوصيل في الطلبات المباعة (التوصيل المجاني = 0). تمرّ إلى شركة التوصيل، فلا تُحسب تكلفة ولا ربحًا.",
          "What customers paid for delivery on your sold orders (a free delivery is 0). It passes on to the courier, so it's neither a cost nor profit.",
        ),
      },
      charged: {
        title: t("إجمالي ما دفعه العملاء", "Total charged to customers"),
        desc: t(
          "ما طُلب من العملاء في الطلبات المباعة: صافي المبيعات مع رسوم التوصيل. الطلب الذي أضفته بنفسك يُحسب بعد مرحلة «جديد» حتى قبل وصول المال.",
          "What your customers were charged on sold orders: net sales plus delivery fees. An order you added yourself counts once it's past “New”, even before the money arrives.",
        ),
        formula: [t("إجمالي ما دفعه العملاء", "Total charged to customers"), "=", t("صافي المبيعات", "Net sales"), "+", t("رسوم التوصيل", "Delivery fees")],
      },
      freeDelivery: {
        title: t("توصيل مجاني تحمّلته (كل الطلبات)", "Free delivery you paid for (all orders)"),
        desc: t(
          "رسوم التوصيل التي أعفى منها خصم توصيل مجاني في الطلبات المباعة، في يوم البيع. تدفعها أنت لشركة التوصيل، فهي تكلفة عليك حتى لو استُرجع الطلب بعد خروجه. والطلب المبيع الذي أُلغي قبل أن يخرج للتوصيل تُعاد تكلفته في يوم الإلغاء. دقيقة مع شحن بسطة، وتقديرية مع مندوبك الخاص. يشمل كل الطلبات، ومنها غير معروفة التكلفة.",
          "The delivery fees a free delivery discount waived on your sold orders, on the day of the sale. You still pay the courier for them, so they're your cost, even if the order is refunded after it went out. A sold order cancelled before it went out gives it back on the day it was cancelled. Exact with Bastah Ship, an estimate with your own courier. Covers every order, those with an unknown cost too.",
        ),
      },
      commission: {
        title: t("عمولة بسطة (كل الطلبات)", "Bastah commission (all orders)"),
        desc: t(
          "نسبة بسطة من طلبات متجرك الإلكتروني التي سُلِّمت، على المنتجات بعد الخصم ودون رسوم التوصيل. الطلبات التي تضيفها بنفسك أو من معاينة متجرك بلا عمولة. تُحسب العمولة في يوم بدئها (التسليم والدفع)، والطلب الذي يُسترجع أو يُلغى أو يعود عن «تم التوصيل» بعدها تُعاد عمولته في يوم ذلك، فلا تتغير أرقام فترة انتهت. يشمل كل الطلبات، ومنها غير معروفة التكلفة. إن اختلف رقم المحفظة لهذه الأيام ظهر تحت هذا السطر.",
          "Bastah's share of your delivered online-store orders, on the products after discounts and without the delivery fee. Orders you add yourself or from your store preview have none. It counts on the day it began (delivered and paid); an order refunded, cancelled or moved back after that gives its commission back on that day, so a period that ended never changes. Covers every order, those with an unknown cost too. When your Wallet's figure for these days differs, it shows under this line.",
        ),
        formula: [t("عمولة بسطة", "Bastah commission"), "=", t("أساس العمولة", "Commission base"), "×", t("نسبة العمولة", "Commission rate")],
      },
      commissionBase: {
        title: t("أساس العمولة", "Commission base"),
        desc: t(
          "صافي مبيعات طلبات متجرك الإلكتروني المُسلَّمة التي تُحسب عليها العمولة: المنتجات بعد الخصم ودون رسوم التوصيل. لا يساوي صافي المبيعات بالضرورة: الطلبات التي تضيفها بنفسك بلا عمولة، وقد يُعفى طلب أو تُصحَّح عمولته بعد اعتراضك.",
          "The net sales of your delivered online-store orders that owe commission: products after discounts, without delivery fees. It isn't always your net sales: orders you add yourself owe none, and Bastah's answer to an objection can waive or correct an order's commission.",
        ),
      },
      /* under the commission line: the rate it was worked out at (each order keeps the rate it was placed at: one rate
         when every order of the period had it, none delivered yet: the store's rate now), or that the orders had
         different rates; and when Bastah's answer to an objection set some of it */
      rateNote: (rate: string) => t(`بنسبة ${rate}% من كل طلب مُسلَّم`, `${rate}% of each delivered order`),
      rateMixed: t("بنسبة كل طلب يوم طلبه", "At each order's rate from the day it was placed"),
      /* the Wallet's commission for the same days (it counts an order on the day it was delivered), when it differs */
      walletNote: (amount: string) => t(`في المحفظة لهذه الأيام: ${amount} (تُحسب يوم التسليم)`, `In your Wallet for these days: ${amount} (counted on the day delivered)`),
      rateAnswered: t("مع ردّ بسطة على اعتراضك", "With Bastah's answer to your objection"),
      /* Bastah's answers given in these days to objections (waived or corrected commission), on the day of the answer,
         whichever day the order was delivered: already inside the commission line (below 0: taken off) */
      rateAdjusted: (amount: string) => t(`يشمل ردود بسطة على اعتراضاتك في هذه الأيام: ${amount}`, `Includes Bastah's answers to your objections in these days: ${amount}`),
      /* no cost saved on anything sold: the profit is not known, and this says how to get it (the cost is saved with
         each order line when it sells, so it shows on orders placed after a cost price is added) */
      addCosts: t("أضف سعر التكلفة لمنتجاتك لترى الربح في الطلبات القادمة.", "Add cost prices to your products to see profit on your next orders."),
      /* net sales with no known cost: in net sales, not in the profit, so the cards add up */
      costless: (amount: string) => t(`لا يدخل في الربح: ${amount} من مبيعات بتكلفة غير معروفة (بعد المرتجعات)`, `Not in the profit: ${amount} of sales with unknown cost (after refunds)`),
      unknownCost: (n: number) =>
        t(`${n === 1 ? "قطعة مباعة واحدة" : `${n} من القطع المباعة`} تكلفتها غير معروفة، فلم تُحسب`, `${n === 1 ? "1 sold item has" : `${n} sold items have`} no known cost, so ${n === 1 ? "it isn't" : "they aren't"} counted`),
      /* orders he added himself with only a total (no products): counted as gross sales with no discount or delivery */
      totalOnly: (n: number) =>
        t(`${n === 1 ? "طلب يدوي واحد" : `${n} من الطلبات اليدوية`} بلا منتجات، حُسب بإجماليه`, `${n === 1 ? "1 order you added" : `${n} orders you added`} with only a total, counted by ${n === 1 ? "its" : "their"} total`),
      /* refunds on their own day (a sale stays a sale on the day it became one), and net sales after them */
      refunds: {
        title: t("المرتجعات", "Refunds"),
        desc: t(
          "صافي مبيعات الطلبات التي استرجعتها في الفترة، أو ألغيتها أو أعدتها عن البيع بعد أن صارت مبيعة، في يوم ذلك أيًّا كان يوم بيعها. يبقى البيع في يوم بيعه، فلا تتغير أرقام فترة انتهت. والاسترجاع الذي تتراجع عنه يُعاد في يوم التراجع.",
          "The net sales of the orders you refunded in the period, or cancelled or moved back after they were sold, on the day that happened, whatever day they were sold on. A sale stays on the day it was sold, so a period that ended never changes. A refund you undo is put back on the day you undo it.",
        ),
      },
      afterRefunds: {
        title: t("صافي المبيعات بعد المرتجعات", "Net sales after refunds"),
        desc: t("صافي مبيعات الفترة بعد طرح المرتجعات التي تمّت فيها.", "The period's net sales less the refunds made in it."),
        formula: [t("صافي المبيعات بعد المرتجعات", "Net sales after refunds"), "=", t("صافي المبيعات", "Net sales"), "−", t("المرتجعات", "Refunds")],
      },
      /* free delivery with his own courier: what Bastah knows of his fee, not what he paid */
      estimated: t("تقديري لمندوبك الخاص", "Estimated for your own courier"),
      /* the costs and the profit carry that estimate too */
      withEstimate: t("فيه توصيل مجاني تقديري لمندوبك الخاص", "Includes an estimated free delivery for your own courier"),
      /* the sales tax due: a store with a tax number (prices include the tax; it is not his money) */
      vat: {
        title: t("ضريبة المبيعات المستحقة (كل الطلبات)", "Sales tax due (all orders)"),
        desc: t(
          "ضريبة المبيعات التي في أسعار ما بعته (الأسعار شاملة للضريبة)، بنسبة كل منتج المحفوظة يوم بيعه، ناقص الضريبة التي أعدتها مع المرتجعات في يوم الاسترجاع. ليست مالك: تُطرح من الربح. تظهر لمتجر له رقم ضريبي، وتشمل كل الطلبات، ومنها غير معروفة التكلفة. رسوم التوصيل بلا ضريبة.",
          "The sales tax inside the prices of what you sold (prices include the tax), at each product's rate saved the day it sold, less the tax you gave back with refunds on the day of the refund. It isn't your money: it is taken off the profit. Shown for a store with a tax number, and covers every order, those with an unknown cost too. Delivery fees have no tax.",
        ),
        formula: [t("ضريبة المبيعات المستحقة", "Sales tax due"), "=", t("الضريبة في المبيعات", "Tax inside sales"), "−", t("ضريبة المرتجعات", "Tax on refunds")],
      },

      sales: {
        title: t("صافي المبيعات", "Net sales"),
        desc: t(
          "قيمة المنتجات المباعة بعد الخصومات ودون رسوم التوصيل، يومًا بيوم خلال الفترة (بتوقيت الأردن).",
          "What the products you sold came to after discounts, without delivery fees, day by day across the period (Jordan time).",
        ),
        formula: [t("صافي المبيعات", "Net sales"), "=", t("إجمالي المبيعات", "Gross sales"), "−", t("الخصومات", "Discounts")],
      },
      orders: {
        title: t("عدد الطلبات", "Number of orders"),
        desc: t(
          "كل الطلبات التي وصلت في الفترة أيًّا كانت حالتها، يومًا بيوم. الطلبات التجريبية بالبطاقة أو كليك (لم يُخصم فيها شيء) لا تُحسب.",
          "Every order placed in the period, whatever its status, day by day. Card or CliQ test orders (nothing was charged) aren't counted.",
        ),
      },
      average: {
        title: t("متوسط الطلب", "Average sold order"),
        desc: t(
          "صافي مبيعات الطلب المباع الواحد في المتوسط (المنتجات بعد الخصومات، دون رسوم التوصيل).",
          "The net sales of one sold order on average (products after discounts, without delivery fees).",
        ),
        formula: [t("متوسط الطلب", "Average sold order"), "=", t("صافي المبيعات", "Net sales"), "÷", t("الطلبات المباعة", "Sold orders")],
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
          "من أين جاء صافي مبيعاتك: متجرك الإلكتروني، أو الطلبات التي أضفتها بنفسك حسب مصدرها (واتساب، إنستغرام…).",
          "Where your net sales came from: your online store, or the orders you added yourself by where they came from (WhatsApp, Instagram…).",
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
          "أكواد الخصم والعروض التلقائية التي استُخدمت في الطلبات المباعة، وصافي مبيعات تلك الطلبات.",
          "The discount codes and automatic offers used on your sold orders, and those orders' net sales.",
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
          "كم طلبًا مبيعًا للعميل الواحد في المتوسط خلال الفترة. لا تُحسب الطلبات بلا هاتف أو بريد. لا تُحسب الطلبات التي أُلغيت قبل أن تصير مبيعة ولا الطلبات التجريبية؛ والطلب الذي استرجعته أو ألغيته بعد بيعه يبقى في يوم بيعه، ويظهر استرجاعه في المرتجعات يوم الاسترجاع.",
          "How many sold orders one customer had on average in the period. Orders with no phone or email aren't counted. An order cancelled before it became a sale, and test orders, aren't counted; an order refunded or cancelled after it was sold stays on its sale day, and its refund shows under Refunds on the refund day.",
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
      /* the saved report's line in «إدارة التقارير» */
      columnsLine: (n: number, all: number) => (ar ? `الأعمدة: ${n} من ${all}` : `Columns: ${n} of ${all}`),
      /* the column picker (owner, 20 Dec 2026: IDEA 2 «مجموعات جاهزة وأقسام» of Downloads/Dukkan-QA/column-picker-ideas.html,
         components/reportPicker.ts); the sections' names and each column's «؟» are in reportColumnsContent.ts */
      picker: {
        /* the heading over the sections */
        title: t("أعمدة الملف", "File columns"),
        /* under a section's name */
        inGroup: (n: number, all: number) => (ar ? `${n} من ${all} في الملف` : `${n} of ${all} in the file`),
        /* a section's own switch */
        groupAll: (name: string) => (ar ? `كل أعمدة ${name}` : `All columns in ${name}`),
        /* the bar at the bottom: the count big, then these words */
        inFile: (n: number) => (ar ? (n === 1 ? "عمود في الملف" : n === 2 ? "عمودان في الملف" : n % 100 >= 3 && n % 100 <= 10 ? "أعمدة في الملف" : "عمودًا في الملف") : n === 1 ? "column in the file" : "columns in the file"),
        /* the file's rows (a day file: its days, or its months in a long period; others: one per what it lists) */
        rows: (section: number, n: number, monthly: boolean): string => {
          const per = [
            t("صف لكل يوم", "one per day"),
            t("صف لكل يوم", "one per day"),
            t("صف لكل عميل", "one row per customer"),
            t("صف لكل يوم", "one per day"),
            t("صف لكل سلة", "one row per cart"),
            t("صف لكل طريقة دفع", "one row per way to pay"),
            t("صف لكل منتج", "one row per product"),
            t("صف لكل طلب", "one row per order"),
            t("صف لكل طلب موصَّل", "one row per delivered order"),
          ][section] ?? "";
          if (section !== 0 && section !== 1 && section !== 3) return per;
          const each = monthly ? t("صف لكل شهر", "one per month") : per;
          const count = ar ? arCount(n, { one: "صف واحد", two: "صفان", few: "صفوف", many: "صفًا" }) : `${n} ${n === 1 ? "row" : "rows"}`;
          return ar ? `${count}، ${each}` : `${count}, ${each}`;
        },
        needOne: t("الملف يحتاج عمودًا واحدًا على الأقل", "The file needs at least one column"),
      },
      edit: t("تعديل", "Edit"),
      editTitle: t("تعديل التقرير", "Edit report"),
      saveEdit: t("حفظ التعديل", "Save changes"),
      updated: t("تم تعديل التقرير", "Report updated"),
      /* the periods by the number a saved report keeps (reportFiles.ts): 2 this month, then the ones with a month, quarter
         or year to pick (3–5), the only ones offered (OFFERED_RANGES); 0, 1 and 6 are no longer offered (a report saved
         with one reads as this month) and keep their names only so the numbers stay in place */
      ranges: [t("آخر 7 أيام", "Last 7 days"), t("آخر 30 يومًا", "Last 30 days"), t("هذا الشهر", "This month"), t("أي شهر", "Any month"), t("أي ربع سنة", "Any quarter"), t("أي سنة", "Any year"), t("فترة مخصصة", "Custom range")],
      pickMonth: t("الشهر", "Month"),
      pickQuarter: t("ربع السنة", "Quarter"),
      pickYear: t("السنة", "Year"),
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
        /* when he saved the report, and when this file was made from it (Jordan time) */
        saved: t("حُفظ التقرير", "Report saved"),
        made: t("أُنشئ الملف", "File made"),
        fallbackName: t("تقرير", "Report"),
        brand: t("بسطة", "Bastah"),
        day: t("اليوم", "Day"),
        /* the sales split (storeNumbers.ts salesFigures), as the page names it */
        totalSales: t("إجمالي المبيعات", "Gross sales"),
        discounts: t("الخصومات", "Discounts"),
        netSales: t("صافي المبيعات", "Net sales"),
        delivery: t("رسوم التوصيل", "Delivery fees"),
        charged: t("إجمالي ما دفعه العملاء", "Total charged to customers"),
        orders: t("الطلبات", "Orders"),
        cancelled: t("ملغاة", "Cancelled"),
        average: t("متوسط الطلب", "Average sold order"),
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
        cartsFixedOnly: t("السلات المتروكة متاحة لآخر 7 أيام أو آخر 30 يومًا أو هذا الشهر فقط", "Abandoned carts are kept for the last 7 days, the last 30 days or this month only"),
      },
    },
  };
}

const AR = words(true);
const EN = words(false);
export type ReportsWords = typeof AR;
export const reportsCopy: Record<"ar" | "en", ReportsWords> = { ar: AR, en: EN };
