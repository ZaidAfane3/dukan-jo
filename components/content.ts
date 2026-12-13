import { STORE_PREFIX } from "./siteAddress";
/* Page content in both languages. The landing page's own words (hero, industries, features, testimonials, footer...)
   live in components/siteContent.ts; what is here is the rest of the site. */

export type Lang = "en" | "ar";

/**
 * Locale for every date and time on the site. Always the Gregorian calendar
 * (never Hijri) with Latin digits. "ar-EG" gives the month names يناير ... ديسمبر
 * (أكتوبر, نوفمبر), not the Levantine ones such as تشرين الأول.
 */
export const dateLocale = (lang: Lang) => (lang === "ar" ? "ar-EG-u-ca-gregory-nu-latn" : "en-GB-u-ca-gregory");

/** The brand is "Dukkan" in English and "دكان" in Arabic. */
export const brandName = (lang: Lang) => (lang === "ar" ? "دكان" : "Dukkan");

/** One card on a report page. The kind decides how it is drawn. */
export type ReportWidget = {
  id: string;
  kind: "stat" | "rate" | "list" | "breakdown" | "ratelist";
  unit?: "count" | "money" | "decimal";
  title: string;
  desc: string;
  formula?: string[];
  items?: string[];
  tone?: "primary" | "good" | "bad";
  badge?: boolean;
  /** For "rate" cards: the range sample data should fall in (percent). */
  rateRange?: [number, number];
};

export type Content = {
  dashboard: {
    revenueLabel: string;
    revenue: string;
    storeLabel: string;
    orders: { name: string; total: string; status: string }[];
    products: { name: string; price: string }[];
  };
  signup: {
    tabs: { login: string; create: string };
    fullName: string;
    fullNamePh: string;
    email: string;
    emailPh: string;
    phone: string;
    phonePh: string;
    password: string;
    passwordPh: string;
    passwordHint: string;
    errName: string;
    errEmail: string;
    errPassword: string;
    showPassword: string;
    hidePassword: string;
    register: string;
    loginBtn: string;
    loginId: string;
    loginIdPh: string;
    forgot: string;
    or: string;
    guest: string;
    errTaken: string;
    errPhoneTaken: string;
    errServer: string;
    /* the server answered but has a problem of its own (its data key, say): not the visitor's connection */
    errServerDown: string;
    errWrongPassword: string;
    errTooMany: string;
    errSignupMany: string;
    /* the dark panel beside the form on wide screens (components/signup/SignupPanel.tsx): three short pages that take
       turns. Each heading is written in two parts, the second shown in the accent style. */
    side: {
      race: {
        kicker: string;
        heading: [string, string];
        title: string;
        step: string;
        start: string;
        /* one per onboarding step, in the same order: the titles are onboarding.tasks' own (SignupPanel.tsx reads them),
           so the card always shows the steps the merchant really gets after signing up */
        steps: { text: string; time: string }[];
        done: { title: string; text: string };
        caption: string;
      };
      pay: {
        kicker: string;
        heading: [string, string];
        today: string;
        currency: string;
        newOrder: string;
        orders: { n: string; amount: number; method: string; icon: "cliq" | "applepay" | "visa" | "cash" }[];
        caption: string;
      };
      ship: {
        kicker: string;
        heading: [string, string];
        eta: string;
        delivered: string;
        courier: string;
        order: string;
        steps: { label: string; time: string }[];
        caption: string;
      };
    };
  };
  onboarding: {
    nav: string[];
    summary: string;
    title: string;
    tasks: { title: string }[];
    /* a task row's check, said to screen readers and on hover */
    taskDone: string;
    taskNotDone: string;
    step: string;
    previewHint: string;
    defaultName: string;
    fromLogo: string;
    pickColor: string;
    hexLabel: string;
    hexHint: string;
    hexInvalid: string;
    nameLabel: string;
    nameHint: string;
    namePh: string;
    descLabel: string;
    descHint: string;
    descPh: string;
    optional: string;
    logoLabel: string;
    logoHint: string;
    logoUpload: string;
    logoRemove: string;
    colorLabel: string;
    colorHint: string;
    save: string;
    requiredNote: string;
    errName: string;
    product: {
      typeQuestion: string;
      dataTitle: string;
      imageAdd: string;
      imageBrowse: string;
      errImage: string;
      imageHint: string;
      imageTooBig: string;
      imageRemove: string;
      nameLabel: string;
      namePh: string;
      priceLabel: string;
      pricePh: string;
      currency: string;
      shippingLabel: string;
      needsShipping: string;
      noShipping: string;
      weightLabel: string;
      weightPh: string;
      kg: string;
      quantityLabel: string;
      quantityPh: string;
      errQuantity: string;
      unlimited: string;
      limited: string;
      previewEmpty: string;
      previewMobile: string;
      previewDesktop: string;
      productDefault: string;
      addToCart: string;
      buyNow: string;
      add: string;
      errName: string;
      errPrice: string;
      errWeight: string;
    };
    shipping: {
      label: string;
      hint: string;
      whoLabel: string;
      kinds: string[];
      nameLabels: string[];
      namePhs: string[];
      phoneLabel: string;
      phoneHint: string;
      phoneInvalid: string;
      proofLabel: string;
      proofHint: string;
      /* what counts as proof, said by example next to the field: the papers Dukkan's team approve in Diwan (Documents) */
      proofExample: string;
      /* his own courier can't be saved without a proof sent (owner decision 2026-12-04), nor while one is still on its way */
      errProof: string;
      errProofWait: string;
      /* the setup's task list: step 5 was saved with his own courier and no proof (a store from before the proof was asked) */
      proofMissing: string;
      /* his own shipping waits for Dukkan's team to approve a proof (the Delivery page says the same) */
      deliveryWaits: string;
      proofAdd: string;
      proofLimit: string;
      proofTooBig: string;
      proofType: string;
      proofMax: string;
      localNote: string;
      serverNote: string;
      proofSending: string;
      proofFailed: string;
      proofFull: string;
      /* a 429 from the documents route: too many files sent in a short time */
      proofSlow: string;
      /* a 503 "storage-full": Dukkan has no room for new files for now */
      proofBusy: string;
      proofWaiting: string;
      proofApproved: string;
      proofApprovedOther: string;
      proofRejected: string;
      remove: string;
      previewHint: string;
      previewName: string;
      proofAttached: string;
      noProof: string;
      modeTitle: string;
      pickupLabel: string;
      pickupHint: string;
      modes: { title: string; desc: string }[];
      seenName: string;
      /* Dukkan Ship's price, its line under the price, pickup cities and points are platform settings (Diwan, dukkan_ship):
         components/platformPublic.ts shipWords gives them in the page's language */
      perOrder: string;
      cityLabel: string;
      cityPh: string;
      /* every governorate a city may have been saved as before */
      allCities: string[];
      addressLabel: string;
      addressPh: string;
      previewSeen: string;
      errCity: string;
      /* the saved pickup city is no longer one Dukkan Ship serves (Diwan took it off the list): {city} is its name */
      cityGone: string;
      errName: string;
      errAddress: string;
    };
    service: { label: string; hint: string; phoneLabel: string; phonePh: string; invalid: string; previewHint: string; contact: string; useSame: string; registered: string; otherLabel: string; oneNeeded: string; waLabel: string; waHint: string; waOther: string; waEmpty: string; waInvalid: string; callLabel: string; callHint: string; callSame: string; callOther: string; callEmpty: string };
    link: {
      label: string;
      hint: string;
      prefix: string;
      ph: string;
      examples: string;
      invalid: string;
      errEmpty: string;
      previewHint: string;
      suggest: string;
      fallback: string;
    };
  };
  reports: {
    menu: string[];
    createReport: string;
    sidebarTitle: string;
    sections: string[];
    manage: string;
    ranges: string[];
    cards: string[];
    recommended: string;
    refresh: string;
    updated: string;
    summary: string;
    rows: string[];
    sampleToggle: string;
    sampleNote: string;
    soon: string;
    currency: string;
    abandoned: { cards: string[]; rows: string[]; empty: string };
    noData: string;
    widgets: Record<"orders" | "customers" | "visits" | "payments" | "inventory", ReportWidget[]>;
    help: Record<"totalSales" | "netSales" | "netProfit" | "totalCosts" | "discounts" | "cogs" | "shipping" | "taxes" | "fees" | "abandoned" | "lostRevenue" | "recovery" | "topProducts", { title: string; desc: string; formula?: string[] }>;
  };
  home: {
    pageTitle: string;
    summaryTab: string;
    welcome: string;
    welcomeNoName: string;
    welcomeSub: string;
    /** the setup card: its pill, its title ({name}: the store's name, drawn in the script font) and «{done}/{total}» */
    setupEyebrow: string;
    setupTitle: string;
    setupProgress: string;
    setupCta: string;
    summaryTitle: string;
    /** beside the summary's title */
    monthNote: string;
    daily: string;
    monthly: string;
    visits: string;
    netSales: string;
    orders: string;
    totalOrders: string;
    avgOrder: string;
    chartLabel: string;
    viewReports: string;
    /** a figure's change badge, read aloud: "Up 12%" / "Down 4%" */
    up: string;
    down: string;
    /** the refresh button's tooltip after a refresh: "Updated at 14:05" */
    updatedAt: string;
    goalTitle: string;
    goalHint: string;
    goalBtn: string;
    goalLabel: string;
    goalSave: string;
    goalChange: string;
    goalColor: string;
    goalColorHint: string;
    goalColorBad: string;
    lastHourTitle: string;
    empty: string;
    emptyVisits: string;
    latestTitle: string;
    allOrders: string;
    /** the latest orders' table: #, customer, payment, status, total */
    cols: [string, string, string, string, string];
    emptyOrders: string;
    /** the tour's sample orders (no store of his own to read): the mock-up's five */
    latestSample: { n: number; name: string; city: string; pay: "cliq" | "cash" | "card"; status: "pending" | "review" | "processing" | "shipping" | "delivered"; total: string }[];
    cartsTitle: string;
    /** the carts no order has ended yet, which he can still remind (Marketing and Reports count every abandoned cart) */
    cartsToday: string;
    cartsWaiting: string;
    cartsRemind: string;
  };
  marketing: {
    menu: string[];
    tabs: string[];
    title: string;
    sub: string;
    cards: string[];
    viewFull: string;
    search: string;
    status: string[];
    export: string;
    columns: string;
    cols: string[];
    created: string;
    ago: string;
    items: string;
    sent: string;
    notSent: string;
    remind: string;
    notice: string;
    empty: string;
    emptyHint: string;
    noMatch: string;
    names: string[];
  };
  coupons: {
    tabs: string[];
    newCoupon: string;
    types: { title: string; desc: string }[];
    title: string;
    search: string;
    export: string;
    statuses: string[];
    cols: string[];
    noEnd: string;
    startsNow: string;
    freeShipping: string;
    used: string;
    copy: string;
    copied: string;
    edit: string;
    del: string;
    confirmDel: string;
    empty: string;
    emptyHint: string;
    loadSample: string;
    noMatch: string;
    sampleNames: string[];
    form: {
      createTitle: string;
      editTitle: string;
      name: string;
      namePh: string;
      code: string;
      prefix: string;
      generate: string;
      kind: string;
      percent: string;
      fixed: string;
      value: string;
      min: string;
      minHint: string;
      start: string;
      end: string;
      limit: string;
      limitHint: string;
      validDays: string;
      nextNote: string;
      shipNote: string;
      save: string;
      cancel: string;
      saved: string;
      nameHint: string;
      description: string;
      descriptionPh: string;
      descriptionHint: string;
      errCode: string;
      errValue: string;
      errPercent: string;
      errDates: string;
      errDays: string;
      errDup: string;
      errPast: string;
      errOverMin: string;
      errMin: string;
      example: string;
    };
    turnOn: string;
    turnOff: string;
    expiredOff: string;
    /* under "Scheduled": the day it starts working at checkout ({date}) */
    startsOn: string;
    /* the undo note at the bottom (UndoToast.tsx); {name} is the coupon's name or code */
    undoAdded: string;
    undoEdited: string;
    undoDeleted: string;
    undoOn: string;
    undoOff: string;
  };
  sidebar: {
    collapse: string;
    expand: string;
    open: string;
    close: string;
    soon: string;
    main: string;
  };
  notifications: {
    title: string;
    markAll: string;
    tabs: string[];
    empty: string;
    viewAll: string;
    templates: Record<"taskDone" | "couponCreated" | "reminderSent" | "ticketCreated" | "orderCreated", string>;
    /* what Dukkan's side sends to the bell (server/notify.ts); {name} parts come from the notification, {note} and
       {reason} already start with `sep` when there is one */
    server: {
      ticketReplied: string; ticketSolved: string; ticketClosed: string;
      documentApproved: string; documentRejected: string; documentOther: string;
      shopSuspended: string; shopReactivated: string;
      paymentReceived: string; methods: { bank: string; cliq: string; cash: string; card: string };
      supportViewed: string;
      /* a customer placed an order on the public store; {how}: how it is paid (orderHow, after ", "), empty in older
         notices that don't say. Never "test order": a cash order is a real order the Orders page and the sales count
         (NOTIF-007); a card or CliQ one waits for the customer to pay the merchant */
      orderPlaced: string;
      orderHow: { cash: string; pickup: string; card: string; cliq: string };
      /* Dukkan Ship delivered one of his orders, or could not ({note}: why, with its separator) */
      shipDelivered: string;
      shipFailed: string;
      /* Dukkan Ship no longer picks up from his pickup city ({city}) */
      shipCityGone: string;
      /* Dukkan switched off the last way to pay his store had on */
      payOff: string;
      /* Dukkan's team turned his 2-step sign-in off */
      twoStepOff: string;
      /* an order took a product down to his low-stock number ({left} still there), or took its last piece */
      lowStock: string;
      outOfStock: string;
      campaignStopped: string;
      /* his store took {max} orders in an hour (server/storeBusy.ts), so new customers are asked to try again shortly */
      storeBusy: string;
      /* his Wallet's commission payment: confirmed ({amount}) or not ({reason}: why, with its separator) */
      commissionConfirmed: string;
      commissionRejected: string;
      /* he turned it off himself in Settings */
      twoStepOffSelf: string;
      statusWords: Record<string, string>;
      sep: string;
      announcement: string;
      dismiss: string;
    };
  };
  support: {
    title: string;
    /* the page header (mock-up mps.js:1424): the eyebrow's group name and the title, its last word the accent word */
    eyebrow: string;
    h1: [string, string];
    /* a date of today in the list and the conversation: «اليوم · 5:53 م» (owner, 10 Dec) */
    today: string;
    newTicket: string;
    cols: string[];
    categories: string[];
    statuses: string[];
    /* bug or idea: the badge on a ticket and the filter above the list */
    kinds: { bug: string; idea: string };
    filters: { all: string; bug: string; idea: string };
    filterLabel: string;
    noneOfKind: string;
    subject: string;
    subjectPh: string;
    category: string;
    message: string;
    messagePh: string;
    pictures: string;
    optional: string;
    picturesHint: string;
    addPicture: string;
    removePicture: string;
    picturesFull: string;
    /* pictures still being read when Send is pressed: it waits for them */
    picturesLoading: string;
    picturesCount: string;
    send: string;
    cancel: string;
    close: string;
    reopen: string;
    empty: string;
    emptyHint: string;
    note: string;
    errSubject: string;
    errMessage: string;
    /* signed in: tickets go to Dukkan and are answered in a conversation */
    server: {
      note: string;
      cols: string[];
      statuses: { open: string; reply: string; solved: string; closed: string };
      newReply: string;
      view: string;
      loading: string;
      loadFailed: string;
      sendFailed: string;
      saveFailed: string;
      tooMany: string;
      picturesBad: string;
      /* the account sent as many ticket pictures as it may in 30 days (server/tickets.ts pictureRoom) */
      picturesRoom: string;
      you: string;
      dukkan: string;
      where: string;
      replyLabel: string;
      replyPh: string;
      sendReply: string;
      sending: string;
      back: string;
      closedNote: string;
      enlarge: string;
      retry: string;
      notFound: string;
      system: { closedByYou: string; reopenedByYou: string; solved: string; closed: string };
    };
  };
  settings: {
    tab: string;
    group: string;
    entries: string[];
    back: string;
    save: string;
    saved: string;
    account: {
      title: string;
      name: string;
      phone: string;
      email: string;
      dob: string;
      gender: string;
      male: string;
      female: string;
      country: string;
      countries: string[];
      city: string;
      cityPh: string;
    };
    password: {
      title: string;
      current: string;
      next: string;
      confirm: string;
      ph: string;
      note: string;
    };
    errors: {
      name: string;
      email: string;
      dob: string;
      current: string;
      short: string;
      mismatch: string;
    };
  };
};

