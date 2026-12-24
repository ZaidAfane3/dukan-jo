import type { Lang } from "./content";
import { arCount, arFew, arManyAt, countNum } from "./arCount";
import type { ProductKind } from "./safeOrder";

/* a count of products as the subject («حُذف منتجان»), and after a word that governs it («حذف منتجين») */
const arProducts = (n: number) => arCount(n, { one: "منتج واحد", two: "منتجان", few: "منتجات", many: "منتجًا" });
const arProductsObject = (n: number) => arCount(n, { one: "منتج واحد", two: "منتجين", few: "منتجات", many: "منتجًا" });

const arPieces = (n: number) => arCount(n, { one: "قطعة واحدة", two: "قطعتان", few: "قطع", many: "قطعة" });

export type FilterKey =
  | "all"
  | "unpriced"
  | "featured"
  | "hidden"
  | "discounted"
  | "soldOut"
  | "forSale"
  | "uncategorized"
  | "shipping"
  | "nearSoldOut"
  | "noDescription"
  | "instagram"
  | "deleted";

export const FILTER_KEYS: FilterKey[] = [
  "all",
  "unpriced",
  "featured",
  "hidden",
  "discounted",
  "soldOut",
  "forSale",
  "uncategorized",
  "shipping",
  "nearSoldOut",
  "noDescription",
  /* the products made from his Instagram posts (owner, 16 Dec 2026): always findable, shown or hidden */
  "instagram",
  "deleted",
];

type Copy = {
  title: string;
  /* the page's heading: the title in two parts (the second in the accent font) and the line under it */
  head1: string;
  head2: string;
  headP: string;
  newProduct: string;
  searchPh: string;
  filters: Record<FilterKey, string>;
  empty: string;
  emptyHint: string;
  noMatch: string;
  /* nothing searched, but the filter picked has no product */
  noneInFilter: string;
  pickOne: string;
  sort: string;
  sorts: string[];
  /* the button that shows the checkboxes */
  select: string;
  selectAll: string;
  refresh: string;
  deleteSelected: string;
  basic: string;
  name: string;
  namePh: string;
  images: string;
  imagesHint: string;
  imagesBad: string;
  /* more photos were picked than fit (6 in all) */
  imagesMax: string;
  focusTitle: string;
  focusNote: string;
  focusCenter: string;
  shapeTall: string;
  shapeSquare: string;
  shapeWide: string;
  addImage: string;
  primary: string;
  removeImage: string;
  price: string;
  sale: string;
  saleHint: string;
  cost: string;
  costHint: string;
  /* the product's own code (SKU), and one for each size and colour */
  sku: string;
  skuHint: string;
  skus: string;
  skusHint: string;
  skuSize: (size: string) => string;
  skuColour: (colour: string) => string;
  /* its sales tax (VAT) rate, asked only of a store registered for sales tax */
  vat: string;
  vatStandard: (rate: string) => string;
  vatHint: string;
  /* a rate the product has that Bastah took off Diwan's list: the form moved it to the standard rate, which its orders use */
  vatGone: (rate: string, standard: string) => string;
  category: string;
  categoryPh: string;
  catHint: string;
  costAbove: string;
  catNewPh: string;
  catAdd: string;
  catNone: string;
  /* more categories picked, or typed, than a product may have */
  catFull: (max: number) => string;
  catRemove: string;
  /* the small grey word after a heading that is not required */
  optional: string;
  brand: string;
  brandPh: string;
  description: string;
  descriptionPh: string;
  notes: string;
  notesPh: string;
  notesHint: string;
  badge: string;
  badgePh: string;
  badgeHint: string;
  visibility: string;
  hidden: string;
  hiddenHint: string;
  /* the small label beside a hidden product in the list */
  hiddenTag: string;
  featured: string;
  featuredHint: string;
  shipping: string;
  shippingHint: string;
  stock: string;
  quantity: string;
  quantityHint: string;
  /* the unit beside a quantity box ("pcs"), and a count of pieces: in the list ("5 pcs"), and a total ("5 pieces") */
  piece: string;
  pcs: (n: number) => string;
  pieces: (n: number) => string;
  alerts: string;
  /* the section's own switch: this product's notifications on or off */
  alertsSwitch: string;
  alertsSwitchHint: string;
  lowAt: string;
  sendBy: string;
  sendByCustomers: string;
  byWhatsapp: string;
  byEmail: string;
  byBoth: string;
  lowAtHint: string;
  restockMin: string;
  save: string;
  /* the note after a save */
  saved: string;
  cancel: string;
  delete: string;
  /* asked before a product goes to Deleted products (one, or several picked) */
  deleteAsk: string;
  deleteYes: string;
  bulkAsk: (n: number) => string;
  errName: string;
  errPrice: string;
  priceZero: string;
  errSale: string;
  errImages: string;
  imagesUploading: string;
  imageBroken: string;
  errQuantity: string;
  unlimited: string;
  unlimitedHint: string;
  unlimitedShort: string;
  /* in the list (and a size row), for a product with none left */
  soldOut: string;
  /* the small labels beside a product's name */
  deletedTag: string;
  featuredTag: string;
  /* the way back to the list on a narrow screen */
  back: string;
  cropBtn: string;
  /* the card preview section */
  peekAsk: string;
  peekTitle: string;
  pageOnly: string;
  addToCart: string;
  otherCategory: string;
  requiredNote: string;
  untitled: string;
  inStock: string;
  noPrice: string;
  edit: string;
  restore: string;
  deletedNote: string;
  deleteForever: string;
  foreverAsk: (n: number) => string;
  /* the links of the store design that stop showing (menu test #5) */
  linksLost: (names: string[], count: number) => string;
  linksAsk: string;
  saveAnyway: string;
  /* the bulk «إخفاء» when the store design links to what it hides */
  hideAsk: (n: number) => string;
  hideAnyway: string;
  foreverYes: string;
  unsavedPhoto: string;
  /* the note at the bottom after a change (UndoToast.tsx), in the mock-up's words */
  undoBin: (n: number) => string;
  undoRestored: (n: number) => string;
  /* the picked hidden products shown on the store at once (owner, 16 Dec 2026: after an Instagram import) */
  showSelected: string;
  /* the picked hidden ones without a price: they stay hidden (a product on show needs a price, as the editor says) */
  noPriceStaysHidden: (n: number) => string;
  undoShown: (n: number) => string;
  hideSelected: string;
  undoHidden: (n: number) => string;
  undoSaved: (name: string) => string;
  undoForever: (n: number) => string;
  undoCat: (category: string) => string;
};

