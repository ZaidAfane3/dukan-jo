import { bi } from "./words";

/* The words of the Contact page (/contact, components/site/contact.tsx), in both languages. Plain data, so the pages'
   server files read the title and description too. The words are the mock-up's, word for word (Dukkan-Dashboard-Redesign
   contact.html / contact-en.html), by the owner's decision of 7 Dec 2026: the site is not public yet. The form is the
   mock-up's preview: it sends nothing, and says so. */

export const CONTACT_META = {
  title: bi("Contact", "تواصل معنا"),
  description: bi(
    "Contact the Dukkan team in Amman. Email hello@dukkan.store at any time, or try the platform now and continue without an account to look around.",
    "تواصل مع فريق دكان في عمّان. راسلنا على hello@dukkan.store في أي وقت، أو جرّب المنصة الآن واختر المتابعة بدون حساب لتتعرف عليها.",
  ),
};

export const CONTACT_WORDS = {
  eyebrow: CONTACT_META.title,
  headline: { before: bi("We are", "نحن"), highlight: bi("close", "قريبون"), after: bi("to you.", "منك.") },
  lead: bi("A real team in Amman. Write to us at any time.", "فريق حقيقي في عمّان. راسلنا في أي وقت."),
  email: "hello@dukkan.store",
  place: bi("Amman, Jordan", "عمّان، الأردن"),
  phone: bi("Phone number", "رقم الهاتف"),
  phonePending: bi("To confirm", "بانتظار التأكيد"),
  registration: bi("Commercial registration 016703", "رقم السجل التجاري 016703"),
  form: {
    name: bi("Name", "الاسم"),
    email: bi("Email", "البريد الإلكتروني"),
    message: bi("Your message", "رسالتك"),
    send: bi("Send", "أرسل"),
    note: bi("This is a website preview: this form does not send anything.", "هذه معاينة للموقع: لا يُرسل هذا النموذج أي شيء."),
    done: bi("Thank you. On the final site your message will reach the Dukkan team.", "شكرًا. في الموقع النهائي ستصل رسالتك إلى فريق دكان."),
  },
};