export const content: Record<Lang, Content> = {
  en: {
    dashboard: {
      revenueLabel: "Revenue this month",
      revenue: "JOD 48,339",
      storeLabel: "Your store",
      orders: [
        { name: "Layla A.", total: "JOD 128", status: "Paid" },
        { name: "Omar K.", total: "JOD 245", status: "Pending" },
        { name: "Noor S.", total: "JOD 96", status: "Shipped" },
      ],
      products: [
        { name: "Daily Backpack", price: "JOD 34" },
        { name: "Steel Bottle", price: "JOD 11" },
        { name: "Utility Jacket", price: "JOD 62" },
        { name: "Canvas Cap", price: "JOD 14" },
      ],
    },
    signup: {
      tabs: { login: "Log in", create: "Create account" },
      fullName: "Full name (store owner)",
      fullNamePh: "Your own name, not the store's",
      email: "Email",
      emailPh: "Enter your email address",
      phone: "Phone number",
      phonePh: "7X XXX XXXX",
      password: "Password",
      passwordPh: "Enter your password",
      passwordHint: "8 characters at least",
      errName: "Enter your full name.",
      errEmail: "Enter a valid email address, e.g. name@example.com",
      errPassword: "The password must be at least 8 characters.",
      showPassword: "Show password",
      hidePassword: "Hide password",
      register: "Register",
      loginBtn: "Log in",
      loginId: "Email / phone number",
      loginIdPh: "Enter your email or phone number",
      forgot: "Forgot your password?",
      or: "or",
      guest: "Continue without an account",
      errTaken: "This email is already in use.",
      errPhoneTaken: "This mobile number is already in use.",
      errServer: "We couldn't reach Dukkan right now. Check your connection and try again.",
      errServerDown: "Dukkan has a problem on its side right now. Your password was not checked. Please try again later.",
      errWrongPassword: "The email, number or password is not right. Try again.",
      errTooMany: "Too many wrong tries. Wait 15 minutes and try again.",
      errSignupMany: "Too many sign-up tries from this connection in the last hour. Wait an hour and try again.",
      side: {
        race: {
          kicker: "Getting started is the easy part",
          heading: ["We'll guide you from signup to your first ", "sale"],
          title: "Your launch path",
          step: "Step",
          start: "Start",
          steps: [
            { text: "Your store's name, logo and colours.", time: "2 min" },
            { text: "The number your customers can reach you on.", time: "1 min" },
            { text: "Pick the address your customers will visit.", time: "1 min" },
            { text: "A photo, a name and a price.", time: "3 min" },
            { text: "Dukkan Ship or your own courier.", time: "2 min" },
            { text: "Choose a theme and make it yours.", time: "3 min" },
          ],
          done: { title: "Your store is ready for its first order", text: "All six steps done. Now it's the customers' turn." },
          caption: "Set up in minutes, not days.",
        },
        pay: {
          kicker: "Payments",
          heading: ["Customers pay ", "their way"],
          today: "Sales today",
          currency: "JOD",
          newOrder: "New order",
          orders: [
            { n: "1027", amount: 23, method: "CliQ", icon: "cliq" },
            { n: "1026", amount: 61, method: "Apple Pay", icon: "applepay" },
            { n: "1025", amount: 37, method: "Card", icon: "visa" },
            { n: "1024", amount: 20, method: "On delivery", icon: "cash" },
          ],
          caption: "CliQ, cards, Apple Pay and cash on delivery.",
        },
        ship: {
          kicker: "Shipping",
          heading: ["Your orders arrive ", "safely"],
          eta: "Arrives in 25 min",
          delivered: "Delivered",
          courier: "Dukkan Ship",
          order: "Order #1042 · Amman",
          steps: [
            { label: "Confirmed", time: "10:24 AM" },
            { label: "Preparing", time: "10:41 AM" },
            { label: "Shipped", time: "11:02 AM" },
            { label: "Delivered", time: "11:40 AM" },
          ],
          caption: "Dukkan Ship or your own courier.",
        },
      },
    },
    onboarding: {
      nav: ["All", "Home", "Orders", "Products", "Marketing", "Sales channels", "Reports"],
      summary: "Store summary",
      title: "Continue your first steps to launch your store",
      tasks: [
        { title: "Store identity" },
        { title: "Customer service number" },
        { title: "Store link" },
        { title: "Add your first product" },
        { title: "Shipping method" },
        { title: "Store design" },
      ],
      taskDone: "Done",
      taskNotDone: "Not done yet",
      step: "Store identity",
      previewHint: "Your store identity appears in the header and footer of your store",
      defaultName: "Your store",
      fromLogo: "Picked from your logo",
      pickColor: "Open color picker",
      hexLabel: "Hex color code",
      hexHint: "Type any hex code, like #e67726 or 0af, or pick a color.",
      hexInvalid: "That isn't a valid hex code. Use 3 or 6 characters, like #e67726.",
      nameLabel: "Store name",
      nameHint: "Choose a distinctive name for your brand.",
      namePh: "For example: Olive & Co",
      descLabel: "Store description",
      descHint: "Add a short, attractive description for your visitors.",
      descPh: "Tell customers what you sell",
      optional: "Optional",
      logoLabel: "Store logo",
      logoHint: "Add a logo that clearly expresses your store identity. Best size: 512 × 512 px, square (PNG with a transparent background looks best).",
      logoUpload: "Upload your logo",
      logoRemove: "Remove",
      colorLabel: "Store color",
      colorHint: "Choose the main color for your storefront.",
      save: "Save",
      requiredNote: "Fields with * must be filled",
      errName: "Enter a store name, at least 2 letters.",
      product: {
        typeQuestion: "What type of product do you want to add?",
        dataTitle: "Add product details",
        imageAdd: "Add a new image",
        imageBrowse: "Choose from your device",
        errImage: "Add a photo of the product. Every product needs one.",
        imageHint: "PNG, JPG or WebP, up to 8 MB. The image should be at least 250 × 100 px.",
        imageTooBig: "This file is larger than 8 MB.",
        imageRemove: "Remove image",
        nameLabel: "Product name",
        namePh: "Enter the product name",
        priceLabel: "Price",
        pricePh: "Enter the product price",
        currency: "JOD",
        shippingLabel: "Shipping",
        needsShipping: "Requires shipping",
        noShipping: "No shipping needed",
        weightLabel: "Product weight",
        weightPh: "Enter the product weight",
        kg: "kg",
        quantityLabel: "Quantity",
        quantityPh: "Set the quantity available for sale",
        errQuantity: "Enter how many you have, or choose unlimited.",
        unlimited: "Unlimited quantity",
        limited: "Limited quantity",
        previewEmpty: "Enter product data to see it here",
        previewMobile: "Mobile",
        previewDesktop: "Desktop",
        productDefault: "Product name",
        addToCart: "Add to cart",
        buyNow: "Buy now",
        add: "Add product",
        errName: "Enter a product name, at least 2 letters.",
        errPrice: "Enter a price above 0.",
        errWeight: "Enter the product weight in kg.",
      },
      shipping: {
        label: "Shipping method",
        hint: "Tell us how your orders reach customers, and who you work with.",
        whoLabel: "Who delivers your orders?",
        kinds: ["Shipping company", "An individual"],
        nameLabels: ["Shipping company name", "Name of the person you work with"],
        namePhs: ["Enter the company name", "Enter the person's name"],
        phoneLabel: "Their phone number",
        phoneHint: "The number we can reach them on.",
        phoneInvalid: "Enter a valid mobile number, e.g. 0791234567",
        proofLabel: "Proof for this partner",
        proofHint: "Add any documents that show who they are, such as a commercial registration, ID, a contract or delivery receipts.",
        proofExample: "For example: a photo of your contract or an invoice from the shipping company, or the driver's ID and driving licence.",
        errProof: "Add at least one proof for this partner to finish this step.",
        errProofWait: "Wait until your files have finished uploading, then save.",
        proofMissing: "Send a proof for your delivery partner to finish this step.",
        deliveryWaits: "Customers can't choose delivery with your own shipping until the Dukkan team approves a proof for this partner. Until then your checkout offers pickup only, if you turn it on above.",
        proofAdd: "Upload your documents",
        proofLimit: "Up to 5 files, 5 MB each. PNG, JPG, WebP or PDF. Files that were not accepted don't count, so you can send new ones any time.",
        proofTooBig: "That file is larger than 5 MB.",
        proofType: "Only PNG, JPG, WebP or PDF files are allowed (not HEIC or GIF). Take a screenshot of it, or save it as JPG.",
        proofMax: "You can have up to 5 files waiting or approved. Remove one to add another (files that were not accepted don't count).",
        localNote: "In this prototype your files stay on your device and are not uploaded.",
        serverNote: "Your files are sent to the Dukkan team to check. Only the team can see them.",
        proofSending: "Uploading…",
        proofFailed: "That file could not be uploaded. Check your connection and try again.",
        proofFull: "Your account has no room for more files. Remove one first.",
        proofSlow: "Too many tries in a short time. Wait a few minutes, then add the file again.",
        proofBusy: "Dukkan can't take new files right now. Try again later.",
        proofWaiting: "Waiting for the Dukkan team's review",
        proofApproved: "Approved",
        proofApprovedOther: "Approved for another partner. Send a new proof for this one.",
        proofRejected: "Not accepted",
        remove: "Remove",
        previewHint: "This is how your shipping partner will look in your account",
        previewName: "Partner name",
        proofAttached: "Proof attached",
        noProof: "No proof yet",
        modeTitle: "How will your orders be delivered?",
        pickupLabel: "Let customers pick up their order from my store",
        pickupHint: "Customers who choose pickup pay no shipping fee. You can turn this off at any time.",
        modes: [
          { title: "I have my own shipping", desc: "A courier or shipping company I already work with." },
          { title: "Use Dukkan Ship", desc: "Our own delivery service. One flat price for every order." },
        ],
        seenName: "Dukkan Ship",
        /* Dukkan Ship's price, the line under it, its pickup cities and its points are platform settings Dukkan's staff
           change in Diwan (dukkan_ship): components/platformPublic.ts shipWords */
        perOrder: "per order",
        cityLabel: "Pickup city",
        cityPh: "Choose a city",
        allCities: ["Amman", "Irbid", "Zarqa", "Balqa", "Madaba", "Karak", "Tafilah", "Ma'an", "Aqaba", "Jerash", "Ajloun", "Mafraq", "Salt"],
        addressLabel: "Pickup address",
        addressPh: "Street, building number, landmark",
        previewSeen: "This is how Dukkan Ship will appear in your account",
        errCity: "Choose a pickup city.",
        cityGone: "Dukkan Ship no longer picks up from {city}. Choose another pickup city so your orders can be collected.",
        errName: "Enter their name, at least 2 letters.",
        errAddress: "Enter the pickup address: area, street and building.",
      },
      service: {
        label: "Customer service number",
        hint: "Add the number you want to receive your customers' inquiries on.",
        phoneLabel: "Phone number",
        phonePh: "7X XXX XXXX",
        invalid: "Enter a valid mobile number, e.g. 0791234567",
        previewHint: "Your number appears in your store footer",
        contact: "Contact us",
        useSame: "Use the same number registered in your account",
        registered: "Registered number",
        otherLabel: "Customer service phone number",
        oneNeeded: "Add at least one: a WhatsApp number, a phone number for calls, or both.",
        waLabel: "WhatsApp number",
        waEmpty: "Leave it empty if you don't use WhatsApp, and add a phone number for calls.",
        waHint: "Customers message you on it from the WhatsApp button in your store footer and on product pages.",
        waOther: "WhatsApp number",
        waInvalid: "Enter a valid mobile number for WhatsApp, e.g. 0791234567",
        callLabel: "Phone number for calls",
        callHint: "If you want customers to call you. It shows beside WhatsApp in your store footer.",
        callSame: "Same number as WhatsApp",
        callOther: "Phone number for calls",
        callEmpty: "Leave it empty if you don't take calls.",
      },
      link: {
        label: "Store link",
        hint: "This is the link your customers use to visit your store.",
        prefix: STORE_PREFIX,
        ph: "your-store",
        examples: `Examples: ${STORE_PREFIX}brandname or ${STORE_PREFIX}brand-name`,
        invalid: "Use 3 to 30 letters (a to z), numbers or hyphens. It can't start or end with a hyphen.",
        errEmpty: "Choose your store link.",
        previewHint: "Your store link appears in the browser tab and when your store is shared",
        suggest: "Use",
        fallback: "your-store",
      },
    },
    reports: {
      menu: ["Store performance", "Reports"],
      createReport: "Create report",
      sidebarTitle: "Performance summary",
      sections: ["Sales", "Orders", "Customers", "Visitors", "Abandoned carts", "Payments", "Inventory"],
      manage: "Manage reports",
      ranges: ["Last 7 days", "Last 30 days", "This month"],
      cards: ["Net sales", "Total sales", "Net profit", "Total costs"],
      recommended: "Recommended",
      refresh: "Refresh",
      updated: "Updated at",
      summary: "Summary",
      rows: ["Total sales", "Discounts", "Net sales", "Cost of goods sold", "Shipping costs", "Taxes", "Payment fees", "Total costs", "Net profit"],
      sampleToggle: "Preview with sample data",
      sampleNote: "Sample data, not real sales",
      soon: "This report is coming soon in this prototype.",
      currency: "JOD",
      abandoned: {
        cards: ["Abandoned carts", "Potential lost revenue", "Recovery rate", "Most products added to abandoned carts"],
        rows: ["Carts recovered", "Reminders sent"],
        empty: "No abandoned carts yet",
      },
      noData: "No data yet",
      widgets: {
        orders: [
          { id: "o-avg", kind: "stat", unit: "decimal", title: "Average orders per customer", desc: "The average number of orders each customer placed in the selected period.", formula: ["Average orders per customer", "=", "Total orders", "÷", "Number of customers"] },
          { id: "o-noship", kind: "stat", unit: "count", tone: "bad", badge: true, title: "Orders without a shipment number", desc: "Orders that were shipped but don't have a tracking number added yet." },
          { id: "o-cancel", kind: "rate", tone: "bad", title: "Cancellation rate", desc: "The share of orders that were cancelled out of all the orders placed in the period.", formula: ["Cancellation rate", "=", "Cancelled orders", "÷", "Total orders", "×", "100"], items: ["Cancelled orders", "Total orders"] },
          { id: "o-channel", kind: "breakdown", title: "Orders by sales channel", desc: "How your orders are split across the channels customers bought through.", items: ["Online store", "Mobile app", "Social media", "Marketplace"] },
          { id: "o-type", kind: "breakdown", title: "Orders by order type", desc: "How your orders are split by the way they are fulfilled.", items: ["Shipped to customer", "Store pickup", "Digital delivery"] },
          { id: "o-progress", kind: "breakdown", title: "Orders in progress", desc: "Orders that aren't finished yet, grouped by their current status.", items: ["Pending payment", "Being prepared", "Ready to ship", "Shipped"] },
        ],
        customers: [
          { id: "c-cart", kind: "stat", unit: "count", badge: true, title: "Customers who added products to cart", desc: "The number of customers who added products to their cart in the selected period." },
          { id: "c-new", kind: "stat", unit: "count", tone: "good", title: "New customers", desc: "Customers who placed their first order in the selected period." },
          { id: "c-return", kind: "rate", tone: "good", title: "Returning customer rate", desc: "The share of customers who ordered from you more than once.", formula: ["Returning rate", "=", "Returning customers", "÷", "All customers", "×", "100"], items: ["Returning customers", "All customers"] },
          { id: "c-top", kind: "list", title: "Customers with the most orders", desc: "Your most loyal customers in the selected period, ranked by number of orders.", items: ["Layla A.", "Omar K.", "Noor S.", "Hala M."] },
        ],
        visits: [
          { id: "v-total", kind: "stat", unit: "count", title: "Total visits", desc: "The number of times your store was visited in the selected period." },
          { id: "v-browser", kind: "breakdown", title: "Browsers", desc: "Which browsers your visitors used to open your store.", items: ["Chrome", "Safari", "Edge", "Samsung Internet", "Other"] },
          { id: "v-cities", kind: "list", title: "Most visits by city", desc: "The cities most of your visitors came from.", items: ["Amman", "Zarqa", "Irbid", "Aqaba"] },
          { id: "v-sources", kind: "breakdown", title: "Visit sources", desc: "Where your visitors came from before reaching your store.", items: ["Direct", "Search engines", "Social media", "Messaging apps", "Referral links", "Other"] },
          { id: "v-keywords", kind: "list", title: "Search words that bring the most visits", desc: "The words people searched for before finding your store.", items: ["backpack", "steel bottle", "jacket"] },
          { id: "v-pages", kind: "list", title: "Most visited pages", desc: "The pages in your store that visitors opened most often.", items: ["Home page", "All products", "Daily Backpack"] },
        ],
        payments: [
          { id: "p-methods", kind: "breakdown", title: "Payment methods used", desc: "Shows how your payments are split by payment method in the selected period.", items: ["Card", "CliQ", "Cash on delivery"] },
          { id: "p-online", kind: "rate", tone: "good", rateRange: [55, 92], title: "Share of electronic payments", desc: "The share of electronic payments out of all payment methods in the selected period.", items: ["Electronic payments", "All payments"] },
        ],
        inventory: [
          { id: "i-sold", kind: "stat", unit: "count", badge: true, title: "Quantity sold from inventory", desc: "The total number of units sold from your available stock during the selected period." },
          { id: "i-notify", kind: "stat", unit: "count", tone: "bad", title: "Products with “Notify me” requests", desc: "Products that ran out of stock and that customers asked to be told about when they are back." },
          { id: "i-wish", kind: "list", title: "Most added to wish lists", desc: "The products your customers added to their wish lists most often in the selected period.", items: ["Daily Backpack", "Steel Bottle", "Utility Jacket", "Canvas Cap"] },
          { id: "i-req", kind: "list", title: "Most requested through “Notify me”", desc: "Products customers asked to be notified about when they return to stock.", items: ["Daily Backpack", "Steel Bottle", "Utility Jacket", "Canvas Cap"] },
          { id: "i-stock", kind: "breakdown", title: "Stock availability by product", desc: "The state of your stock across all products, based on available quantities.", items: ["In stock", "Low stock", "Out of stock"] },
        ],
      },
      help: {
        totalSales: {
          title: "Total sales",
          desc: "The value of all orders before discounts are applied. It includes products, shipping and taxes, and does not include refunds.",
          formula: ["Total sales", "=", "(Product prices before discount", "×", "Quantity sold)", "+", "Shipping fees", "+", "Taxes", "−", "Refunds"],
        },
        netSales: { title: "Net sales", desc: "Total sales after subtracting discounts.", formula: ["Net sales", "=", "Total sales", "−", "Discounts"] },
        netProfit: { title: "Net profit", desc: "Your profit after deducting total costs from net sales.", formula: ["Net profit", "=", "Net sales", "−", "Total costs"] },
        totalCosts: { title: "Total costs", desc: "Everything it costs to make these sales: the cost of your products (as recorded in each product's details), shipping, taxes, payment fees, and any extra fees such as a cash-on-delivery charge." },
        discounts: { title: "Discounts", desc: "The value of coupons and offers applied to orders." },
        cogs: { title: "Cost of goods sold", desc: "What the products you sold cost you." },
        shipping: { title: "Shipping costs", desc: "What you paid carriers to deliver orders." },
        taxes: { title: "Taxes", desc: "Taxes collected or owed on these sales." },
        fees: { title: "Payment fees", desc: "Fees charged by payment providers on each order." },
        abandoned: { title: "Abandoned carts", desc: "Carts where a customer added products but left without completing the order, in the selected period." },
        lostRevenue: { title: "Potential lost revenue", desc: "The total value of the items left in abandoned carts. These are sales you can still win back." },
        recovery: {
          title: "Recovery rate",
          desc: "The share of abandoned carts that later turned into orders, whether a reminder was sent or not.",
          formula: ["Recovery rate", "=", "Recovered carts", "÷", "Abandoned carts", "×", "100"],
        },
        topProducts: { title: "Most added to abandoned carts", desc: "The products that most often sit in abandoned carts. Start with these when you send reminders or offers." },
      },
    },
    home: {
      pageTitle: "Home",
      summaryTab: "Store summary",
      welcome: "Welcome back, {name}",
      welcomeNoName: "Welcome back",
      welcomeSub: "Here is how your store is doing today.",
      setupEyebrow: "Store setup",
      setupTitle: "Launching {name}",
      setupProgress: "{done}/{total}",
      setupCta: "Start",
      summaryTitle: "{month} summary",
      monthNote: "This month",
      daily: "Daily",
      monthly: "Monthly",
      visits: "Visits",
      netSales: "Net sales",
      orders: "Orders",
      totalOrders: "Total orders",
      avgOrder: "Average order",
      chartLabel: "Sales chart",
      viewReports: "See all reports",
      up: "Up ",
      down: "Down ",
      updatedAt: "Updated at",
      goalTitle: "Add a goal that motivates you",
      goalHint: "Clear goals help you focus and follow your store's growth more easily.",
      goalBtn: "Add monthly goal",
      goalLabel: "Monthly sales goal",
      goalSave: "Save goal",
      goalChange: "Change goal",
      goalColor: "Bar colour",
      goalColorHint: "Type a hex colour code. Leave it empty for espresso brown.",
      goalColorBad: "Not a valid code: 3 or 6 characters, like E67726.",
      lastHourTitle: "Visitors in the last hour",
      empty: "No data yet",
      emptyVisits: "You'll see more data here as your store grows.",
      latestTitle: "Latest orders",
      allOrders: "All orders",
      cols: ["#", "Customer", "Payment", "Status", "Total"],
      emptyOrders: "Data will appear here once it's available.",
      latestSample: [
        { n: 1049, name: "Mariam Haddad", city: "Amman · Jubeiha", pay: "cliq", status: "pending", total: "64" },
        { n: 1048, name: "Ahmad Zoubi", city: "Irbid", pay: "cash", status: "pending", total: "23.5" },
        { n: 1047, name: "Heba Qasem", city: "Amman · Shmeisani", pay: "cliq", status: "processing", total: "41" },
        { n: 1046, name: "Lina Abdullah", city: "Amman · Abdoun", pay: "cliq", status: "pending", total: "50" },
        { n: 1045, name: "Hamza Khalil", city: "Irbid", pay: "cash", status: "pending", total: "30.5" },
      ],
      cartsTitle: "Abandoned carts",
      cartsToday: "carts you can remind today",
      cartsWaiting: "Sales waiting in carts",
      cartsRemind: "Send a reminder",
    },
    marketing: {
      menu: ["Abandoned carts", "Coupons", "Campaigns", "Repurchase reminders", "Free delivery", "Customer emails"],
      tabs: ["Abandoned carts", "Automatic reminders"],
      title: "Abandoned carts at a glance",
      sub: "Follow the key abandoned-cart numbers and how many you win back over the selected period.",
      cards: ["Total abandoned carts", "Recovered carts", "Average cart value"],
      viewFull: "View the full report",
      search: "Search by customer or product",
      status: ["All carts", "Reminder sent", "Not reminded"],
      export: "Export carts",
      columns: "Customize columns",
      cols: ["Customer", "Products", "Total", "Last update", "Cart status", "Actions"],
      created: "Created {n} days ago",
      ago: "{n} days ago",
      items: "{n} items",
      sent: "Reminder sent",
      notSent: "Not reminded",
      remind: "Send reminder",
      notice: "Prototype: no message was sent.",
      empty: "No abandoned carts yet",
      emptyHint: "Carts that customers leave behind will show up here.",
      noMatch: "No carts match your search.",
      names: ["Layla A.", "Omar K.", "Noor S.", "Hala M.", "Sami R.", "Rania T.", "Yazan B.", "Dina K."],
    },
    coupons: {
      tabs: ["Coupons"],
      newCoupon: "New coupon",
      types: [
        { title: "Discount coupon", desc: "A code customers enter at checkout to get a discount." },
        { title: "Free shipping coupon", desc: "A code that removes the shipping fee at checkout." },
        { title: "Custom coupon", desc: "Design your own coupon to match your store's goals." },
        { title: "Next-order coupon", desc: "Encourage customers to buy again with a discount on their next order." },
      ],
      title: "Discount coupons",
      search: "Search by coupon name or code",
      export: "Export coupons",
      statuses: ["All", "Active", "Disabled", "Expired", "Used up", "Scheduled"],
      cols: ["Coupon", "Discount", "Start date", "End date", "Status", "Actions"],
      noEnd: "No end date",
      startsNow: "Starts immediately",
      freeShipping: "Free shipping",
      used: "{n} used",
      copy: "Copy code",
      copied: "Code copied",
      edit: "Edit",
      del: "Delete",
      confirmDel: "Confirm delete",
      empty: "No coupons yet",
      emptyHint: "Create a coupon to encourage customers to complete their purchase.",
      loadSample: "Load sample coupons",
      noMatch: "No coupons match your search.",
      sampleNames: ["Welcome offer", "Free delivery weekend", "Summer sale", "Come back for more"],
      form: {
        createTitle: "Create: {type}",
        editTitle: "Edit coupon",
        name: "Coupon name",
        namePh: "For example: Summer sale",
        code: "Coupon code",
        prefix: "Code prefix",
        generate: "Generate",
        kind: "Discount type",
        percent: "Percentage",
        fixed: "Fixed amount",
        value: "Discount value",
        min: "Minimum order amount",
        minHint: "Optional. The coupon only works when the cart is at least this much.",
        start: "Start date",
        end: "End date",
        limit: "Usage limit",
        limitHint: "Optional. Leave empty for unlimited use.",
        validDays: "Valid for (days after the order)",
        nextNote: "After each order, a unique code for the customer's next order is created from this prefix.",
        shipNote: "This coupon removes the shipping fee. No discount value is needed.",
        save: "Save coupon",
        cancel: "Cancel",
        saved: "Coupon saved",
        nameHint: "Optional. Leave empty to use the code.",
        description: "Description",
        descriptionPh: "For example: 10% off everything for our summer customers",
        descriptionHint: "Optional. A note about the coupon, up to 300 characters.",
        errCode: "Use 3 to 16 letters or numbers for the code.",
        errValue: "Enter a valid discount value.",
        errPercent: "A percentage must be between 1 and 100.",
        errDates: "The end date must be after the start date.",
        errDays: "Enter a number of days between 1 and 365.",
        errDup: "You already have a coupon with this code.",
        errPast: "The end date has already passed. Pick today or a later date.",
        errOverMin: "The discount can't be more than the minimum order amount.",
        errMin: "The minimum order can be at most 1,000,000 JOD.",
        example: "e.g.",
      },
      turnOn: "Turn on coupon {code}",
      turnOff: "Turn off coupon {code}",
      expiredOff: "This coupon has expired. Change its end date to turn it on again.",
      startsOn: "Starts {date}",
      undoAdded: "Coupon “{name}” added",
      undoEdited: "Changes to coupon “{name}” saved",
      undoDeleted: "Coupon “{name}” deleted",
      undoOn: "Coupon “{name}” turned on",
      undoOff: "Coupon “{name}” turned off",
    },
    sidebar: {
      collapse: "Collapse menu",
      expand: "Expand menu",
      open: "Open menu",
      close: "Close menu",
      soon: "Coming soon",
      main: "Main menu",
    },
    notifications: {
      title: "Notifications",
      markAll: "Mark all as read",
      tabs: ["All", "Important", "Orders", "Abandoned carts", "Payments", "Store activity"],
      empty: "No notifications here",
      viewAll: "View all",
      templates: {
        taskDone: "You completed: {task}",
        couponCreated: "Coupon {code} was created",
        orderCreated: "New order #{id} from {name}: {total}",
        reminderSent: "A reminder was sent to {name}",
        ticketCreated: "Support ticket {id} was created",
      },
      server: {
        ticketReplied: "Dukkan replied to your ticket #{number}: {subject}",
        ticketSolved: "Your ticket #{number} was marked as solved: {subject}",
        ticketClosed: "Your ticket #{number} was closed: {subject}",
        documentApproved: "Your document “{name}” was approved{note}",
        documentRejected: "Your document “{name}” was not accepted{note}",
        documentOther: "Your document “{name}”: {status}{note}",
        shopSuspended: "Your store was suspended{reason}",
        shopReactivated: "Your store is open again",
        paymentReceived: "Dukkan received your payment of {amount} JOD by {method}",
        methods: { bank: "bank transfer", cliq: "CliQ", cash: "cash", card: "card" },
        supportViewed: "Dukkan support opened your store to help you",
        orderPlaced: "New order #{number} from {name}: {total} JOD{how}",
        orderHow: { cash: "cash on delivery", pickup: "cash on pickup", card: "awaiting payment by card", cliq: "awaiting payment by CliQ" },
        shipDelivered: "Dukkan Ship delivered order #{number}",
        shipFailed: "Dukkan Ship couldn't deliver order #{number}{note}",
        shipCityGone: "Dukkan Ship no longer picks up from {city}. Choose another pickup city on Delivery options so your orders can be collected.",
        payOff: "Dukkan switched off a way to pay your store used, so customers can't complete an order now. Turn on another way to pay.",
        twoStepOff: "Dukkan's team turned off 2-step sign-in on your account. You can turn it on again in Settings. If you did not ask for this, change your password now.",
        lowStock: "“{name}” is almost out of stock: {left} left",
        outOfStock: "“{name}” has run out. Customers can't order it until you add more.",
        campaignStopped: "Dukkan stopped your campaign “{subject}” while it was sending. Customers it hadn't reached yet won't get it. Contact support to know why.",
        storeBusy: "Your store reached {max} orders in an hour, so new customers are being asked to try again shortly.",
        commissionConfirmed: "Dukkan confirmed your commission payment of {amount} JOD",
        commissionRejected: "Dukkan couldn't confirm your commission payment{reason}",
        twoStepOffSelf: "2-step sign-in was turned off on your account in Settings. You can turn it on again there. If this wasn't you, change your password now.",
        statusWords: { approved: "approved", rejected: "not accepted", waiting: "waiting" },
        sep: ": ",
        announcement: "From Dukkan",
        dismiss: "Dismiss",
      },
    },
    support: {
      title: "Support tickets",
      eyebrow: "Support",
      h1: ["Support ", "tickets"],
      today: "Today",
      newTicket: "New ticket",
      cols: ["Ticket", "Category", "Status", "Created", "Actions"],
      categories: ["Orders", "Payments", "Technical issue", "Store design", "Suggestions", "Other"],
      statuses: ["Open", "Closed"],
      kinds: { bug: "Bug", idea: "Idea" },
      filters: { all: "All", bug: "Bugs", idea: "Ideas" },
      filterLabel: "Show",
      noneOfKind: "No tickets of this kind yet.",
      subject: "Subject",
      subjectPh: "What do you need help with?",
      category: "Category",
      message: "Message",
      messagePh: "Describe the problem with as much detail as you can.",
      pictures: "Pictures",
      optional: "Optional",
      picturesHint: "Screenshots help us see the problem. Up to 5 pictures.",
      addPicture: "Add a picture",
      removePicture: "Remove this picture",
      picturesFull: "You can add up to 5 pictures.",
      picturesLoading: "Pictures are still loading. Send again in a moment.",
      picturesCount: "pictures",
      send: "Create ticket",
      cancel: "Cancel",
      close: "Close ticket",
      reopen: "Reopen",
      empty: "No tickets yet",
      emptyHint: "Open a ticket if you need help with your store.",
      note: "Prototype: tickets stay on this device and are not sent to anyone.",
      errSubject: "Enter a subject.",
      errMessage: "Describe your problem in at least 10 characters.",
      server: {
        note: "Dukkan's support team reads every ticket and answers you here.",
        cols: ["Ticket", "Category", "Status", "Last activity", "Actions"],
        statuses: { open: "Open", reply: "Waiting for your reply", solved: "Solved", closed: "Closed" },
        newReply: "New reply",
        view: "Open",
        loading: "Loading your tickets…",
        loadFailed: "Your tickets could not be loaded. Check your connection and try again.",
        sendFailed: "It could not be sent. Check your connection and try again.",
        saveFailed: "It could not be saved. Check your connection and try again.",
        tooMany: "You have sent a lot in a short time. Please try again in a little while.",
        picturesBad: "One of the pictures could not be sent. Remove it and try again.",
        picturesRoom: "You've sent a lot of pictures to support this month. Send this without pictures, or with fewer.",
        you: "You",
        dukkan: "Dukkan support",
        where: "Where",
        replyLabel: "Your reply",
        replyPh: "Write your reply…",
        sendReply: "Send reply",
        sending: "Sending…",
        back: "Back to tickets",
        closedNote: "This ticket is closed. Sending a reply opens it again.",
        enlarge: "Open the picture",
        retry: "Try again",
        notFound: "This ticket could not be found.",
        system: { closedByYou: "You closed this ticket", reopenedByYou: "You reopened this ticket", solved: "Dukkan marked this ticket as solved", closed: "Dukkan closed this ticket" },
      },
    },
    settings: {
      tab: "Account settings",
      group: "General",
      entries: ["Account settings", "Customize notifications"],
      back: "Back to home",
      save: "Save",
      saved: "Settings saved on this device. Prototype: nothing was sent.",
      account: {
        title: "Account details",
        name: "Name",
        phone: "Phone number",
        email: "Email",
        dob: "Date of birth",
        gender: "Gender",
        male: "Male",
        female: "Female",
        country: "Country",
        countries: ["Jordan"],
        city: "City",
        cityPh: "Choose a city",
      },
      password: {
        title: "Password",
        current: "Enter your current password",
        next: "Enter your new password",
        confirm: "Confirm your new password",
        ph: "Enter your password",
        note: "Prototype: passwords are only checked here and are never stored.",
      },
      errors: {
        name: "Enter your name.",
        email: "Enter a valid email address.",
        dob: "The date of birth can't be in the future.",
        current: "Enter your current password to change it.",
        short: "The new password must be at least 8 characters.",
        mismatch: "The two passwords don't match.",
      },
    },
  },

  ar: {
    dashboard: {
      revenueLabel: "إيرادات هذا الشهر",
      revenue: "48,339 د.أ",
      storeLabel: "متجرك",
      orders: [
        { name: "ليلى أ.", total: "128 د.أ", status: "مدفوع" },
        { name: "عمر ك.", total: "245 د.أ", status: "قيد الانتظار" },
        { name: "نور س.", total: "96 د.أ", status: "تم الشحن" },
      ],
      products: [
        { name: "حقيبة يومية", price: "34 د.أ" },
        { name: "قارورة معدنية", price: "11 د.أ" },
        { name: "جاكيت عملي", price: "62 د.أ" },
        { name: "كاب قماشي", price: "14 د.أ" },
      ],
    },
    signup: {
      tabs: { login: "تسجيل الدخول", create: "إنشاء حساب" },
      fullName: "الاسم الكامل (صاحب المتجر)",
      fullNamePh: "أدخل اسمك أنت، لا اسم المتجر",
      email: "البريد الإلكتروني",
      emailPh: "أدخل بريدك الإلكتروني",
      phone: "رقم الجوال",
      phonePh: "7X XXX XXXX",
      password: "كلمة المرور",
      passwordPh: "أدخل كلمة المرور",
      passwordHint: "8 أحرف على الأقل",
      errName: "أدخل اسمك الكامل.",
      errEmail: "أدخل بريدًا إلكترونيًا صحيحًا، مثل name@example.com",
      errPassword: "يجب ألا تقل كلمة المرور عن 8 أحرف.",
      showPassword: "إظهار كلمة المرور",
      hidePassword: "إخفاء كلمة المرور",
      register: "إنشاء الحساب",
      loginBtn: "تسجيل الدخول",
      loginId: "البريد الإلكتروني / رقم الجوال",
      loginIdPh: "أدخل بريدك الإلكتروني أو رقم جوالك",
      forgot: "نسيت كلمة المرور؟",
      or: "أو",
      guest: "المتابعة بدون حساب",
      errTaken: "هذا البريد مستخدم بالفعل.",
      errPhoneTaken: "رقم الجوال هذا مستخدم بالفعل.",
      errServer: "تعذّر الاتصال بدكان الآن. تحقّق من اتصالك وحاول مرة أخرى.",
      errServerDown: "يواجه دكان مشكلة من جهته الآن، ولم تُفحص كلمة المرور. حاول مرة أخرى لاحقًا.",
      errWrongPassword: "البريد أو الرقم أو كلمة المرور غير صحيحة. حاول مرة أخرى.",
      errTooMany: "محاولات خاطئة كثيرة. انتظر 15 دقيقة ثم حاول مرة أخرى.",
      errSignupMany: "محاولات تسجيل كثيرة من هذا الاتصال خلال الساعة الأخيرة. انتظر ساعة ثم حاول مرة أخرى.",
      side: {
        race: {
          kicker: "البداية أسهل مما تتخيل",
          heading: ["نرافقك من التسجيل حتى أول ", "عملية بيع"],
          title: "رحلة إطلاق متجرك",
          step: "الخطوة",
          start: "ابدأ",
          steps: [
            { text: "اسم متجرك وشعاره وألوانه.", time: "دقيقتان" },
            { text: "الرقم الذي يتواصل معك عليه عملاؤك.", time: "دقيقة" },
            { text: "اختر العنوان الذي يزوره عملاؤك.", time: "دقيقة" },
            { text: "صورة واسم وسعر.", time: "3 دقائق" },
            { text: "شحن دكان أو شركة التوصيل الخاصة بك.", time: "دقيقتان" },
            { text: "اختر ثيمًا واجعله على ذوقك.", time: "3 دقائق" },
          ],
          done: { title: "متجرك جاهز لأول طلب", text: "أنهيت الخطوات الست، والآن دور الزبائن." },
          caption: "جاهز خلال دقائق لا أيام.",
        },
        pay: {
          kicker: "المدفوعات",
          heading: ["عملاؤك يدفعون ", "بطريقتهم"],
          today: "مبيعات اليوم",
          currency: "د.أ",
          newOrder: "طلب جديد",
          orders: [
            { n: "1027", amount: 23, method: "كليك", icon: "cliq" },
            { n: "1026", amount: 61, method: "Apple Pay", icon: "applepay" },
            { n: "1025", amount: 37, method: "بطاقة", icon: "visa" },
            { n: "1024", amount: 20, method: "عند الاستلام", icon: "cash" },
          ],
          caption: "كليك وبطاقات وApple Pay والدفع عند الاستلام.",
        },
        ship: {
          kicker: "الشحن",
          heading: ["طلباتك تصل ", "بأمان"],
          eta: "يصل خلال 25 دقيقة",
          delivered: "تم التسليم",
          courier: "شحن دكان",
          order: "طلب #1042 · عمّان",
          steps: [
            { label: "تم التأكيد", time: "10:24 ص" },
            { label: "قيد التجهيز", time: "10:41 ص" },
            { label: "تم الشحن", time: "11:02 ص" },
            { label: "تم التسليم", time: "11:40 ص" },
          ],
          caption: "شحن دكان أو شركة التوصيل الخاصة بك.",
        },
      },
    },
    onboarding: {
      nav: ["الكل", "الرئيسية", "الطلبات", "المنتجات", "التسويق", "قنوات البيع", "التقارير"],
      summary: "ملخص المتجر",
      title: "أكمل خطواتك الأولى لإطلاق متجرك",
      tasks: [
        { title: "هوية المتجر" },
        { title: "رقم خدمة العملاء" },
        { title: "رابط المتجر" },
        { title: "إضافة أول منتج" },
        { title: "طريقة الشحن" },
        { title: "تصميم المتجر" },
      ],
      taskDone: "مكتملة",
      taskNotDone: "لم تكتمل بعد",
      step: "هوية المتجر",
      previewHint: "ستظهر هوية متجرك في رأس المتجر وتذييله",
      defaultName: "متجرك",
      fromLogo: "لون مأخوذ من شعارك",
      pickColor: "افتح منتقي الألوان",
      hexLabel: "رمز اللون (Hex)",
      hexHint: "اكتب أي رمز لون مثل #e67726 أو 0af، أو اختر لونًا.",
      hexInvalid: "هذا ليس رمز لون صحيحًا. استخدم 3 أو 6 خانات مثل #e67726.",
      nameLabel: "اسم المتجر",
      nameHint: "اختر اسمًا مميزًا لعلامتك التجارية.",
      namePh: "مثال: زيتون وشركاه",
      descLabel: "وصف المتجر",
      descHint: "أضف وصفًا موجزًا وجذابًا يظهر لزوّار متجرك.",
      descPh: "عرّف عملاءك بما تبيعه",
      optional: "اختياري",
      logoLabel: "شعار المتجر",
      logoHint: "أضف شعارًا يعبّر عن هوية متجرك بوضوح. المقاس المناسب: 512 × 512 بكسل، مربّع (الأفضل PNG بخلفية شفافة).",
      logoUpload: "ارفع شعارك",
      logoRemove: "إزالة",
      colorLabel: "لون المتجر",
      colorHint: "اختر اللون الرئيسي لواجهة متجرك.",
      save: "حفظ",
      requiredNote: "الحقول التي عليها * مطلوبة",
      errName: "أدخل اسم المتجر، حرفان على الأقل.",
      product: {
        typeQuestion: "ما نوع المنتج الذي تود إضافته؟",
        dataTitle: "أضف بيانات المنتج",
        imageAdd: "أضف صورة جديدة",
        imageBrowse: "اختر من جهازك",
        errImage: "أضف صورة للمنتج، فكل منتج يحتاج صورة.",
        imageHint: "PNG أو JPG أو WebP، حتى 8 ميغابايت، ويفضّل ألا يقل مقاس الصورة عن 250 × 100 بكسل.",
        imageTooBig: "حجم هذا الملف أكبر من 8 ميغابايت.",
        imageRemove: "إزالة الصورة",
        nameLabel: "اسم المنتج",
        namePh: "أدخل اسم المنتج",
        priceLabel: "السعر",
        pricePh: "أدخل سعر المنتج",
        currency: "د.أ",
        shippingLabel: "الشحن",
        needsShipping: "يتطلب شحن",
        noShipping: "لا يتطلب شحن",
        weightLabel: "وزن المنتج",
        weightPh: "أدخل وزن المنتج",
        kg: "كيلوغرام",
        quantityLabel: "الكمية",
        quantityPh: "حدّد الكمية المتوفرة للبيع",
        errQuantity: "أدخل الكمية المتوفرة، أو اختر غير محدودة.",
        unlimited: "كمية لا محدودة",
        limited: "كمية محدودة",
        previewEmpty: "أدخل بيانات المنتج لمعاينة ظهوره هنا",
        previewMobile: "جوال",
        previewDesktop: "كمبيوتر",
        productDefault: "اسم المنتج",
        addToCart: "أضف للسلة",
        buyNow: "اشترِ الآن",
        add: "إضافة المنتج",
        errName: "أدخل اسم المنتج، حرفان على الأقل.",
        errPrice: "أدخل سعرًا أكبر من 0.",
        errWeight: "أدخل وزن المنتج بالكيلوغرام.",
      },
      shipping: {
        label: "طريقة الشحن",
        hint: "عرّفنا كيف تصل طلباتك إلى عملائك، ومع من تتعامل.",
        whoLabel: "من يوصّل طلباتك؟",
        kinds: ["شركة شحن", "شخص"],
        nameLabels: ["اسم شركة الشحن", "اسم الشخص الذي تتعامل معه"],
        namePhs: ["أدخل اسم الشركة", "أدخل اسم الشخص"],
        phoneLabel: "رقم هاتفه",
        phoneHint: "الرقم الذي يمكننا التواصل معه عليه.",
        phoneInvalid: "أدخل رقم جوال صحيح، مثل 0791234567",
        proofLabel: "إثباتات هذه الجهة",
        proofHint: "أضف أي مستندات تثبت هويتهم، مثل السجل التجاري أو الهوية أو عقد التعاون أو إيصالات التسليم.",
        proofExample: "مثال: صورة عقدك أو فاتورة من شركة الشحن، أو هوية السائق ورخصة القيادة.",
        errProof: "أضف إثباتًا واحدًا على الأقل لهذه الجهة لإكمال هذه الخطوة.",
        errProofWait: "انتظر حتى ينتهي رفع ملفاتك، ثم احفظ.",
        proofMissing: "أرسل إثباتًا لجهة التوصيل لإكمال هذه الخطوة.",
        deliveryWaits: "لا يستطيع العملاء اختيار التوصيل بطريقة شحنك الخاصة حتى يوافق فريق دكان على إثبات لهذه الجهة. حتى ذلك الحين يعرض متجرك عند الطلب الاستلام من المتجر فقط، إن فعّلته في الأعلى.",
        proofAdd: "ارفع مستنداتك",
        proofLimit: "حتى 5 ملفات، 5 ميغابايت لكل ملف، بصيغة PNG أو JPG أو WebP أو PDF. الملفات غير المقبولة لا تُحسب، فيمكنك إرسال ملفات جديدة في أي وقت.",
        proofTooBig: "حجم الملف أكبر من 5 ميغابايت.",
        proofType: "يُسمح بملفات PNG وJPG وWebP وPDF فقط (لا HEIC ولا GIF). التقط صورة شاشة له أو احفظه بصيغة JPG.",
        proofMax: "يمكن أن يكون لديك 5 ملفات كحد أقصى بانتظار المراجعة أو مقبولة. احذف ملفًا لتضيف غيره (الملفات غير المقبولة لا تُحسب).",
        localNote: "في هذا النموذج الأولي تبقى ملفاتك على جهازك ولا تُرفع.",
        serverNote: "تُرسَل ملفاتك إلى فريق دكان لمراجعتها، ولا يراها أحد غيرهم.",
        proofSending: "جارٍ الرفع…",
        proofFailed: "تعذّر رفع الملف. تأكد من اتصالك بالإنترنت وحاول مرة أخرى.",
        proofFull: "لا توجد مساحة لملفات أخرى في حسابك. احذف ملفًا أولًا.",
        proofSlow: "محاولات كثيرة في وقت قصير. انتظر بضع دقائق ثم أضف الملف مرة أخرى.",
        proofBusy: "لا تستطيع دكان استقبال ملفات جديدة الآن. حاول لاحقًا.",
        proofWaiting: "بانتظار مراجعة فريق دكان",
        proofApproved: "مقبول",
        proofApprovedOther: "مقبول لجهة توصيل أخرى. أرسل إثباتًا جديدًا لهذه الجهة.",
        proofRejected: "غير مقبول",
        remove: "إزالة",
        previewHint: "هكذا سيظهر شريك الشحن في حسابك",
        previewName: "اسم الشريك",
        proofAttached: "تم إرفاق إثباتات",
        noProof: "لا توجد إثباتات بعد",
        modeTitle: "كيف ستُوصَّل طلباتك؟",
        pickupLabel: "السماح للعملاء باستلام الطلب بأنفسهم من متجري",
        pickupHint: "العميل الذي يختار الاستلام من المتجر لا يدفع رسوم شحن. يمكنك إيقاف هذا الخيار في أي وقت.",
        modes: [
          { title: "لدي طريقة شحن خاصة", desc: "شركة توصيل أو شخص أتعامل معه بالفعل." },
          { title: "استخدم شحن دكان", desc: "خدمة التوصيل الخاصة بنا، بسعر ثابت لكل طلب." },
        ],
        seenName: "شحن دكان",
        perOrder: "لكل طلب",
        cityLabel: "مدينة الاستلام",
        cityPh: "اختر المدينة",
        allCities: ["عمّان", "إربد", "الزرقاء", "البلقاء", "مأدبا", "الكرك", "الطفيلة", "معان", "العقبة", "جرش", "عجلون", "المفرق", "السلط"],
        addressLabel: "عنوان الاستلام",
        addressPh: "الشارع، رقم المبنى، أقرب معلم",
        previewSeen: "هكذا سيظهر شحن دكان في حسابك",
        errCity: "اختر مدينة الاستلام.",
        cityGone: "لم يعد شحن دكان يستلم الطلبات من {city}. اختر مدينة استلام أخرى ليتمكّن من استلام طلباتك.",
        errName: "أدخل الاسم، حرفان على الأقل.",
        errAddress: "أدخل عنوان الاستلام: المنطقة والشارع والمبنى.",
      },
      service: {
        label: "رقم خدمة العملاء",
        hint: "أضف الرقم الذي تود استخدامه لتلقّي استفسارات عملائك.",
        phoneLabel: "رقم الجوال",
        phonePh: "7X XXX XXXX",
        invalid: "أدخل رقم جوال صحيح، مثل 0791234567",
        previewHint: "سيظهر رقمك في تذييل متجرك",
        contact: "تواصل معنا",
        useSame: "استخدام نفس الرقم المسجَّل في حسابك",
        registered: "الرقم المسجّل",
        otherLabel: "رقم جوال خدمة العملاء",
        oneNeeded: "أضف رقمًا واحدًا على الأقل: واتساب، أو رقمًا للاتصال، أو الاثنين.",
        waLabel: "رقم واتساب",
        waEmpty: "اتركه فارغًا إن كنت لا تستخدم واتساب، وأضف رقمًا للاتصال.",
        waHint: "يراسلك العملاء عليه من زر واتساب في تذييل متجرك وصفحات المنتجات.",
        waOther: "رقم واتساب",
        waInvalid: "أدخل رقم جوال صحيح لواتساب، مثل 0791234567",
        callLabel: "رقم للاتصال",
        callHint: "إن أردت أن يتصل بك العملاء هاتفيًا. يظهر بجانب واتساب في تذييل متجرك.",
        callSame: "نفس رقم واتساب",
        callOther: "رقم للاتصال",
        callEmpty: "اتركه فارغًا إن كنت لا تستقبل اتصالات.",
      },
      link: {
        label: "رابط المتجر",
        hint: "هذا هو الرابط الذي يستخدمه العملاء لزيارة متجرك.",
        prefix: STORE_PREFIX,
        ph: "your-store",
        examples: `أمثلة: ${STORE_PREFIX}brandname أو ${STORE_PREFIX}brand-name`,
        invalid: "استخدم من 3 إلى 30 حرفًا لاتينيًا (a-z) أو أرقامًا أو شرطات، ولا يبدأ أو ينتهي بشرطة.",
        errEmpty: "اختر رابط متجرك.",
        previewHint: "يظهر رابط متجرك في تبويب المتصفح وعند مشاركة المتجر",
        suggest: "استخدم",
        fallback: "your-store",
      },
    },
    reports: {
      menu: ["أداء المتجر", "التقارير"],
      createReport: "إنشاء تقرير",
      sidebarTitle: "ملخص الأداء",
      sections: ["المبيعات", "الطلبات", "العملاء", "الزوار", "السلات المتروكة", "المدفوعات", "المخزون"],
      manage: "إدارة التقارير",
      ranges: ["آخر 7 أيام", "آخر 30 يومًا", "هذا الشهر"],
      cards: ["صافي المبيعات", "إجمالي المبيعات", "صافي الأرباح", "إجمالي التكاليف"],
      recommended: "توصية",
      refresh: "تحديث",
      updated: "آخر تحديث",
      summary: "الملخص",
      rows: ["إجمالي المبيعات", "الخصومات", "صافي المبيعات", "تكلفة المنتجات المباعة", "تكاليف الشحن", "الضرائب", "رسوم الدفع الإلكتروني", "إجمالي التكاليف", "صافي الأرباح"],
      sampleToggle: "معاينة ببيانات تجريبية",
      sampleNote: "بيانات تجريبية وليست مبيعات حقيقية",
      soon: "هذا التقرير قادم قريبًا في هذا النموذج الأولي.",
      currency: "د.أ",
      abandoned: {
        cards: ["عدد السلات المتروكة", "الدخل المحتمل فقدانه من السلات المتروكة", "نسبة الاسترداد", "أكثر المنتجات إضافة للسلات المتروكة"],
        rows: ["سلات تم استردادها", "تذكيرات تم إرسالها"],
        empty: "لا توجد سلات متروكة بعد",
      },
      noData: "لا توجد بيانات بعد",
      widgets: {
        orders: [
          { id: "o-avg", kind: "stat", unit: "decimal", title: "متوسط الطلبات لكل عميل", desc: "متوسط عدد الطلبات التي أجراها كل عميل خلال الفترة المحددة.", formula: ["متوسط الطلبات لكل عميل", "=", "إجمالي الطلبات", "÷", "عدد العملاء"] },
          { id: "o-noship", kind: "stat", unit: "count", tone: "bad", badge: true, title: "الطلبات بدون رقم شحنة", desc: "طلبات تم شحنها لكن لم يُضَف لها رقم تتبع بعد." },
          { id: "o-cancel", kind: "rate", tone: "bad", title: "معدل الإلغاء", desc: "نسبة الطلبات الملغاة من إجمالي الطلبات خلال الفترة المحددة.", formula: ["معدل الإلغاء", "=", "الطلبات الملغاة", "÷", "إجمالي الطلبات", "×", "100"], items: ["الطلبات الملغاة", "إجمالي الطلبات"] },
          { id: "o-channel", kind: "breakdown", title: "الطلبات حسب قناة البيع", desc: "كيف تتوزع طلباتك على القنوات التي اشترى منها العملاء.", items: ["المتجر الإلكتروني", "تطبيق الجوال", "وسائل التواصل", "الأسواق الإلكترونية"] },
          { id: "o-type", kind: "breakdown", title: "الطلبات حسب نوع الطلب", desc: "كيف تتوزع طلباتك حسب طريقة التنفيذ.", items: ["شحن للعميل", "استلام من المتجر", "تسليم رقمي"] },
          { id: "o-progress", kind: "breakdown", title: "الطلبات قيد التنفيذ", desc: "الطلبات التي لم تكتمل بعد، مجمّعة حسب حالتها الحالية.", items: ["بانتظار الدفع", "قيد التجهيز", "جاهز للشحن", "تم الشحن"] },
        ],
        customers: [
          { id: "c-cart", kind: "stat", unit: "count", badge: true, title: "العملاء الذين أضافوا منتجات للسلة", desc: "عدد العملاء الذين أضافوا منتجات إلى سلتهم خلال الفترة الزمنية المحددة." },
          { id: "c-new", kind: "stat", unit: "count", tone: "good", title: "عملاء جدد", desc: "العملاء الذين أجروا أول طلب لهم خلال الفترة المحددة." },
          { id: "c-return", kind: "rate", tone: "good", title: "نسبة العملاء العائدين", desc: "نسبة العملاء الذين طلبوا منك أكثر من مرة.", formula: ["نسبة العائدين", "=", "العملاء العائدون", "÷", "كل العملاء", "×", "100"], items: ["العملاء العائدون", "كل العملاء"] },
          { id: "c-top", kind: "list", title: "العملاء الأكثر طلبًا", desc: "أكثر عملائك ولاءً خلال الفترة المحددة، مرتّبين حسب عدد الطلبات.", items: ["ليلى أ.", "عمر ك.", "نور س.", "هالة م."] },
        ],
        visits: [
          { id: "v-total", kind: "stat", unit: "count", title: "إجمالي الزيارات", desc: "عدد المرات التي زار فيها العملاء متجرك خلال الفترة المحددة." },
          { id: "v-browser", kind: "breakdown", title: "المتصفح", desc: "المتصفحات التي استخدمها زوارك لفتح متجرك.", items: ["كروم", "سفاري", "إيدج", "سامسونج", "أخرى"] },
          { id: "v-cities", kind: "list", title: "أكثر المدن زيارة", desc: "المدن التي جاء منها أغلب زوار متجرك.", items: ["عمّان", "الزرقاء", "إربد", "العقبة"] },
          { id: "v-sources", kind: "breakdown", title: "مصادر الزيارات", desc: "من أين جاء الزوار قبل وصولهم إلى متجرك.", items: ["مباشر", "محركات البحث", "وسائل التواصل", "تطبيقات المراسلة", "روابط خارجية", "أخرى"] },
          { id: "v-keywords", kind: "list", title: "كلمات البحث الأكثر جلبًا للزيارات", desc: "الكلمات التي بحث عنها الناس قبل أن يجدوا متجرك.", items: ["حقيبة", "قارورة", "جاكيت"] },
          { id: "v-pages", kind: "list", title: "أكثر الصفحات زيارة", desc: "الصفحات في متجرك التي فتحها الزوار أكثر من غيرها.", items: ["الصفحة الرئيسية", "كل المنتجات", "حقيبة يومية"] },
        ],
        payments: [
          { id: "p-methods", kind: "breakdown", title: "طرق الدفع المستخدمة", desc: "يوضّح توزيع المدفوعات حسب طريقة الدفع في الفترة الزمنية المحددة.", items: ["بطاقة", "كليك", "الدفع عند الاستلام"] },
          { id: "p-online", kind: "rate", tone: "good", rateRange: [55, 92], title: "نسبة المدفوعات الإلكترونية", desc: "نسبة المدفوعات الإلكترونية من إجمالي طرق الدفع خلال الفترة الزمنية المحددة.", items: ["المدفوعات الإلكترونية", "إجمالي المدفوعات"] },
        ],
        inventory: [
          { id: "i-sold", kind: "stat", unit: "count", badge: true, title: "الكمية المباعة من المخزون", desc: "إجمالي عدد الوحدات المباعة من المنتجات المتوفرة في المخزون خلال الفترة الزمنية المحددة." },
          { id: "i-notify", kind: "stat", unit: "count", tone: "bad", title: "منتجات عليها طلب 'أعلمني عند التوفر'", desc: "عدد المنتجات التي نفدت من المخزون وطلب العملاء إشعارًا عند توفرها مجددًا." },
          { id: "i-wish", kind: "list", title: "أكثر المنتجات إضافة لقوائم الأمنيات", desc: "قائمة بالمنتجات الأكثر إضافة إلى قوائم أمنيات عملاء متجرك خلال الفترة الزمنية المحددة.", items: ["حقيبة يومية", "قارورة معدنية", "جاكيت عملي", "كاب قماشي"] },
          { id: "i-req", kind: "list", title: "أكثر المنتجات طلبًا عبر 'أعلمني عند التوفر'", desc: "قائمة بالمنتجات التي طلب العملاء إشعارًا عند توفرها من جديد خلال الفترة الزمنية المحددة.", items: ["حقيبة يومية", "قارورة معدنية", "جاكيت عملي", "كاب قماشي"] },
          { id: "i-stock", kind: "breakdown", title: "نسب توفّر مخزون المنتجات", desc: "يعرض حالة المخزون لجميع المنتجات حسب الكميات المتوفرة خلال الفترة الزمنية المحددة.", items: ["متوفر", "مخزون منخفض", "نفد من المخزون"] },
        ],
      },
      help: {
        totalSales: {
          title: "إجمالي المبيعات",
          desc: "إجمالي قيمة المبيعات قبل تطبيق الخصومات، ويشمل المنتجات والشحن والضرائب، ولا يشمل المسترجعات.",
          formula: ["إجمالي المبيعات", "=", "(أسعار المنتجات قبل الخصم", "×", "الكمية المباعة)", "+", "رسوم الشحن", "+", "الضرائب", "−", "المسترجعات"],
        },
        netSales: { title: "صافي المبيعات", desc: "إجمالي المبيعات بعد خصم الخصومات.", formula: ["صافي المبيعات", "=", "إجمالي المبيعات", "−", "الخصومات"] },
        netProfit: { title: "صافي الأرباح", desc: "إجمالي الأرباح بعد خصم إجمالي التكاليف من صافي المبيعات.", formula: ["صافي الأرباح", "=", "صافي المبيعات", "−", "إجمالي التكاليف"] },
        totalCosts: { title: "إجمالي التكاليف", desc: "كل ما تكلّفه هذه المبيعات: تكلفة المنتجات (حسب التكلفة المسجّلة في بيانات كل منتج)، والشحن، والضرائب، ورسوم الدفع الإلكتروني، وأي رسوم إضافية مثل رسوم الدفع عند الاستلام." },
        discounts: { title: "الخصومات", desc: "قيمة الكوبونات والعروض المطبّقة على الطلبات." },
        cogs: { title: "تكلفة المنتجات المباعة", desc: "ما كلّفتك المنتجات التي بعتها." },
        shipping: { title: "تكاليف الشحن", desc: "ما دفعته لشركات الشحن لتوصيل الطلبات." },
        taxes: { title: "الضرائب", desc: "الضرائب المحصّلة أو المستحقة على هذه المبيعات." },
        fees: { title: "رسوم الدفع الإلكتروني", desc: "الرسوم التي تفرضها جهات الدفع على كل طلب." },
        abandoned: { title: "عدد السلات المتروكة", desc: "السلات التي أضاف فيها العميل منتجات ثم غادر دون إتمام الطلب، خلال الفترة المحددة." },
        lostRevenue: { title: "الدخل المحتمل فقدانه", desc: "القيمة الإجمالية للمنتجات المتروكة في السلات. هذه مبيعات ما زال بإمكانك استعادتها." },
        recovery: {
          title: "نسبة الاسترداد",
          desc: "نسبة السلات المتروكة التي تحولت لاحقاً إلى طلبات، سواء أُرسل لها تذكير أم لا.",
          formula: ["نسبة الاسترداد", "=", "السلات المستردة", "÷", "السلات المتروكة", "×", "100"],
        },
        topProducts: { title: "أكثر المنتجات إضافة للسلات المتروكة", desc: "المنتجات التي تبقى في السلات المتروكة أكثر من غيرها. ابدأ بها عند إرسال التذكيرات أو العروض." },
      },
    },
    home: {
      pageTitle: "الرئيسية",
      summaryTab: "ملخص المتجر",
      welcome: "حيّاك الله، {name}",
      welcomeNoName: "حيّاك الله",
      welcomeSub: "هذا ملخص أداء متجرك اليوم.",
      setupEyebrow: "تجهيز المتجر",
      setupTitle: "رحلة إطلاق {name}",
      setupProgress: "{done}/{total}",
      setupCta: "ابدأ",
      summaryTitle: "ملخص {month}",
      monthNote: "هذا الشهر",
      daily: "يومي",
      monthly: "شهري",
      visits: "الزيارات",
      netSales: "صافي المبيعات",
      orders: "الطلبات",
      totalOrders: "إجمالي الطلبات",
      avgOrder: "متوسط الطلب",
      chartLabel: "مخطط المبيعات",
      viewReports: "استعرض كل التقارير",
      up: "ارتفاع ",
      down: "انخفاض ",
      updatedAt: "آخر تحديث",
      goalTitle: "أضف هدفًا يحفّزك",
      goalHint: "الأهداف الواضحة تساعدك على التركيز وتتبّع نمو متجرك بسهولة.",
      goalBtn: "أضف هدف الشهر",
      goalLabel: "هدف المبيعات الشهري",
      goalSave: "حفظ الهدف",
      goalChange: "تغيير الهدف",
      goalColor: "لون الشريط",
      goalColorHint: "اكتب رمز اللون (Hex). اتركه فارغًا للون الإسبريسو.",
      goalColorBad: "رمز غير صحيح: 3 أو 6 خانات مثل E67726.",
      lastHourTitle: "الزوار في آخر ساعة",
      empty: "لا توجد بيانات بعد",
      emptyVisits: "سترى مزيدًا من البيانات هنا مع نمو متجرك.",
      latestTitle: "أحدث الطلبات",
      allOrders: "كل الطلبات",
      cols: ["#", "العميل", "الدفع", "الحالة", "المجموع"],
      emptyOrders: "ستظهر البيانات هنا عند توفّرها.",
      latestSample: [
        { n: 1049, name: "مريم حداد", city: "عمّان · الجبيهة", pay: "cliq", status: "pending", total: "64" },
        { n: 1048, name: "أحمد الزعبي", city: "إربد", pay: "cash", status: "pending", total: "23.5" },
        { n: 1047, name: "هبة قاسم", city: "عمّان · الشميساني", pay: "cliq", status: "processing", total: "41" },
        { n: 1046, name: "لينا عبدالله", city: "عمّان · عبدون", pay: "cliq", status: "pending", total: "50" },
        { n: 1045, name: "حمزة خليل", city: "إربد", pay: "cash", status: "pending", total: "30.5" },
      ],
      cartsTitle: "السلات المتروكة",
      cartsToday: "سلة يمكنك تذكير أصحابها اليوم",
      cartsWaiting: "مبيعات تنتظر في السلات",
      cartsRemind: "أرسل تذكيراً",
    },
    marketing: {
      menu: ["السلات المتروكة", "الكوبونات", "حملات تسويقية", "تذكيرات إعادة الشراء", "التوصيل المجاني", "إيميلات العملاء"],
      tabs: ["السلات المتروكة", "التذكيرات التلقائية"],
      title: "نظرة سريعة على أداء السلات المتروكة",
      sub: "تتبّع أهم مؤشرات السلات المتروكة ومعدل استعادتها خلال الفترة المحددة.",
      cards: ["إجمالي السلات المتروكة", "السلات المستردة", "متوسط قيمة السلة"],
      viewFull: "عرض التقرير كاملًا",
      search: "ابحث بالعميل أو المنتج",
      status: ["كل السلات", "تم إرسال تذكير", "لم يُرسل تذكير"],
      export: "تصدير السلات",
      columns: "تخصيص الأعمدة",
      cols: ["العميل", "المنتجات", "الإجمالي", "آخر تحديث", "حالة السلة", "إجراءات"],
      created: "أُنشئت منذ {n} يوم",
      ago: "منذ {n} يوم",
      items: "{n} منتج",
      sent: "تم إرسال تذكير",
      notSent: "لم يُرسل تذكير",
      remind: "إرسال تذكير",
      notice: "هذا نموذج أولي، لم تُرسل أي رسالة.",
      empty: "لا توجد سلات متروكة بعد",
      emptyHint: "ستظهر هنا السلات التي يتركها العملاء.",
      noMatch: "لا توجد سلات مطابقة لبحثك.",
      names: ["ليلى أ.", "عمر ك.", "نور س.", "هالة م.", "سامي ر.", "رانيا ط.", "يزن ب.", "دينا ك."],
    },
    coupons: {
      tabs: ["الكوبونات"],
      newCoupon: "كوبون جديد",
      types: [
        { title: "كوبون خصم", desc: "رمز يُدخله العميل عند الدفع للحصول على خصم." },
        { title: "كوبون شحن مجاني", desc: "رمز يُلغي رسوم الشحن عند الدفع." },
        { title: "كوبون مخصص", desc: "صمّم كوبونك وخصّصه وفقًا لأهداف متجرك." },
        { title: "كوبون الطلب القادم", desc: "حفّز العميل على تكرار الشراء بخصم على طلبه التالي." },
      ],
      title: "كوبونات الخصم",
      search: "ابحث باسم أو رمز الكوبون",
      export: "تصدير الكوبونات",
      statuses: ["الكل", "مفعّل", "معطّل", "منتهي الصلاحية", "مكتمل الاستخدام", "مجدول"],
      cols: ["الكوبون", "الخصم", "تاريخ البداية", "تاريخ الانتهاء", "حالة الكوبون", "إجراءات"],
      noEnd: "بدون تاريخ انتهاء",
      startsNow: "يبدأ فورًا",
      freeShipping: "شحن مجاني",
      used: "استُخدم {n} مرة",
      copy: "نسخ الرمز",
      copied: "تم نسخ الرمز",
      edit: "تعديل",
      del: "حذف",
      confirmDel: "تأكيد الحذف",
      empty: "لا توجد كوبونات بعد",
      emptyHint: "أنشئ كوبونًا لتشجيع العملاء على إتمام عملية الشراء.",
      loadSample: "تحميل كوبونات تجريبية",
      noMatch: "لا توجد كوبونات مطابقة لبحثك.",
      sampleNames: ["عرض الترحيب", "عطلة التوصيل المجاني", "تخفيضات الصيف", "عُد لتحصل على المزيد"],
      form: {
        createTitle: "إنشاء: {type}",
        editTitle: "تعديل الكوبون",
        name: "اسم الكوبون",
        namePh: "مثال: تخفيضات الصيف",
        code: "رمز الكوبون",
        prefix: "بادئة الرمز",
        generate: "توليد",
        kind: "نوع الخصم",
        percent: "نسبة مئوية",
        fixed: "مبلغ ثابت",
        value: "قيمة الخصم",
        min: "الحد الأدنى للطلب",
        minHint: "اختياري. لا يعمل الكوبون إلا إذا بلغت السلة هذا المبلغ على الأقل.",
        start: "تاريخ البداية",
        end: "تاريخ الانتهاء",
        limit: "حد الاستخدام",
        limitHint: "اختياري. اتركه فارغًا للاستخدام غير المحدود.",
        validDays: "صالح لمدة (أيام بعد الطلب)",
        nextNote: "بعد كل طلب، يُنشأ رمز فريد للعميل لطلبه القادم انطلاقًا من هذه البادئة.",
        shipNote: "هذا الكوبون يلغي رسوم الشحن، ولا يحتاج إلى قيمة خصم.",
        save: "حفظ الكوبون",
        cancel: "إلغاء",
        saved: "تم حفظ الكوبون",
        nameHint: "اختياري. اتركه فارغًا لاستخدام الرمز.",
        description: "الوصف",
        descriptionPh: "مثال: خصم 10% على كل المنتجات لعملائنا في الصيف",
        descriptionHint: "اختياري. ملاحظة عن الكوبون، حتى 300 حرف.",
        errCode: "استخدم من 3 إلى 16 حرفًا أو رقمًا للرمز.",
        errValue: "أدخل قيمة خصم صحيحة.",
        errPercent: "يجب أن تكون النسبة بين 1 و100.",
        errDates: "يجب أن يكون تاريخ الانتهاء بعد تاريخ البداية.",
        errDays: "أدخل عدد أيام بين 1 و365.",
        errDup: "لديك كوبون آخر بنفس الرمز.",
        errPast: "تاريخ الانتهاء مضى. اختر اليوم أو تاريخًا لاحقًا.",
        errOverMin: "لا يمكن أن يكون الخصم أكبر من الحد الأدنى للطلب.",
        errMin: "يمكن أن يصل الحد الأدنى للطلب إلى 1,000,000 دينار كحد أقصى.",
        example: "مثال:",
      },
      turnOn: "تفعيل الكوبون {code}",
      turnOff: "إيقاف الكوبون {code}",
      expiredOff: "انتهت صلاحية هذا الكوبون. غيّر تاريخ الانتهاء لتفعيله من جديد.",
      startsOn: "يبدأ {date}",
      undoAdded: "أُضيف الكوبون «{name}»",
      undoEdited: "حُفظت تعديلات الكوبون «{name}»",
      undoDeleted: "حُذف الكوبون «{name}»",
      undoOn: "فُعّل الكوبون «{name}»",
      undoOff: "أُوقف الكوبون «{name}»",
    },
    sidebar: {
      collapse: "طي القائمة",
      expand: "توسيع القائمة",
      open: "فتح القائمة",
      close: "إغلاق القائمة",
      soon: "قريبًا",
      main: "القائمة الرئيسية",
    },
    notifications: {
      title: "الإشعارات",
      markAll: "تحديد الكل مقروءًا",
      tabs: ["الكل", "مهم", "الطلبات", "السلات المتروكة", "المدفوعات", "نشاط المتجر"],
      empty: "لا توجد إشعارات هنا",
      viewAll: "عرض الكل",
      templates: {
        taskDone: "أكملت مهمة: {task}",
        couponCreated: "تم إنشاء الكوبون {code}",
        orderCreated: "طلب جديد رقم {id} من {name}: {total}",
        reminderSent: "أُرسل تذكير إلى {name}",
        ticketCreated: "تم إنشاء تذكرة الدعم {id}",
      },
      server: {
        ticketReplied: "ردّ دكان على تذكرتك رقم {number}: {subject}",
        ticketSolved: "تم حل تذكرتك رقم {number}: {subject}",
        ticketClosed: "أُغلقت تذكرتك رقم {number}: {subject}",
        documentApproved: "تمت الموافقة على مستندك «{name}»{note}",
        documentRejected: "لم يُقبل مستندك «{name}»{note}",
        documentOther: "مستندك «{name}»: {status}{note}",
        shopSuspended: "تم إيقاف متجرك{reason}",
        shopReactivated: "عاد متجرك للعمل",
        paymentReceived: "استلم دكان دفعتك بقيمة {amount} د.أ عبر {method}",
        methods: { bank: "تحويل بنكي", cliq: "كليك", cash: "نقدًا", card: "بطاقة" },
        supportViewed: "فتح فريق دعم دكان متجرك لمساعدتك",
        orderPlaced: "طلب جديد رقم {number} من {name}: {total} د.أ{how}",
        orderHow: { cash: "الدفع عند الاستلام", pickup: "الدفع نقدًا عند الاستلام من المتجر", card: "بانتظار الدفع بالبطاقة", cliq: "بانتظار الدفع عبر كليك" },
        shipDelivered: "سلّم شحن دكان الطلب رقم {number}",
        shipFailed: "تعذّر على شحن دكان تسليم الطلب رقم {number}{note}",
        shipCityGone: "لم يعد شحن دكان يستلم الطلبات من {city}. اختر مدينة استلام أخرى في خيارات التوصيل ليتمكّن من استلام طلباتك.",
        payOff: "أوقف دكان طريقة دفع كان متجرك يستخدمها، لذلك لا يستطيع العملاء إتمام الطلب الآن. فعّل طريقة دفع أخرى.",
        twoStepOff: "أوقف فريق دكان التحقق بخطوتين في حسابك. يمكنك تشغيله من جديد من الإعدادات. إذا لم تطلب هذا، فغيّر كلمة المرور الآن.",
        lowStock: "قاربت كمية «{name}» على النفاد: بقي {left}",
        outOfStock: "نفدت كمية «{name}». لن يستطيع العملاء طلبه حتى تضيف كمية جديدة.",
        campaignStopped: "أوقف دكان حملتك «{subject}» أثناء إرسالها. لن تصل إلى العملاء الذين لم تصلهم بعد. تواصل مع الدعم لمعرفة السبب.",
        storeBusy: "وصل متجرك إلى {max} طلب خلال ساعة، لذلك يُطلب من العملاء الجدد المحاولة مرة أخرى بعد قليل.",
        commissionConfirmed: "أكّد دكان دفعة العمولة بقيمة {amount} د.أ",
        commissionRejected: "لم يتمكّن دكان من تأكيد دفعة العمولة{reason}",
        twoStepOffSelf: "أُوقف التحقق بخطوتين في حسابك من الإعدادات. يمكنك تشغيله من جديد من هناك. إذا لم تكن أنت، فغيّر كلمة المرور الآن.",
        statusWords: { approved: "مقبول", rejected: "غير مقبول", waiting: "بالانتظار" },
        sep: ": ",
        announcement: "من دكان",
        dismiss: "إخفاء",
      },
    },
    support: {
      title: "تذاكر الدعم",
      eyebrow: "الدعم",
      h1: ["تذاكر ", "الدعم"],
      today: "اليوم",
      newTicket: "تذكرة جديدة",
      cols: ["التذكرة", "التصنيف", "الحالة", "تاريخ الإنشاء", "إجراءات"],
      categories: ["الطلبات", "المدفوعات", "مشكلة تقنية", "تصميم المتجر", "اقتراحات", "أخرى"],
      statuses: ["مفتوحة", "مغلقة"],
      kinds: { bug: "خطأ", idea: "اقتراح" },
      filters: { all: "الكل", bug: "الأخطاء", idea: "الاقتراحات" },
      filterLabel: "عرض",
      noneOfKind: "لا توجد تذاكر من هذا النوع بعد.",
      subject: "الموضوع",
      subjectPh: "بماذا تحتاج المساعدة؟",
      category: "التصنيف",
      message: "الرسالة",
      messagePh: "اشرح المشكلة بأكبر قدر ممكن من التفاصيل.",
      pictures: "الصور",
      optional: "اختياري",
      picturesHint: "لقطات الشاشة تساعدنا على فهم المشكلة. حتى 5 صور.",
      addPicture: "أضف صورة",
      removePicture: "احذف هذه الصورة",
      picturesFull: "يمكنك إضافة 5 صور كحد أقصى.",
      picturesLoading: "ما زالت الصور قيد التحميل. أرسل مرة أخرى بعد لحظة.",
      picturesCount: "صور",
      send: "إنشاء التذكرة",
      cancel: "إلغاء",
      close: "إغلاق التذكرة",
      reopen: "إعادة فتح",
      empty: "لا توجد تذاكر بعد",
      emptyHint: "افتح تذكرة إذا احتجت مساعدة في متجرك.",
      note: "هذا نموذج أولي: تبقى التذاكر على جهازك ولا تُرسل إلى أحد.",
      errSubject: "أدخل موضوع التذكرة.",
      errMessage: "اشرح مشكلتك في 10 أحرف على الأقل.",
      server: {
        note: "يقرأ فريق دعم دكان كل تذكرة ويرد عليك هنا.",
        cols: ["التذكرة", "التصنيف", "الحالة", "آخر نشاط", "إجراءات"],
        statuses: { open: "مفتوحة", reply: "بانتظار ردّك", solved: "تم الحل", closed: "مغلقة" },
        newReply: "رد جديد",
        view: "فتح",
        loading: "جارٍ تحميل تذاكرك…",
        loadFailed: "تعذّر تحميل تذاكرك. تحقق من الاتصال وحاول مرة أخرى.",
        sendFailed: "تعذّر الإرسال. تحقق من الاتصال وحاول مرة أخرى.",
        saveFailed: "تعذّر الحفظ. تحقق من الاتصال وحاول مرة أخرى.",
        tooMany: "أرسلت كثيرًا في وقت قصير. حاول مرة أخرى بعد قليل.",
        picturesBad: "تعذّر إرسال إحدى الصور. احذفها وحاول مرة أخرى.",
        picturesRoom: "أرسلت صورًا كثيرة إلى الدعم هذا الشهر. أرسل رسالتك دون صور أو بصور أقل.",
        you: "أنت",
        dukkan: "دعم دكان",
        where: "المكان",
        replyLabel: "ردّك",
        replyPh: "اكتب ردّك…",
        sendReply: "إرسال الرد",
        sending: "جارٍ الإرسال…",
        back: "العودة إلى التذاكر",
        closedNote: "هذه التذكرة مغلقة. إرسال رد يعيد فتحها.",
        enlarge: "فتح الصورة",
        retry: "حاول مرة أخرى",
        notFound: "لم نجد هذه التذكرة.",
        system: { closedByYou: "أغلقت هذه التذكرة", reopenedByYou: "أعدت فتح هذه التذكرة", solved: "حدّد دكان هذه التذكرة كمحلولة", closed: "أغلق دكان هذه التذكرة" },
      },
    },
    settings: {
      tab: "إعدادات الحساب",
      group: "عام",
      entries: ["إعدادات الحساب", "تخصيص الإشعارات"],
      back: "العودة إلى الرئيسية",
      save: "حفظ",
      saved: "تم حفظ الإعدادات على هذا الجهاز. هذا نموذج أولي، ولم يُرسل شيء.",
      account: {
        title: "بيانات الحساب",
        name: "الاسم",
        phone: "رقم جوالك",
        email: "البريد الإلكتروني",
        dob: "تاريخ ميلادك",
        gender: "الجنس",
        male: "ذكر",
        female: "أنثى",
        country: "الدولة",
        countries: ["الأردن"],
        city: "المدينة",
        cityPh: "اختر المدينة",
      },
      password: {
        title: "كلمة المرور",
        current: "أدخل كلمة المرور الحالية",
        next: "أدخل كلمة المرور الجديدة",
        confirm: "تأكيد كلمة المرور الجديدة",
        ph: "أدخل كلمة مرورك",
        note: "هذا نموذج أولي: تُفحص كلمات المرور هنا فقط ولا تُخزَّن أبدًا.",
      },
      errors: {
        name: "أدخل اسمك.",
        email: "أدخل بريدًا إلكترونيًا صحيحًا.",
        dob: "لا يمكن أن يكون تاريخ الميلاد في المستقبل.",
        current: "أدخل كلمة المرور الحالية لتغييرها.",
        short: "يجب ألا تقل كلمة المرور الجديدة عن 8 أحرف.",
        mismatch: "كلمتا المرور غير متطابقتين.",
      },
    },
  },
};
