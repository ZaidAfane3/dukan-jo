import { bi, type Bi } from "../site/words";
import type { Kind } from "./storyDraft";

/* The words of the landing page's story (components/story), its sample products and the orders on the map. The products are
   our own demo stores' (public/demo): photos, and their names and prices as in demoData.ts and lammaTheme.ts (the shoes and
   bags are Mada's category photos, which have no product there: they are named here by what they are). */

export type StorySample = { id: string; kind: Kind; image: string; name: Bi; price: number; focus?: string };

/** What he can say he sells, each with a photo of ours. The words become the category's name in his store */
export const KINDS: { id: Kind; name: Bi; image: string; focus?: string }[] = [
  { id: "clothing", name: bi("Clothing", "ملابس"), image: "/demo/lamma/hoodie-peach.jpg" },
  { id: "perfume", name: bi("Perfumes", "عطور"), image: "/demo/perfume/p1.jpg", focus: "50% 45%" },
  { id: "shoes", name: bi("Shoes and bags", "أحذية وحقائب"), image: "/demo/mada/cat-bags.jpg" },
  { id: "accessories", name: bi("Accessories", "إكسسوارات"), image: "/demo/lamma/sunglasses-beach.jpg" },
];

const SAMPLES: StorySample[] = [
  { id: "hoodie", kind: "clothing", image: "/demo/lamma/hoodie-peach.jpg", name: bi("“Peach” hoodie", "هودي «خوخ»"), price: 22 },
  { id: "jacket", kind: "clothing", image: "/demo/lamma/jacket-sky.jpg", name: bi("“Sky” jacket", "جاكيت «سماء»"), price: 27 },
  { id: "skirt", kind: "clothing", image: "/demo/lamma/skirt-pleated.jpg", name: bi("“Coffee” skirt", "تنورة «قهوة»"), price: 18 },
  { id: "tee", kind: "clothing", image: "/demo/lamma/tee-boston.jpg", name: bi("“Boston” tee", "تيشيرت «بوسطن»"), price: 17 },
  { id: "blouse", kind: "clothing", image: "/demo/lamma/blouse-rose.jpg", name: bi("“Rose” blouse", "بلوزة «ورد»"), price: 16 },
  { id: "jeans", kind: "clothing", image: "/demo/lamma/trousers-denim.jpg", name: bi("“Denim” straight", "جينز «أزرق»"), price: 28 },
  { id: "rose", kind: "perfume", image: "/demo/perfume/p1.jpg", name: bi("Rose Garden 50ml", "حديقة الورد 50 مل"), price: 48, focus: "50% 45%" },
  { id: "mist", kind: "perfume", image: "/demo/perfume/p10.jpg", name: bi("Peach Body Mist", "معطّر جسم بالخوخ"), price: 14, focus: "50% 45%" },
  { id: "piano", kind: "perfume", image: "/demo/perfume/p6.jpg", name: bi("Black Piano 50ml", "بلاك بيانو 50 مل"), price: 44, focus: "50% 42%" },
  { id: "noir", kind: "perfume", image: "/demo/perfume/p2.jpg", name: bi("Noir Blanc 30ml", "نوار بلان 30 مل"), price: 29, focus: "50% 32%" },
  { id: "leather", kind: "perfume", image: "/demo/perfume/p4.jpg", name: bi("Golden Leather 100ml", "جولدن ليذر 100 مل"), price: 74, focus: "40% 50%" },
  { id: "handbag", kind: "shoes", image: "/demo/mada/cat-bags.jpg", name: bi("Beige handbag", "حقيبة يد بيج"), price: 32 },
  { id: "shoes", kind: "shoes", image: "/demo/mada/cat-shoes.jpg", name: bi("Lace-up shoes", "حذاء برباط"), price: 28 },
  { id: "bag", kind: "shoes", image: "/demo/mada/sale.jpg", name: bi("Brown leather bag", "حقيبة جلد بنية"), price: 39 },
  { id: "sunglasses", kind: "accessories", image: "/demo/lamma/sunglasses-beach.jpg", name: bi("“Beach” sunglasses", "نظارة «بحر»"), price: 14 },
  { id: "bracelet", kind: "accessories", image: "/demo/lamma/bracelet-wave.jpg", name: bi("“Wave” bracelet", "سوار «موج»"), price: 9 },
  { id: "cap", kind: "accessories", image: "/demo/lamma/cap-mint.jpg", name: bi("“Mint” cap", "كاب «نعناع»"), price: 8 },
];
export const sampleOf = (id: string) => SAMPLES.find((s) => s.id === id);