export const productsCopy: Record<Lang, Copy> = {
  en: {
    title: "Products",
    head1: "Your products, ",
    head2: "at a glance",
    headP: "Stock, prices and what shows on the store.",
    newProduct: "New product",
    searchPh: "Search products",
    filters: {
      all: "All products",
      unpriced: "Products without a price",
      featured: "Featured products",
      hidden: "Hidden products",
      discounted: "Discounted products",
      soldOut: "Sold-out products",
      forSale: "Products for sale",
      uncategorized: "Products without a category (shown under Other)",
      shipping: "Products that need shipping",
      nearSoldOut: "Products almost sold out",
      noDescription: "Products without a description",
      instagram: "From Instagram",
      deleted: "Deleted products",
    },
    empty: "No products yet",
    emptyHint: "Add your first product and it will show up in your store.",
    noMatch: "No products match your search",
    noneInFilter: "No products in this filter",
    pickOne: "Select a product to edit it, or add a new one",
    sort: "Sort",
    sorts: ["Newest first", "Name", "Price: low to high", "Price: high to low"],
    select: "Select",
    selectAll: "Select all",
    refresh: "Refresh",
    deleteSelected: "Delete selected",
    basic: "Basic information",
    name: "Product name",
    namePh: "For example: Cotton shirt",
    images: "Product images",
    imagesHint: "PNG, JPG or WebP, up to 50 MB each. They are shrunk and saved with the product, and your store shows the first one.",
    imagesBad: "Some files could not be added. Use PNG, JPG or WebP pictures up to 50 MB.",
    imagesMax: "A product has up to 6 photos: only the first ones that fit were added.",
    focusTitle: "What stays visible",
    focusNote: "Your store crops the picture to fit its shape (tall, square or wide). Tap the part of the main picture that must always show, like the cap or the label. The three small pictures show how it will look.",
    focusCenter: "Back to the center",
    shapeTall: "Tall",
    shapeSquare: "Square",
    shapeWide: "Wide",
    addImage: "Upload a product photo",
    primary: "Main",
    removeImage: "Remove image",
    price: "Price",
    sale: "Discounted price",
    saleHint: "Leave empty if the product has no discount.",
    cost: "Cost price",
    costHint: "Only you see this. It is used to work out your profit.",
    sku: "SKU (product code)",
    skuHint: "Optional. Your own code for this product, for your stock and reports. Letters, numbers and . - _ /, starting with a letter or number",
    skus: "Codes for each size and colour",
    skusHint: "Optional. Leave one empty to use the product's code.",
    skuSize: (size) => `Size ${size}`,
    skuColour: (colour) => `Colour ${colour}`,
    vat: "Sales tax (VAT)",
    vatStandard: (rate) => `Standard (${rate}%)`,
    vatHint: "Your prices include the tax. Each order keeps the rate it was sold at.",
    vatGone: (rate, standard) => `${rate}% is no longer offered: the standard ${standard}% is used`,
    category: "Category",
    categoryPh: "For example: Clothing",
    catHint: "Optional. Pick one or more of your categories, or make a new one. Your store uses them in its menu and filters, and shows products without one under Other. To delete a category a product uses, open Categories.",
    costAbove: "The cost is higher than the price: you lose money on every sale",
    catNewPh: "e.g. Men, Women, Boys, Girls",
    catAdd: "Add",
    catNone: "No categories yet. Add your first one below.",
    catFull: (max) => `Up to ${max} categories for a product. Unpick one to add another.`,
    catRemove: "Remove this category",
    optional: "(optional)",
    brand: "Brand",
    brandPh: "Brand name",
    description: "Product description",
    descriptionPh: "Write the details your customers need",
    notes: "Description",
    notesPh: "e.g. cotton · soft · light",
    notesHint: "A short description. It shows on the product page, and on the product card only when “Short line under the name” is on in your store design.",
    badge: "Label on the picture",
    badgePh: "e.g. New",
    badgeHint: "A small label on the card, like New or Best seller.",
    visibility: "Visibility and options",
    hidden: "Hide product from the store",
    hiddenHint: "Customers cannot see or buy a hidden product.",
    hiddenTag: "Hidden",
    featured: "Feature this product",
    featuredHint: "Featured products are highlighted on your store.",
    shipping: "Needs shipping",
    shippingHint: "Turn off for digital products and services.",
    stock: "Quantity",
    quantity: "Available quantity",
    quantityHint: "The number of pieces you have in stock. It goes down by itself with every order from your store.",
    piece: "pcs",
    pcs: (n) => (n === 1 ? "1 piece" : `${countNum(n)} pcs`),
    pieces: (n) => (n === 1 ? "1 piece" : `${countNum(n)} pieces`),
    alerts: "Alerts",
    alertsSwitch: "Notifications for this product",
    alertsSwitchHint: "Turn them off if you don't want notifications about this product.",
    lowAt: "Warn me when the quantity reaches",
    sendBy: "How the warning reaches you",
    sendByCustomers: "How customers are told",
    byWhatsapp: "WhatsApp",
    byEmail: "Email",
    byBoth: "Both",
    lowAtHint: "You get a notification before the product runs out.",
    restockMin: "Notify subscribed customers when quantity is above",
    save: "Save",
    saved: "Saved",
    cancel: "Cancel",
    delete: "Delete product",
    deleteAsk: "Delete this product? You can restore it from Deleted products.",
    deleteYes: "Yes, delete",
    bulkAsk: (n) => `Delete ${countNum(n)} products? You can restore them from Deleted products.`,
    errName: "Enter the product name",
    errPrice: "Enter a price from 0 to 1,000,000 JOD",
    priceZero: "The price is zero. Is this product free?",
    errSale: "The discounted price must be lower than the price",
    errImages: "Add at least one product photo. Customers need to see what they are buying.",
    imagesUploading: "Wait for the photo to finish uploading, then save.",
    imageBroken: "This photo could not be loaded. Remove it and upload it again.",
    errQuantity: "Enter how many you have (up to 999), or choose Unlimited quantity.",
    unlimited: "Unlimited quantity",
    unlimitedHint: "For products you can always make or order again. They never sell out in your store.",
    unlimitedShort: "Unlimited",
    soldOut: "Sold out",
    deletedTag: "Deleted",
    featuredTag: "Featured",
    back: "Products",
    cropBtn: "Crop picture",
    peekAsk: "How does it look in the store?",
    peekTitle: "This is how it shows on the product card",
    pageOnly: "It shows on the product page, and on the product card only when “Short line under the name” is on in your store design.",
    addToCart: "Add to cart",
    otherCategory: "Other",
    requiredNote: "Fields with * must be filled",
    untitled: "Untitled product",
    inStock: "in stock",
    noPrice: "No price",
    edit: "Edit product",
    restore: "Restore product",
    deletedNote: "This product is deleted. Restore it to bring it back with all its details.",
    deleteForever: "Delete permanently",
    foreverAsk: (n) => (n === 1 ? "Delete this product for good? It cannot be restored." : `Delete ${countNum(n)} products for good? They cannot be restored.`),
    linksLost: (names, count) => `Your store design links here${names.length ? `: ${names.map((x) => `“${x}”`).join(", ")}` : ""}${count > names.length ? (names.length ? ` and ${count - names.length} more` : ` (${count === 1 ? "1 link" : `${count} links`})`) : ""}. Customers won't see ${count === 1 ? "that link" : "those links"} in the menus any more, and buttons will show all the products. Change them in the store designer.`,
    linksAsk: "Save this product?",
    saveAnyway: "Save anyway",
    hideAsk: (n) => (n === 1 ? "Hide this product?" : `Hide ${countNum(n)} products?`),
    hideAnyway: "Hide anyway",
    foreverYes: "Yes, delete for good",
    unsavedPhoto: "Photos are not saved with the product in this prototype",
    undoBin: (n) => (n === 1 ? "Product deleted" : `${countNum(n)} products deleted`),
    undoRestored: (n) => (n === 1 ? "Product restored" : `${countNum(n)} products restored`),
    showSelected: "Show",
    noPriceStaysHidden: (n) => (n === 1 ? "1 without a price stays hidden" : `${countNum(n)} without a price stay hidden`),
    hideSelected: "Hide",
    undoHidden: (n) => (n === 1 ? "Product hidden from your store" : `${countNum(n)} products hidden from your store`),
    undoShown: (n) => (n === 1 ? "Product shown on your store" : `${countNum(n)} products shown on your store`),
    /* PARITY: the shared toast shows the name on its own line under «Saved»; until then it follows the title */
    undoSaved: (name) => `Saved · ${name}`,
    undoForever: (n) => (n === 1 ? "Product deleted for good" : `${countNum(n)} products deleted for good`),
    undoCat: (c) => `Category “${c}” removed`,
  },
  ar: {
    title: "المنتجات",
    head1: "منتجاتك، ",
    head2: "بنظرة واحدة",
    headP: "المخزون، الأسعار، والظهور في المتجر.",
    newProduct: "منتج جديد",
    searchPh: "ابحث في المنتجات",
    filters: {
      all: "كل المنتجات",
      unpriced: "منتجات غير مسعرة",
      featured: "منتجات مثبتة",
      hidden: "منتجات مخفية",
      discounted: "منتجات مخفضة",
      soldOut: "منتجات نفدت",
      forSale: "منتجات للبيع",
      uncategorized: "منتجات بلا تصنيف (تظهر تحت أخرى)",
      shipping: "منتجات تتطلب شحنًا",
      nearSoldOut: "منتجات قاربت على النفاد",
      noDescription: "منتجات بدون وصف",
      instagram: "من إنستغرام",
      deleted: "منتجات محذوفة",
    },
    empty: "لا توجد منتجات بعد",
    emptyHint: "أضف أول منتج لك وسيظهر في متجرك.",
    noMatch: "لا توجد منتجات مطابقة لبحثك",
    noneInFilter: "لا توجد منتجات في هذا الفلتر",
    pickOne: "اختر منتجًا لتعديله، أو أضف منتجًا جديدًا",
    sort: "ترتيب",
    sorts: ["الأحدث أولًا", "الاسم", "السعر: من الأقل", "السعر: من الأعلى"],
    select: "تحديد",
    selectAll: "تحديد الكل",
    refresh: "تحديث",
    deleteSelected: "حذف المحدد",
    basic: "المعلومات الأساسية",
    name: "اسم المنتج",
    namePh: "مثال: قميص قطني",
    images: "صور المنتج",
    imagesHint: "PNG أو JPG أو WebP، حتى 50 ميجابايت للصورة. تُصغَّر وتُحفظ مع المنتج، ويعرض متجرك الصورة الأولى.",
    imagesBad: "تعذّرت إضافة بعض الملفات. استخدم صور PNG أو JPG أو WebP حتى 50 ميجابايت.",
    imagesMax: "للمنتج 6 صور على الأكثر: أُضيفت الصور الأولى التي تتسع فقط.",
    focusTitle: "الجزء الظاهر من الصورة",
    focusNote: "يقصّ متجرك الصورة لتناسب شكلها (طولية أو مربعة أو عريضة). اضغط على الجزء الذي يجب أن يظهر دائمًا من الصورة الرئيسية، مثل الغطاء أو الملصق. تظهر الصور الصغيرة الثلاث شكلها النهائي.",
    focusCenter: "العودة إلى المنتصف",
    shapeTall: "طولية",
    shapeSquare: "مربعة",
    shapeWide: "عريضة",
    addImage: "ارفع صورة المنتج",
    primary: "الأساسية",
    removeImage: "إزالة الصورة",
    price: "السعر",
    sale: "السعر بعد الخصم",
    saleHint: "اتركه فارغًا إن لم يكن للمنتج خصم.",
    cost: "سعر التكلفة",
    costHint: "يظهر لك وحدك، ويُستخدم لحساب أرباحك.",
    sku: "رمز المنتج (SKU)",
    skuHint: "اختياري. رمزك الخاص لهذا المنتج، لمخزونك وتقاريرك. أحرف إنجليزية وأرقام و . - _ /، ويبدأ بحرف أو رقم",
    skus: "رموز المقاسات والألوان",
    skusHint: "اختياري. اترك أيًّا منها فارغًا ليُستخدم رمز المنتج.",
    skuSize: (size) => `المقاس ${size}`,
    skuColour: (colour) => `اللون ${colour}`,
    vat: "ضريبة المبيعات",
    vatStandard: (rate) => `الأساسية (${rate}%)`,
    vatHint: "أسعارك شاملة الضريبة. يحفظ كل طلب النسبة التي بيع بها.",
    vatGone: (rate, standard) => `نسبة ${rate}% لم تعد متاحة، تُستخدم النسبة الأساسية ${standard}%`,
    category: "التصنيف",
    categoryPh: "مثال: ملابس",
    catHint: "اختياري. اختر تصنيفًا أو أكثر من تصنيفاتك، أو أنشئ تصنيفًا جديدًا. يستخدمها متجرك في القائمة والفلاتر، ويعرض المنتجات التي بلا تصنيف تحت «أخرى». لحذف تصنيف يستخدمه منتج، افتح «التصنيفات».",
    costAbove: "سعر التكلفة أعلى من سعر البيع، ستخسر في كل بيعة",
    catNewPh: "مثال: رجالي، نسائي، أولاد، بنات",
    catAdd: "إضافة",
    catNone: "لا توجد تصنيفات بعد. أضف أول تصنيف بالأسفل.",
    catFull: (max) => `حتى ${arCount(max, { one: "تصنيف واحد", two: "تصنيفين", few: "تصنيفات", many: "تصنيفًا" })} للمنتج. أزل واحدًا لتضيف غيره.`,
    catRemove: "حذف هذا التصنيف",
    optional: "(اختياري)",
    brand: "العلامة التجارية",
    brandPh: "اسم العلامة التجارية",
    description: "وصف المنتج",
    descriptionPh: "اكتب التفاصيل التي يحتاجها عملاؤك",
    notes: "الوصف",
    notesPh: "مثال: قطن · ناعم · خفيف",
    notesHint: "وصف قصير يظهر في صفحة المنتج، ولا يظهر على بطاقة المنتج إلا عند تشغيل «سطر قصير تحت الاسم» في تصميم المتجر.",
    badge: "شارة على الصورة",
    badgePh: "مثال: جديد",
    badgeHint: "شارة صغيرة على البطاقة، مثل جديد أو الأكثر مبيعًا.",
    visibility: "الظهور والخيارات",
    hidden: "إخفاء المنتج من المتجر",
    hiddenHint: "لا يستطيع العملاء رؤية المنتج المخفي أو شراءه.",
    hiddenTag: "مخفي",
    featured: "تثبيت المنتج",
    featuredHint: "تُبرز المنتجات المثبتة في متجرك.",
    shipping: "يتطلب شحنًا",
    shippingHint: "أوقفه للمنتجات الرقمية والخدمات.",
    stock: "الكميات",
    quantity: "الكمية المتوفرة",
    quantityHint: "عدد القطع الموجودة لديك في المخزون. تنقص تلقائيًا مع كل طلب من متجرك.",
    piece: "قطعة",
    pcs: (n) => arPieces(n),
    pieces: (n) => arPieces(n),
    alerts: "الإشعارات",
    alertsSwitch: "إشعارات هذا المنتج",
    alertsSwitchHint: "أوقفها إن كنت لا تريد إشعارات عن هذا المنتج.",
    lowAt: "نبهني عند وصول كمية المنتج إلى",
    sendBy: "كيف يصلك التنبيه",
    sendByCustomers: "كيف يصل الإشعار للعملاء",
    byWhatsapp: "واتساب",
    byEmail: "البريد الإلكتروني",
    byBoth: "الاثنان",
    lowAtHint: "سيصلك إشعار قبل نفاد كمية المنتج.",
    restockMin: "إشعار العملاء المشتركين عند توفر كمية أكبر من",
    save: "حفظ",
    saved: "تم الحفظ",
    cancel: "إلغاء",
    delete: "حذف المنتج",
    deleteAsk: "هل تريد حذف هذا المنتج؟ يمكنك استعادته من المنتجات المحذوفة.",
    deleteYes: "نعم، احذف",
    bulkAsk: (n) => `هل تريد حذف ${arProductsObject(n)}؟ يمكنك ${n === 2 ? "استعادتهما" : "استعادتها"} من المنتجات المحذوفة.`,
    errName: "أدخل اسم المنتج",
    errPrice: "أدخل سعرًا من 0 إلى 1,000,000 دينار",
    priceZero: "السعر صفر، هل المنتج مجاني؟",
    errSale: "يجب أن يكون السعر بعد الخصم أقل من السعر",
    errImages: "أضف صورة واحدة للمنتج على الأقل، ليرى العملاء ما يشترونه.",
    imagesUploading: "انتظر حتى ينتهي رفع الصورة، ثم احفظ.",
    imageBroken: "تعذّر تحميل هذه الصورة. احذفها وارفعها من جديد.",
    errQuantity: "أدخل الكمية المتوفرة لديك (حتى 999)، أو اختر «كمية غير محدودة».",
    unlimited: "كمية غير محدودة",
    unlimitedHint: "للمنتجات التي يمكنك دائمًا صنعها أو طلبها من جديد. لا تنفد أبدًا في متجرك.",
    unlimitedShort: "غير محدود",
    soldOut: "نفد",
    deletedTag: "محذوف",
    featuredTag: "مثبت",
    back: "المنتجات",
    cropBtn: "قصّ الصورة",
    peekAsk: "كيف يظهر في المتجر؟",
    peekTitle: "هكذا يظهر على بطاقة المنتج",
    pageOnly: "يظهر في صفحة المنتج، ولا يظهر على بطاقة المنتج إلا عند تشغيل «سطر قصير تحت الاسم» في تصميم المتجر.",
    addToCart: "أضف إلى السلة",
    otherCategory: "أخرى",
    requiredNote: "الحقول التي عليها * مطلوبة",
    untitled: "منتج بدون اسم",
    inStock: "متوفر",
    noPrice: "بدون سعر",
    edit: "تعديل المنتج",
    restore: "استعادة المنتج",
    deletedNote: "هذا المنتج محذوف. استعده ليعود بكل تفاصيله.",
    deleteForever: "حذف نهائي",
    foreverAsk: (n) => (n === 1 ? "هل تريد حذف المنتج نهائيًا؟ لا يمكن استعادته بعد ذلك." : `هل تريد حذف ${arProductsObject(n)} نهائيًا؟ لا يمكن ${n === 2 ? "استعادتهما" : "استعادتها"} بعد ذلك.`),
    linksLost: (names, count) => `تصميم متجرك فيه روابط إلى هنا${names.length ? `: ${names.map((x) => `«${x}»`).join("، ")}` : ""}${count > names.length ? (names.length ? ` و${count - names.length} غيرها` : ` (${arCount(count, { one: "رابط واحد", two: "رابطان", few: "روابط", many: "رابطًا" })})`) : ""}. لن يرى العملاء ${count === 1 ? "هذا الرابط" : "هذه الروابط"} في القوائم بعد الآن، وستعرض الأزرار كل المنتجات. غيّرها من مصمّم المتجر.`,
    linksAsk: "هل تريد حفظ هذا المنتج؟",
    saveAnyway: "احفظ على أي حال",
    hideAsk: (n) => (n === 1 ? "هل تريد إخفاء هذا المنتج؟" : `هل تريد إخفاء ${arProductsObject(n)}؟`),
    hideAnyway: "أخفِ على أي حال",
    foreverYes: "نعم، احذف نهائيًا",
    unsavedPhoto: "لا تُحفظ الصور مع المنتج في هذه النسخة التجريبية",
    undoBin: (n) => (n === 1 ? "حُذف المنتج" : `${arFew(n) ? "حُذفت" : "حُذف"} ${arProducts(n)}`),
    undoRestored: (n) => (n === 1 ? "تمت استعادة المنتج" : `${arFew(n) ? "استُعيدت" : "استُعيد"} ${arProducts(n)}`),
    showSelected: "إظهار",
    noPriceStaysHidden: (n) => (n === 1 ? "منتج بلا سعر يبقى مخفيًا" : n === 2 ? "منتجان بلا سعر يبقيان مخفيين" : arFew(n) ? `${countNum(n)} منتجات بلا سعر تبقى مخفية` : `${countNum(n)} ${arManyAt(n, "منتجًا")} بلا سعر يبقى مخفيًا`),
    hideSelected: "إخفاء",
    undoHidden: (n) => (n === 1 ? "أُخفي المنتج من متجرك" : n === 2 ? "أُخفي منتجان من متجرك" : arFew(n) ? `أُخفيت ${countNum(n)} منتجات من متجرك` : `أُخفي ${countNum(n)} ${arManyAt(n, "منتجًا")} من متجرك`),
    undoShown: (n) => (n === 1 ? "ظهر المنتج في متجرك" : n === 2 ? "ظهر منتجان في متجرك" : arFew(n) ? `ظهرت ${countNum(n)} منتجات في متجرك` : `ظهر ${countNum(n)} ${arManyAt(n, "منتجًا")} في متجرك`),
    undoSaved: (name) => `تم الحفظ · ${name}`,
    undoForever: (n) => (n === 1 ? "حُذف المنتج نهائيًا" : `${arFew(n) ? "حُذفت" : "حُذف"} ${arProducts(n)} نهائيًا`),
    undoCat: (c) => `حُذف التصنيف «${c}»`,
  },
};

