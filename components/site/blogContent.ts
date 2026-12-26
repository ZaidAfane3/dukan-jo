import { BLOG_SLUGS, blogTitle, type BlogSlug } from "./sitePages";
import { bi, type Bi } from "./words";

/* The words of the blog (/blog and /blog/<slug>, components/site/blog.tsx), in both languages. Plain data, so the pages'
   server files read the titles and descriptions for their metadata.

   A post's text is plain text in the format of Bastah's pages for merchants (components/bastahPages.tsx): a blank line
   starts a paragraph, "## " a heading, "- " a list, [words](/path) a link. A link to a page of the site is written with
   its Arabic address: on the English page it leads to the /en twin.

   To add a post: its slug and title in sitePages.ts (BLOG_SLUGS), its words here, its cover in public/landing/blog
   (<slug>-640.webp and <slug>-1280.webp at 16:10, <slug>-share.jpg at 1200 x 630, and its line in credits.txt). */

export type BlogPost = {
  slug: string;
  title: Bi;
  /** the small label: what the post is about */
  topic: Bi;
  /** one or two lines: the card, the line under the title, and what search engines show */
  summary: Bi;
  body: Bi;
  /** the day it was published (YYYY-MM-DD) */
  date: string;
  /** what the cover shows, for readers who can't see it */
  coverAlt: Bi;
};
/** A post as the lists show it, without its text */
export type BlogCard = Omit<BlogPost, "body"> & { minutes: Bi };

export const BLOG_META = {
  title: bi("Blog", "المدونة"),
  description: bi(
    "Practical articles from Bastah for merchants in Jordan: preparing for the seasons, getting paid, and growing an online store.",
    "مقالات عملية من بسطة للتجّار في الأردن: الاستعداد للمواسم، واستلام المدفوعات، وتنمية متجرك الإلكتروني.",
  ),
};

export const BLOG_WORDS = {
  headline: { before: bi("Ideas that help you", "أفكار تساعدك على أن"), highlight: bi("sell more", "تبيع أكثر"), after: bi(".", ".") },
  lead: bi("Short, practical articles for merchants in Jordan.", "مقالات قصيرة وعملية للتجّار في الأردن."),
  read: bi("Read the article", "اقرأ المقال"),
  more: bi("Read next", "اقرأ أيضًا"),
};

