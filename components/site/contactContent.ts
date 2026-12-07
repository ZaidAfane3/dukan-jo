import { SITE_DEFAULTS } from "@/components/siteContent";
import { bi } from "./words";

/* The words of the Contact page (/contact, components/site/contact.tsx), in both languages. Plain data, so the pages'
   server files read the title and description too. Dukkan support's email, phone and WhatsApp are not here: they are the
   ones staff set in Diwan (Platform settings > Support contact, components/platformPublic.ts), shown live and left out
   when empty. There is no form: nothing on the server takes a visitor's message, so the page offers the ways to write
   that really reach the team (email, WhatsApp, a call). */

export const CONTACT_META = {
  title: bi("Contact", "تواصل معنا"),
  description: bi(
    "Contact Dukkan: a registered Jordanian company in Amman. Write to us at any time.",
    "تواصل مع دكان: شركة أردنية مسجّلة في عمّان. راسلنا في أي وقت.",
  ),
};

export const CONTACT_WORDS = {
  eyebrow: CONTACT_META.title,
  headline: { before: bi("We are", "نحن"), highlight: bi("close", "قريبون"), after: bi("to you.", "منك.") },
  lead: bi("A real team in Amman. Write to us at any time.", "فريق حقيقي في عمّان. راسلنا في أي وقت."),
  place: SITE_DEFAULTS.contact.place,
  registration: SITE_DEFAULTS.legal.label,
  number: SITE_DEFAULTS.legal.number,
  whatsapp: SITE_DEFAULTS.contact.whatsapp,
  /* the panel beside the details: the ways to write, each a link that opens the visitor's own app */
  reach: {
    title: bi("Write to us", "راسلنا"),
    body: bi("Choose the way that suits you. Your message reaches the Dukkan team directly.", "اختر الطريقة التي تناسبك، وتصل رسالتك إلى فريق دكان مباشرة."),
    email: bi("Send an email", "أرسل بريدًا إلكترونيًا"),
    whatsapp: bi("Message us on WhatsApp", "راسلنا على واتساب"),
    call: bi("Call us", "اتصل بنا"),
  },
};