/* What kind of product it is, and the sizes of clothing and shoes: the product form (Products.tsx) and the setup's
   first product (Onboarding.tsx) both read these, so the two always offer the same kinds with the same words */
export const kindWords: Record<Lang, { kind: string; kindHint: string; names: Record<ProductKind, string>; about: Record<ProductKind, string>; chart: string; optional: string; chartHint: string; chartUpload: string; chartBusy: string; chartChange: string; chartRemove: string; chartBad: string; sizes: string; sizesHint: string; quick: string; addSize: string; sizeName: string; sizeQty: string; removeSize: string; total: string; errSizes: string; errSizesTwice: (name: string) => string; shipOff: (k: string) => string; sizesOff: (k: string) => string; stockTotal: string; stockBySize: { before: string; link: string; after: string } }> = {
  ar: {
    kind: "نوع المنتج",
    kindHint: "يحدد ما يحتاجه المنتج: المقاسات والشحن والكمية.",
    names: { standard: "منتج عادي", clothing: "ملابس", shoes: "أحذية", digital: "منتج رقمي", service: "خدمة" },
    about: {
      standard: "كمية واحدة للمنتج، مثل العطور والإكسسوارات والأجهزة.",
      clothing: "مقاسات مثل S وM وL، ولكل مقاس كميته.",
      shoes: "مقاسات بالأرقام مثل 40 و41، ولكل مقاس كميته.",
      digital: "أكواد وبطاقات هدايا واشتراكات، تصل للعميل بلا شحن.",
      service: "حجوزات وتصميم وتعليم وغيرها، بلا شحن ولا مقاسات.",
    },
    chart: "جدول المقاسات",
    optional: "(اختياري)",
    chartHint: "صورة لجدول مقاساتك، يفتحها العميل من صفحة المنتج بجانب المقاسات.",
    chartUpload: "ارفع صورة الجدول",
    chartBusy: "جارٍ الرفع…",
    chartChange: "تغيير",
    chartRemove: "حذف",
    chartBad: "هذا الملف ليس صورة أو أكبر من 50 ميجابايت. استخدم PNG أو JPG أو WebP.",
    sizes: "المقاسات",
    sizesHint: "أضف المقاسات المتوفرة وكمية كل مقاس. المقاس الذي كميته صفر يظهر للعميل «نفد».",
    quick: "إضافة سريعة:",
    addSize: "+ مقاس آخر",
    sizeName: "المقاس",
    sizeQty: "الكمية",
    removeSize: "حذف المقاس",
    total: "مجموع الكمية",
    errSizes: "أضف مقاسًا واحدًا على الأقل واكتب اسمه.",
    errSizesTwice: (name) => `المقاس "${name}" مكتوب مرتين (الأحرف الكبيرة والمسافات لا تجعله مقاسًا آخر). اكتب لكل مقاس اسمًا مختلفًا، أو اجمع قطعهما في مقاس واحد.`,
    shipOff: (k) => `غير متاح لأن نوع المنتج «${k}» لا يُشحن.`,
    /* sizes and the single quantity: the section that does not apply says why, in place */
    sizesOff: (k) => `غير متاح لأن نوع المنتج «${k}». المقاسات للملابس والأحذية فقط.`,
    /* the quantity box of a product with sizes: the total of its sizes, and where each size's quantity is set (owner,
       15 Dec: «غير متاح … · 65 قطعة» read as a contradiction) */
    stockTotal: "المجموع:",
    stockBySize: { before: "تُحدَّد كمية كل مقاس في «", link: "المقاسات", after: "»." },
  },
  en: {
    kind: "Product type",
    kindHint: "Decides what the product needs: sizes, shipping and quantity.",
    names: { standard: "Regular product", clothing: "Clothing", shoes: "Shoes", digital: "Digital product", service: "Service" },
    about: {
      standard: "One quantity for the product, like perfumes, accessories and devices.",
      clothing: "Sizes like S, M and L, each with its own quantity.",
      shoes: "Number sizes like 40 and 41, each with its own quantity.",
      digital: "Codes, gift cards and subscriptions, delivered without shipping.",
      service: "Bookings, design, lessons and more, with no shipping or sizes.",
    },
    chart: "Size chart",
    optional: "(optional)",
    chartHint: "A picture of your size chart. Customers open it from the product page, beside the sizes.",
    chartUpload: "Upload the chart picture",
    chartBusy: "Uploading…",
    chartChange: "Change",
    chartRemove: "Remove",
    chartBad: "This file is not a picture, or it is bigger than 50 MB. Use PNG, JPG or WebP.",
    sizes: "Sizes",
    sizesHint: "Add the sizes you have and how many of each. A size with 0 shows to customers as sold out.",
    quick: "Quick add:",
    addSize: "+ Another size",
    sizeName: "Size",
    sizeQty: "Quantity",
    removeSize: "Remove size",
    total: "Total quantity",
    errSizes: "Add at least one size and write its name.",
    errSizesTwice: (name) => `The size "${name}" is there twice (capitals and spaces don't make it another size). Give each size its own name, or put their pieces in one size.`,
    shipOff: (k) => `Not available because a “${k}” is not shipped.`,
    sizesOff: (k) => `Not available because the product type is “${k}”. Sizes are for clothing and shoes only.`,
    stockTotal: "Total:",
    stockBySize: { before: "The quantity of each size is set in “", link: "Sizes", after: "”." },
  },
};
/* the usual sizes, one press each */
export const sizePresets: Partial<Record<ProductKind, string[]>> = {
  /* smallest first, the order the sizes are listed in (owner, 17 Dec 2026: sizeOrder) */
  clothing: ["XS", "S", "M", "L", "XL", "XXL", "3XL"],
  shoes: ["36", "37", "38", "39", "40", "41", "42", "43", "44", "45", "46"],
};