const POSTS: Record<BlogSlug, Omit<BlogPost, "slug" | "title">> = {
  "ramadan-store-checklist": {
    topic: bi("Seasons", "المواسم"),
    date: "2026-12-24",
    coverAlt: bi("Clothes hanging on a rail in a shop", "ملابس معلّقة على حامل في متجر"),
    summary: bi(
      "Ramadan 2027 is expected to start around 8 February. What to prepare in your store before it, during it, and before Eid.",
      "يُتوقع أن يبدأ رمضان 2027 قرابة 8 شباط. ما الذي تجهّزه في متجرك قبله وخلاله وقبل العيد؟",
    ),
    body: bi(
      `Ramadan 2027 is expected to start around 8 February, and Eid al-Fitr around 9 or 10 March. The exact days depend on the moon sighting. Start preparing a few weeks early, so that when the season comes you are busy with orders and not with setting things up.

## Four weeks before: products and stock

- Choose the products you want people to see first: gifts, clothes for Eid, home and table items, or your best sellers.
- Check the stock of each one, and order early from your suppliers. Their season is busy too.
- Take clear photos in daylight. One good photo is better than five dark ones.
- Think about bundles, such as a ready gift box. They save the customer time and raise the value of the order.

## Two weeks before: your store

- Change the main picture and the first words of your store to suit the season. In the [store designer](/solutions/store-design) you click the part you want and edit it.
- Make a category for Ramadan or for Eid, so customers find everything in one place.
- Write your delivery days and your return rules clearly. These are the first questions customers ask.
- Place an order in your own store from your phone, as a customer would, and fix whatever slows you down.

## During Ramadan: timing

- People's day changes. Try posting after iftar and late in the evening, then look at your own reports and keep the times that work.
- Prepare one simple offer with a clear end date, such as a [coupon or a free delivery offer](/solutions/marketing). A simple offer is easier to understand than many small ones.
- Answer messages quickly, and tell customers the hours when you reply.

## Before Eid: the last delivery day

This is the most important date of the season. Ask your courier for the last day an order can arrive before Eid, then take off a day or two to be safe, and write that date at the top of your store.

After that date, keep selling, but say clearly that the order will arrive after Eid. A customer who knows this from the start stays happy. A customer who finds out on the eve of Eid does not come back.

## After Eid

Look at what sold, what ran out and what customers asked for that you did not have. Write it down while it is fresh. It is your plan for the next season.

If you do not have a store yet, there is still time to open one before Ramadan. [Try the demo](/demo) first, then [create your store](/signup).`,
      `يُتوقع أن يبدأ رمضان 2027 قرابة 8 شباط، وأن يكون عيد الفطر قرابة 9 أو 10 آذار، ويبقى الموعد الدقيق مرتبطًا برؤية الهلال. ابدأ التحضير قبل ذلك بأسابيع، حتى يأتي الموسم وأنت منشغل بالطلبات لا بالتجهيز.

## قبل أربعة أسابيع: المنتجات والمخزون

- اختر المنتجات التي تريد أن يراها الناس أولًا: الهدايا، أو ملابس العيد، أو مستلزمات البيت والسفرة، أو الأكثر مبيعًا لديك.
- راجع مخزون كل منتج، واطلب من المورّدين مبكرًا، فموسمهم مزدحم أيضًا.
- التقط صورًا واضحة في ضوء النهار. صورة واحدة جيدة أفضل من خمس صور معتمة.
- فكّر في المجموعات الجاهزة، مثل صندوق هدية. توفّر على العميل وقته وترفع قيمة الطلب.

## قبل أسبوعين: متجرك

- غيّر الصورة الرئيسية وأول ما يُقرأ في متجرك ليناسب الموسم. في [مصمم المتجر](/solutions/store-design) تضغط على الجزء الذي تريده وتعدّله.
- أنشئ تصنيفًا لرمضان أو للعيد، ليجد العميل كل شيء في مكان واحد.
- اكتب أيام التوصيل وشروط الإرجاع بوضوح، فهي أول ما يسأل عنه العملاء.
- اطلب من متجرك بنفسك عبر جوالك كما يفعل العميل، وأصلح كل ما يبطئك.

## خلال رمضان: التوقيت

- يتغيّر يوم الناس في رمضان. جرّب النشر بعد الإفطار وفي آخر المساء، ثم راجع تقارير متجرك وثبّت الأوقات التي تنجح معك.
- جهّز عرضًا واحدًا بسيطًا له تاريخ انتهاء واضح، مثل [كوبون خصم أو عرض توصيل مجاني](/solutions/marketing). العرض البسيط أسهل فهمًا من عروض صغيرة كثيرة.
- ردّ على الرسائل بسرعة، وأخبر عملاءك بالساعات التي تردّ فيها.

## قبل العيد: آخر يوم للتوصيل

هذا أهم تاريخ في الموسم. اسأل شركة التوصيل عن آخر يوم يصل فيه الطلب قبل العيد، ثم اترك يومًا أو يومين احتياطًا، واكتب هذا التاريخ في أعلى متجرك.

بعد هذا التاريخ واصل البيع، لكن قل بوضوح إن الطلب سيصل بعد العيد. العميل الذي يعرف ذلك من البداية يبقى راضيًا، أما من يكتشفه ليلة العيد فلن يعود.

## بعد العيد

راجع ما بِيع، وما نفد، وما سأل عنه العملاء ولم يكن لديك. دوّنه وهو حاضر في ذهنك، فهو خطتك للموسم القادم.

إن لم يكن لديك متجر بعد، فما زال أمامك وقت لتفتحه قبل رمضان. [جرّب المنصة](/demo) أولًا، ثم [أنشئ متجرك](/signup).`,
    ),
  },
  "instagram-to-online-store": {
    topic: bi("Getting started", "البداية"),
    date: "2026-12-24",
    coverAlt: bi("Folded trousers beside a pair of glasses, photographed from above", "بنطال مطوي بجانب نظارة، مصوّر من الأعلى"),
    summary: bi(
      "You sell on Instagram and the messages keep growing. When a store of your own helps, and how to move without losing customers.",
      "تبيع على إنستغرام والرسائل تزداد كل يوم؟ متى يفيدك متجر خاص بك، وكيف تنتقل دون أن تخسر عملاءك.",
    ),
    body: bi(
      `Instagram is a great place to be discovered. It is a harder place to run a shop: prices are asked for in messages, sizes are written by hand, and orders get lost between chats. You do not have to choose one of them. Keep Instagram to reach people, and let your store take the orders.

## Signs that you need a store

- You answer the same questions every day: how much is it, is there a medium, do you deliver to Irbid?
- You have forgotten an order, or sent the wrong size, because it was in an old chat.
- Customers write to you at night and buy from someone else before you wake up.
- You do not know for sure what sold best last month.

## What changes with a store

The price, the sizes and what is in stock are written on the product, so the customer decides without waiting for you. The order arrives complete, with the name, the number and the address, and all your orders are in one place.

You also have an address of your own that you can put anywhere: on your profile, on your bags, and in every message.

## How to move, step by step

- Start small. Add your ten best sellers and not everything you have. You can add the rest later.
- Reuse what you have. Your best Instagram photos and the words customers liked are ready for the product page.
- Write the answers once. Take the questions you get most in messages and answer them in the product description.
- Choose how you deliver and how you get paid. Our article on [CliQ and cash on delivery](/blog/cliq-or-cash-on-delivery) can help.
- Order from yourself. Place a test order from your phone before you tell anyone.

## Bring your customers with you

- Put the store link in your profile, and say in your stories what people will find there.
- When someone asks for a price, answer them, and add the link of the product itself. After a few times, many will go to the store directly.
- Give a small coupon for the first order from the store.
- Keep answering messages. Some people prefer to talk first, and that is fine.

## How long does it take?

On Bastah the setup takes you through six steps: your store's name and logo, your customer service number, your link, your first product, delivery and payment, and the design. You need no technical experience. [Try the demo](/demo) to see how it looks, then [create your store](/signup).`,
      `إنستغرام مكان رائع ليكتشفك الناس، لكنه مكان متعب لإدارة متجر: السعر يُطلب في الرسائل، والمقاسات تُكتب يدويًا، والطلبات تضيع بين المحادثات. لست مضطرًا إلى الاختيار بينهما. أبقِ إنستغرام ليصل إليك الناس، ودع متجرك يستقبل الطلبات.

## علامات تقول إنك تحتاج إلى متجر

- تجيب عن الأسئلة نفسها كل يوم: كم السعر؟ هل يوجد مقاس وسط؟ هل توصّلون إلى إربد؟
- نسيت طلبًا، أو أرسلت مقاسًا خاطئًا، لأنه كان في محادثة قديمة.
- يكتب لك عملاء في الليل ويشترون من غيرك قبل أن تستيقظ.
- لا تعرف بالضبط ما أكثر منتج بعته الشهر الماضي.

## ما الذي يتغيّر مع المتجر؟

السعر والمقاسات والمتوفر مكتوبة على المنتج، فيقرّر العميل دون أن ينتظرك. ويصلك الطلب كاملًا بالاسم والرقم والعنوان، وتجد كل طلباتك في مكان واحد.

ويصبح لك عنوان خاص تضعه أينما شئت: في حسابك، وعلى أكياسك، وفي كل رسالة.

## كيف تنتقل خطوة بخطوة؟

- ابدأ صغيرًا. أضف أكثر عشرة منتجات مبيعًا، لا كل ما لديك. ويمكنك إضافة الباقي لاحقًا.
- استفد مما لديك. أفضل صورك على إنستغرام، والكلمات التي أعجبت عملاءك، جاهزة لصفحة المنتج.
- اكتب الإجابة مرة واحدة. خذ الأسئلة التي تتكرر في الرسائل وأجب عنها في وصف المنتج.
- اختر طريقة التوصيل والدفع. يساعدك مقالنا عن [كليك والدفع عند الاستلام](/blog/cliq-or-cash-on-delivery).
- اطلب من نفسك. جرّب طلبًا من جوالك قبل أن تخبر أحدًا.

## خذ عملاءك معك

- ضع رابط المتجر في حسابك، وقل في القصص ما الذي سيجده الناس فيه.
- عندما يسألك أحد عن السعر، أجبه وأضف رابط المنتج نفسه. بعد مرات قليلة سيذهب كثيرون إلى المتجر مباشرة.
- قدّم كوبونًا صغيرًا لأول طلب من المتجر.
- واصل الرد على الرسائل. بعض الناس يفضّلون الحديث أولًا، ولا بأس في ذلك.

## كم يستغرق ذلك؟

على بسطة يأخذك الإعداد في ست خطوات: اسم المتجر وشعاره، ورقم خدمة العملاء، ورابط المتجر، وأول منتج، والتوصيل والدفع، والتصميم. ولا تحتاج إلى خبرة تقنية. [جرّب المنصة](/demo) لترى شكلها، ثم [أنشئ متجرك](/signup).`,
    ),
  },
  "cliq-or-cash-on-delivery": {
    topic: bi("Payments", "المدفوعات"),
    date: "2026-12-24",
    coverAlt: bi("A brown leather handbag", "حقيبة يد جلدية بنية"),
    summary: bi(
      "Each way to pay suits a different customer. When each one fits, and how to have fewer refused orders.",
      "كل طريقة دفع تناسب عميلًا مختلفًا. متى تختار كل واحدة، وكيف تقلّل الطلبات المرفوضة؟",
    ),
    body: bi(
      `The short answer: offer both if you can. A customer who trusts you may prefer to pay now and finish. A customer who is trying you for the first time may want to see the order before paying.

## Cash on delivery

It suits new customers, because they pay nothing until the order is in their hands.

What to watch for:

- Some customers change their mind or do not answer the courier, and you may pay for a delivery that sold nothing.
- The money reaches you later, after the courier collects it and passes it on to you.
- Your courier may charge for collecting the cash. Ask about it before you set your delivery price.

## CliQ

CliQ is an instant transfer from the customer's bank or wallet app. The customer uses your alias or number, and nobody types card details.

What to watch for:

- Make sure the transfer has arrived in your own account before you send the order. A screenshot is not proof.
- Write your alias exactly as it is registered. One wrong letter stops the payment.
- Ask your bank whether you pay a fee for each transfer. Fees change, and they can differ for a business account.

## How to have fewer refused orders

- Confirm the order by a call or a message before you send it, above all for a first order or a large one.
- Read the address back to the customer, and ask for a clear landmark.
- Use real photos and exact sizes. Many orders are refused because the product looked different.
- Tell the customer the delivery day and the full amount to have ready.

## Which one should you start with?

- You are new and few people know you: start with cash on delivery, and add CliQ beside it.
- You sell expensive items or make them to order: ask for part of the amount or all of it by CliQ before you begin.
- Many of your customers come back: put CliQ first. They already trust you.

After a month, look at your orders: which way did people choose, and which orders came back? Your own numbers are better than any general advice.

On Bastah you choose the ways to pay that your store offers. Read more on the [payments page](/solutions/payments).`,
      `الجواب المختصر: قدّم الاثنين إن استطعت. العميل الذي يثق بك قد يفضّل أن يدفع الآن وينتهي، والعميل الذي يجرّبك لأول مرة قد يريد أن يرى الطلب قبل أن يدفع.

## الدفع عند الاستلام

يناسب العملاء الجدد، لأنهم لا يدفعون شيئًا قبل أن يصبح الطلب بين أيديهم.

انتبه إلى ما يلي:

- بعض العملاء يغيّرون رأيهم أو لا يردّون على المندوب، فقد تدفع أجرة توصيل دون أن تبيع.
- يصلك المبلغ لاحقًا، بعد أن تحصّله شركة التوصيل وتسلّمه لك.
- قد تأخذ شركة التوصيل أجرة على التحصيل. اسأل عنها قبل أن تحدّد سعر التوصيل.

## كليك

كليك تحويل فوري من تطبيق البنك أو المحفظة لدى العميل، يستخدم فيه اسمك المستعار أو رقمك، دون أن يكتب أحد بيانات بطاقة.

انتبه إلى ما يلي:

- تأكد من وصول الحوالة إلى حسابك أنت قبل أن ترسل الطلب. صورة الشاشة ليست إثباتًا.
- اكتب اسمك المستعار كما هو مسجّل تمامًا، فحرف واحد خاطئ يوقف الدفع.
- اسأل بنكك إن كنت تدفع رسمًا على كل حوالة. الرسوم تتغيّر، وقد تختلف لحساب الأعمال.

## كيف تقلّل الطلبات المرفوضة؟

- أكّد الطلب باتصال أو رسالة قبل إرساله، وخصوصًا الطلب الأول أو الطلب الكبير.
- أعد قراءة العنوان على العميل، واسأله عن معلَم واضح قريب منه.
- استخدم صورًا حقيقية ومقاسات دقيقة. كثير من الطلبات تُرفض لأن المنتج بدا مختلفًا.
- أخبر العميل بيوم التوصيل وبالمبلغ الكامل ليجهّزه.

## بأيّهما تبدأ؟

- أنت جديد وقليلون يعرفونك: ابدأ بالدفع عند الاستلام، وأضف كليك إلى جانبه.
- تبيع منتجات غالية أو تصنعها حسب الطلب: اطلب جزءًا من المبلغ أو كله عبر كليك قبل أن تبدأ.
- كثير من عملائك يعودون إليك: ضع كليك أولًا، فهم يثقون بك.

بعد شهر، راجع طلباتك: أي طريقة اختارها الناس؟ وأي الطلبات عادت إليك؟ أرقامك أنت أصدق من أي نصيحة عامة.

على بسطة تختار طرق الدفع التي يقدّمها متجرك. اقرأ المزيد في [صفحة المدفوعات](/solutions/payments).`,
    ),
  },
};

