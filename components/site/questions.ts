import { bi } from "./words";

/* The questions and answers more than one page of the website asks. The ones the landing page asks too are in
   components/siteContent.ts. */
export const COST_Q = {
  q: bi("How much does it cost to create a store on Bastah?", "كم تكلفة إنشاء متجر على بسطة؟"),
  a: bi(
    "You can start free, and your first 5 orders are free. After that, plans start at 9.99 JOD a month. Some ready made themes in the theme store are paid; for example the Misk theme is 19.99 JOD.",
    "يمكنك أن تبدأ مجانًا، وأول 5 طلبات مجانية. بعدها تبدأ الباقات من 9.99 د.أ شهريًا. بعض الثيمات الجاهزة في متجر الثيمات مدفوعة، فمثلًا ثيم «مِسك» سعره 19.99 د.أ.",
  ),
};
export const TECHNICAL_Q = {
  q: bi("Do I need technical experience?", "هل أحتاج إلى خبرة تقنية؟"),
  a: bi(
    "No. Setup is guided step by step: store identity, customer service number, store link, first product, shipping method and store design. In the store designer you click any element and edit it live.",
    "لا. الإعداد موجَّه خطوة بخطوة: هوية المتجر، ورقم خدمة العملاء، ورابط المتجر، وأول منتج، وطريقة الشحن، وتصميم المتجر. وفي مصمّم المتجر تضغط على أي عنصر وتعدّله مباشرة.",
  ),
};
export const NO_ACCOUNT_Q = {
  q: bi("Can my customers buy without creating an account?", "هل يستطيع عملائي الشراء بدون إنشاء حساب؟"),
  a: bi(
    "Yes. Customers buy directly, with no account needed, and can sign in with their mobile number or email.",
    "نعم. الشراء مباشر دون تعقيد أو إنشاء حساب، ويمكن للعميل تسجيل الدخول برقم جواله أو ببريده الإلكتروني.",
  ),
};
export const TRY_Q = {
  q: bi("Can I try Bastah before signing up?", "هل أستطيع تجربة بسطة قبل التسجيل؟"),
  a: bi(
    "Yes. Open the demo and choose “Continue without an account” to explore a sample dashboard and store with demo data.",
    "نعم. افتح تجربة المنصة واختر «المتابعة بدون حساب» لتتجول في لوحة تحكم ومتجر تجريبيين ببيانات وهمية.",
  ),
};
