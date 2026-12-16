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
    /* the owner's decision (decisions-later.md, Reports 12): the old side menu's sections become one button, not open yet */
    sections: t("أقسام التقارير", "Report sections"),
    soon: t("قريبًا", "Coming soon"),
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
      formatHints: [t("يُفتح في Excel وGoogle Sheets", "Opens in Excel and Google Sheets"), t("للطباعة والمشاركة", "To print and share")],
      types: [t("المبيعات", "Sales"), t("الطلبات", "Orders"), t("العملاء", "Customers"), t("الزوار", "Visitors"), t("السلات المتروكة", "Abandoned carts"), t("المدفوعات", "Payments"), t("المخزون", "Inventory")],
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