const WORDS_A_MINUTE = 200;
/** How long a text takes to read, in words ("3 min read" / "قراءة 3 دقائق") */
export function readTime(body: Bi): Bi {
  /* the longer of the two texts, so a post says the same in both languages (Arabic says it in fewer words) */
  const words = Math.max(...[body.en, body.ar].map((s) => s.split(/\s+/).filter(Boolean).length));
  const n = Math.max(1, Math.round(words / WORDS_A_MINUTE));
  return bi(`${n} min read`, n === 1 ? "قراءة دقيقة" : n === 2 ? "قراءة دقيقتين" : `قراءة ${n} ${n <= 10 ? "دقائق" : "دقيقة"}`);
}

const postOf = (slug: BlogSlug): BlogPost => ({ slug, title: blogTitle(slug), ...POSTS[slug] });
/** The post at an address, or null when there is none */
export const blogPost = (slug: string): BlogPost | null => ((BLOG_SLUGS as readonly string[]).includes(slug) ? postOf(slug as BlogSlug) : null);

/** Every post as a card, the newest first (posts of one day keep the order of BLOG_SLUGS) */
export function blogCards(): BlogCard[] {
  return BLOG_SLUGS.map((s) => {
    const { body, ...card } = postOf(s);
    return { ...card, minutes: readTime(body) };
  }).sort((a, b) => b.date.localeCompare(a.date));
}

export const blogCover = (slug: string, width: 640 | 1280) => `/landing/blog/${slug}-${width}.webp`;
export const blogShare = (slug: string) => `/landing/blog/${slug}-share.jpg`;