/** The tray he picks from: photos of what he said he sells (one kind after another in turn), or of everything. The first
    three stand in his store until he picks his own */
export function samplesFor(kinds: Kind[]): StorySample[] {
  const by = (kinds.length ? KINDS.filter((k) => kinds.includes(k.id)) : KINDS).map((k) => SAMPLES.filter((s) => s.kind === k.id));
  return SAMPLES.flatMap((_, i) => by.flatMap((l) => l[i] ?? []));
}

/** The customers on the story's orders: the tour's own made-up names (demoData.ts) */
export const BUYERS: Bi[] = [bi("Lina M.", "لينا م."), bi("Hamza K.", "حمزة ك."), bi("Rana T.", "رنا ط."), bi("Omar S.", "عمر س."), bi("Dina A.", "دينا أ.")];

export const STORY = {
  hero: {
    label: bi("What's your store called?", "ما اسم متجرك؟"),
    ph: bi("Your store's name", "اكتب اسم متجرك"),
    go: bi("Build my store", "ابنِ متجري"),
  },
  /* the store before it has a name */
  yours: bi("Your store", "متجرك"),
  kind: {
    title: bi("What will you sell?", "ماذا ستبيع؟"),
    body: bi("Pick everything that fits. Your store fills up to match.", "اختر كل ما ينطبق، وسيمتلئ متجرك بما يناسبه."),
    group: bi("What you sell", "ما تبيعه"),
    other: bi("Something else?", "شيء آخر؟"),
    ph: bi("Candles, gifts, electronics…", "شموع، هدايا، إلكترونيات…"),
  },
  link: {
    title: bi("Give it an address.", "أعطه عنوانًا."),
    body: bi("One link for your Instagram and WhatsApp. It opens straight into your store.", "رابط واحد تضعه في إنستغرام وواتساب، ويفتح متجرك مباشرة."),
    label: bi("Store link", "رابط المتجر"),
    ph: bi("your-store", "your-store"),
    short: bi("At least 3 letters or numbers.", "ثلاثة أحرف أو أرقام على الأقل."),
    bad: bi("Start and end with a letter or a number, with single dashes only.", "ابدأ وانتهِ بحرف أو رقم، ولا تضع شرطتين متتاليتين."),
    checking: bi("Checking…", "جارٍ التحقق…"),
    free: bi("This link is available.", "هذا الرابط متاح."),
    taken: bi("Another store has this link. Try a different one.", "هذا الرابط لمتجر آخر. جرّب رابطًا غيره."),
  },
  products: {
    title: bi("Put your products on the shelf.", "رتّب منتجاتك على الرفّ."),
    body: bi("Pick up to three from our photos, or add your own. Then set the name and price.", "اختر حتى ثلاثة منتجات من صورنا أو أضف صورتك، ثم اكتب الاسم والسعر."),
    qty: bi("Quantity", "الكمية"),
    qtyPh: bi("No limit", "بلا حد"),
    /* {n}: how many he has */
    left: bi("{n} in stock", "الكمية {n}"),
    page: bi("Your Products page in Bastah", "صفحة المنتجات في بسطة"),
    tray: bi("Products to add", "منتجات تضيفها"),
    own: bi("Your photo", "صورتك"),
    name: bi("Product name", "اسم المنتج"),
    price: bi("Price (JOD)", "السعر (د.أ)"),
    remove: bi("Remove", "إزالة"),
    full: bi("Three is enough for now. You can add as many as you like once your account is ready.", "ثلاثة تكفي الآن. ستضيف ما تشاء بعد إنشاء حسابك."),
    notKept: bi("This browser has no room to keep the photo. Try a smaller one.", "لا تتوفر مساحة في المتصفح لحفظ هذه الصورة. جرّب صورة أصغر."),
  },
  look: {
    title: bi("Make it look like you.", "اجعله يشبهك."),
    body: bi("Choose a colour and write a line about what you sell.", "اختر لونًا، واكتب سطرًا عمّا تبيعه."),
    color: bi("Store colour", "لون المتجر"),
    about: bi("About your store", "عن متجرك"),
    ph: bi("Handpicked pieces, delivered to your door", "قطع مختارة بعناية تصلك حتى باب بيتك"),
  },
  pay: {
    title: bi("Choose how customers pay.", "اختر كيف يدفع عملاؤك."),
    body: bi("Switch on what suits you. You can change it whenever you like.", "شغّل الطرق التي تناسبك، وغيّرها متى شئت."),
    cliq: bi("CliQ", "كليك"),
    card: bi("Card and Apple Pay", "البطاقة وApple Pay"),
    cash: bi("Cash on delivery", "الدفع عند الاستلام"),
    checkout: bi("Pay with", "طريقة الدفع"),
    total: bi("Total", "المجموع"),
    none: bi("Switch on at least one way to pay", "شغّل طريقة دفع واحدة على الأقل"),
  },
  store: {
    shop: bi("Shop now", "تسوّق الآن"),
    empty: bi("Your product here", "منتجك هنا"),
    preview: bi("Preview of your store", "معاينة متجرك"),
  },
  jordan: {
    /* {name}: the store's name */
    live: bi("{name} is live.", "{name} مفتوح الآن."),
    liveBody: bi("Share your link. Customers open it, choose and pay, and you hear about each order at once.", "شارك رابطك. يفتحه عملاؤك ويختارون ويدفعون، ويصلك إشعار بكل طلب في لحظته."),
    badge: bi("Live", "مباشر"),
    board: bi("Orders land in your dashboard.", "الطلبات تصل إلى لوحتك."),
    boardBody: bi("Each one shows who bought, what they paid and how. Move it along until it reaches the customer.", "يظهر في كل طلب من اشترى وكم دفع وكيف، وتنقله من خطوة إلى أخرى حتى يستلمه العميل."),
    boardAlt: bi("The Orders page in Bastah with new orders arriving", "صفحة الطلبات في بسطة والطلبات الجديدة تصل إليها"),
    today: bi("Today", "اليوم"),
    title: bi("Orders from every corner of Jordan.", "طلبات من كل أنحاء الأردن."),
    body: bi("Bastah Ship or your own courier takes each one to the customer's door.", "شحن بسطة أو مندوبك الخاص يوصل كل طلب حتى باب العميل."),
    orders: bi("Orders", "الطلبات"),
    sales: bi("Sales", "المبيعات"),
    note: bi("An illustration of how orders reach you.", "مشهد توضيحي لوصول الطلبات إليك."),
    order: bi("Order from", "طلب جديد من"),
    now: bi("now", "الآن"),
    amman: bi("Amman", "عمّان"),
    zarqa: bi("Zarqa", "الزرقاء"),
    mapAlt: bi("A map of Jordan with orders arriving from Amman to Aqaba", "خريطة الأردن والطلبات تصل من عمّان إلى العقبة"),
  },
  ask: {
    /* {name}: the store's name */
    title: bi("{name} is ready. Keep it.", "{name} جاهز. احتفظ به."),
    titleNoName: bi("Your store is one step away.", "بقيت خطوة واحدة على متجرك."),
    body: bi("Create your account and everything you entered is already there.", "أنشئ حسابك وستجد كل ما أدخلته في انتظارك."),
    bodyEmpty: bi("Create your account and start with your store's name.", "أنشئ حسابك وابدأ باسم متجرك."),
    go: bi("Create my account", "أنشئ حسابي"),
    kept: bi("Comes with you", "ينتقل معك"),
    name: bi("Store name", "اسم المتجر"),
    kind: bi("You sell", "تبيع"),
    link: bi("Link", "الرابط"),
    products: bi("Products", "المنتجات"),
    look: bi("Colour", "اللون"),
    pay: bi("Payment", "الدفع"),
    add: bi("Add", "أضف"),
  },
  /* on the sign-up page */
  signup: {
    title: bi("{name} is waiting for you", "{name} في انتظارك"),
    titleNoName: bi("Your store is waiting for you", "متجرك في انتظارك"),
    body: bi("Everything you entered moves into your account.", "كل ما أدخلته سينتقل إلى حسابك."),
  },
  jod: bi("JOD", "د.أ"),
};
