# Wallet: «اعترض» (commission objection), design + process spec, 13 Dec 2026

Owner's words: "we want a way for the person to press اعترض before he presses ادفع العمولة, in case he doesn't trust the
commission written on his page; we provide him with the data and statistics he got; if he continues to object we give
him some acknowledgments, then he presses to raise the objection."

Look and feel follow the Wallet as built (components/Wallet.tsx + components/wallet.css, mock-up redesign/wip/payments.js):
Espresso palette (#F8F5EF page, #E67726 brand, #1B120C ink), light only (NO dark mode anywhere), the same pop-up motion
(grows out of the button that opened it, shrinks back, transform/opacity only, reduced motion respected), the printer +
paper-slip language of the pay pop-up. Arabic first, English twin for every word (use the words below exactly).

## Entry point
In the commission strip, beside «ادفع العمولة» / "Pay commission": a quiet text button with a small magnifier-over-receipt
icon: «اعترض على العمولة» / "Question this commission". Shown only when something is due or was charged this period.
If an objection is already open: the strip shows a small amber pill «اعتراض قيد المراجعة · #12» / "Objection under review · #12"
and the button becomes «تابع اعتراضك» / "Follow your objection" (opens step 4).

## Step 1: «راجع الحساب» / "Check the math" (the data first)
One wide pop-up. Title «قبل أن تعترض، هذا كل ما حسبناه» / "Before you object, here is everything we counted".
- Left/top: an **audit tape** printed by the same Bastah printer (it feeds out line by line when the pop-up opens, ~40 ms
  per line, quicker when many): one line per delivered order behind the commission, each line showing the math in full:
  `#1003 · 13 Dec · 120.000 × 2.5% = 3.000` (products after discount, without delivery; the order's own saved rate).
  Lines already paid carry a small green «مدفوعة» tick; due lines an orange dot; late ones red.
  At the bottom of the tape a total rule and the sum, which **counts up** (odometer) to the commission owed, then
  «− مدفوع 3.000» and «= مستحق 3.000».
- Right/side: **«أرقامك»** / "Your numbers" stat chips: delivered orders (count), sales through the store page, commission
  as % of sales (should equal the rate), commission paid, due now, and a tiny bar sparkline of commission by week.
  Under them one plain sentence: «العمولة = نسبة ‎2.5٪ من قيمة المنتجات بعد الخصم في كل طلب مُسلَّم، بدون رسوم التوصيل. لا تُحسب
  الطلبات الملغاة أو المستردة.» / "Commission = 2.5% of each delivered order's products after discount, without the
  delivery fee. Cancelled and refunded orders aren't counted."
- Every order number links to that order (opens in the orders page, new tab).
- Two buttons: primary «الأرقام صحيحة، سأدفع» / "The numbers are right, I'll pay" (closes into the pay pop-up),
  secondary «ما زلت أعترض» / "I still object" (goes to step 2, the pop-up content slides sideways, RTL-aware).

## Step 2: «حدّد ما تعترض عليه» / "Mark what you object to"
The same tape, now tappable: tapping a line flags it; a red rubber **stamp «معترض عليه»** / "Disputed" lands on it (small
stamp-down animation, slight random tilt), tap again to lift it. At least one line must be flagged.
For each flagged line a reason (pill choices): «الطلب أُلغي» / "Order was cancelled", «الطلب أُرجع» / "Order was returned",
«لم يُسلَّم» / "Not delivered", «المبلغ غير صحيح» / "Wrong amount", «سبب آخر» / "Other". "Wrong amount" opens a small
field «المبلغ الصحيح برأيك» / "The right amount, in your view".
Below: «اشرح لنا» / "Tell us more" (optional, ≤500) and «أرفق إثباتًا» / "Attach proof" (optional; image or PDF ≤5 MB,
the same drop zone as the pay pop-up).
A live summary line: «تعترض على 2 طلب · 4.000 د.أ» / "Objecting to 2 orders · 4.000 JOD".
Button «التالي» / "Next".

## Step 3: «قبل أن ترفع اعتراضك» / "Before you raise it" (acknowledgments)
Four statements, each with the owner-picked **Liquid Glass checkbox** (Downloads/Dukkan-QA/animations, already used in
the mock-up: wip/glass-checkbox.js); all four must be ticked:
1. «راجعت الطلبات والأرقام أعلاه» / "I checked the orders and numbers above".
2. «أفهم أن الطلبات التي لا أعترض عليها تبقى مستحقة في موعدها» / "I understand the orders I don't object to stay due on time".
3. «أفهم أن مهلة الدفع للطلبات المعترض عليها تتوقف حتى يردّ فريق بسطة، وتعود إذا رُفض الاعتراض» / "I understand the time to pay
   the disputed orders stops until Bastah's team answers, and starts again if the objection is turned down".
4. «أؤكد أن ما أرسلته صحيح، وأن الاعتراض غير الصحيح قد يؤثّر على بطاقتي» / "I confirm what I sent is true, and that a false
   objection may affect my card".
Then the raise control: a **hold-to-raise** button «اضغط مطولًا لرفع الاعتراض» / "Hold to raise the objection": holding
fills it left→right (RTL: right→left) in ~1.2 s, releasing early drains it back; when full it turns into «رُفع» / "Raised".
Keyboard: Enter/Space hold works too; reduced motion: a normal button with a confirm.

## Step 4: the case stub («اعتراض #12»)
The tape tears off (a zig-zag tear) into a **ticket stub**: case number «#12», date, orders and amount disputed, and a
3-step status track: «استلمنا اعتراضك» / "We got your objection" → «قيد المراجعة» / "Under review" → «الرد» / "Answer".
Line under it: «يردّ فريق بسطة عادةً خلال 3 أيام عمل. ستصلك النتيجة في الإشعارات وهنا.» / "Bastah's team usually answers within
3 working days. You'll get the result in your notifications and here." (3 = a Diwan setting, sample value.)
Close shrinks back into the strip, which now shows the amber pill.

## Diwan side (staff)
- Diwan > Payments: a card «اعتراضات على العمولة» / "Commission objections" listing open ones (store, #, orders, amount,
  age), like the waiting payment notices; red count in the menu like other queues.
- The store's page, Commission section: the objection with **side by side per order**: «حساب بسطة» / "Bastah's count" vs
  «ما يقوله التاجر» / "What the merchant says" (reason, his amount), the note and proof. Per flagged order staff choose:
  «إلغاء العمولة» / "Waive the commission", «تصحيح المبلغ» / "Correct the amount" (number), or «تبقى كما هي» / "Keep as it is".
  Then «أرسل الرد» / "Send the answer" with an optional/required note (required if anything is kept), and the staff
  password again (like confirming payments). Audit lines for raise / answer.
- The answer: waived/corrected orders change the commission owed (the ledger uses the adjusted amount; never rewrite the
  order itself); the merchant gets a bell notice (accepted / partly accepted / turned down) linking to /wallet, and the
  stub's status track reaches «الرد» showing the result per order.

## Rules / limits
- One open objection per store at a time. An order can be objected to once (unless staff reopen).
- Only delivered orders that carry commission can be flagged; paid ones too (a refund of commission becomes credit:
  overpaid commission counts toward the next due).
- While open, the flagged orders' commission is set aside: not counted in "due now", doesn't go late; it comes back with its
  remaining time if turned down (ack #3). Undisputed orders stay due as normal.
- Review time (3 working days) = a Diwan setting with a sample value (owner rule: undecided values → Diwan setting +
  per-store override not needed here).
- Same safety as the pay notice: idempotency key, sealed note/file, file type/size check, rate limit, merchant-only route.

## Owner decisions to park (don't guess beyond the defaults above)
1. Does the time to pay really stop for disputed orders (ack #3)? Default above: yes.
2. Should a turned-down objection affect the card ("may affect my card", ack #4)? Nothing does yet; wording only.
3. Review time 3 working days (sample).
4. Can paid orders be objected to (credit) — default yes.
