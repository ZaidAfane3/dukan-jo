/* A shopper's email as the merchant sees it (components/safeEmail.ts): short and long names, no @, capitals, +tags,
   Arabic domains, empty and odd input, masking twice, and the Orders search on masked addresses. */
import { describe, expect, it } from "vitest";
import { emailMatches, maskEmail, maskedEmail } from "./safeEmail";
import { cleanOrder, orderMatches } from "./records";
import { customerKey } from "./storeNumbers";

describe("maskEmail", () => {
  it("keeps the first 2 characters and the whole domain", () => {
    expect(maskEmail("sara.k@gmail.com")).toBe("sa***@gmail.com");
    expect(maskEmail("abcd@x.jo")).toBe("ab***@x.jo");
  });
  it("keeps 1 character of a short name (3 or fewer)", () => {
    expect(maskEmail("ali@x.jo")).toBe("a***@x.jo");
    expect(maskEmail("ab@x.jo")).toBe("a***@x.jo");
    expect(maskEmail("a@x.jo")).toBe("a***@x.jo");
  });
  it("hides the +tag with the rest of the name", () => {
    expect(maskEmail("sara+shop@gmail.com")).toBe("sa***@gmail.com");
  });
  it("lower case, outer spaces gone", () => {
    expect(maskEmail("  SaRa@GMail.COM ")).toBe("sa***@gmail.com");
  });
  it("keeps an Arabic (IDN) domain and never cuts a letter in half", () => {
    expect(maskEmail("سارة@مثال.الأردن")).toBe("سا***@مثال.الأردن");
    expect(maskEmail("😀😀😀😀@x.jo")).toBe("😀😀***@x.jo");
    expect(maskEmail("user@xn--mgbh0fb.xn--mgbayh7gpa")).toBe("us***@xn--mgbh0fb.xn--mgbayh7gpa");
  });
  it("masks something with no @ without a domain", () => {
    expect(maskEmail("sarakhalil")).toBe("sa***");
    expect(maskEmail("ab")).toBe("a***");
  });
  it("uses the last @ for the domain", () => {
    expect(maskEmail("a@b@c.com")).toBe("a***@c.com");
  });
  it("gives an empty string for empty or non-text input", () => {
    expect(maskEmail("")).toBe("");
    expect(maskEmail("   ")).toBe("");
    expect(maskEmail(undefined)).toBe("");
    expect(maskEmail(null)).toBe("");
    expect(maskEmail(42)).toBe("");
  });
  it("an empty name still shows the stars", () => {
    expect(maskEmail("@x.jo")).toBe("***@x.jo");
  });
  it("masking twice changes nothing", () => {
    for (const e of ["sara.k@gmail.com", "ali@x.jo", "a@x.jo", "سارة@مثال.الأردن", "x"]) expect(maskEmail(maskEmail(e))).toBe(maskEmail(e));
  });
});

describe("maskedEmail", () => {
  it("takes an address masked as maskEmail gives it", () => {
    expect(maskedEmail("sa***@gmail.com")).toBe("sa***@gmail.com");
    expect(maskedEmail("A***@X.JO")).toBe("a***@x.jo");
  });
  it("refuses a full address, odd stars and junk", () => {
    expect(maskedEmail("sara@gmail.com")).toBe("");
    expect(maskedEmail("sar***@gmail.com")).toBe("");
    expect(maskedEmail("sa**@gmail.com")).toBe("");
    expect(maskedEmail("sa***")).toBe("");
    expect(maskedEmail("sa***@<script>")).toBe("");
    expect(maskedEmail(null)).toBe("");
  });
});

describe("emailMatches", () => {
  it("finds a part of what is shown", () => {
    expect(emailMatches("sa***@gmail.com", "gmail")).toBe(true);
    expect(emailMatches("sa***@gmail.com", "SA")).toBe(true);
    expect(emailMatches("sa***@gmail.com", "yahoo")).toBe(false);
  });
  it("finds a whole address typed by its masked form", () => {
    expect(emailMatches("sa***@gmail.com", "Sara.K@gmail.com")).toBe(true);
    expect(emailMatches("sa***@gmail.com", "sara@yahoo.com")).toBe(false);
  });
  it("a full address (an order he added himself) is found as before", () => {
    expect(emailMatches("sara@gmail.com", "sara@")).toBe(true);
    expect(emailMatches("sara@gmail.com", "sami@gmail.com")).toBe(false);
  });
  it("nothing for no email or an empty search", () => {
    expect(emailMatches(undefined, "x")).toBe(false);
    expect(emailMatches("sa***@gmail.com", "  ")).toBe(false);
  });
});

describe("the search never uses the full address (server/storeOrders.ts findStoreOrders searches the masked order)", () => {
  /* the order as the server gives it to the merchant: only the masked address */
  const o = { id: 5, customer: "Sara Khalid", phone: "", email: maskEmail("sara.k@gmail.com") };
  it("the right guess and a wrong one with the same masked form answer the same: a guess can't be confirmed", () => {
    for (const guess of ["sara.k@gmail.com", "sami@gmail.com", "saad.x@gmail.com", "SARA.K@GMAIL.COM"]) expect(orderMatches(o, guess)).toBe(true);
    expect(orderMatches(o, "sara.k@yahoo.com")).toBe(false);
  });
  it("a part of the hidden letters finds nothing: the address can't be rebuilt letter by letter", () => {
    for (const q of ["sar", "sara", "sara.", "sara.k", "sara.k@", "ra.k@gmail.com", "sara.k@gmail.co"]) expect(orderMatches({ ...o, customer: "Ali" }, q)).toBe(false);
  });
  it("a part of what the merchant sees (the masked address, the name) still finds it", () => {
    for (const q of ["sa", "gmail", "@gmail.com", "sa***", "sa***@gmail.com", "khalid"]) expect(orderMatches(o, q)).toBe(true);
  });
});

describe("orders the merchant gets", () => {
  it("cleanOrder keeps a masked address and the customer's key", () => {
    const o = cleanOrder({ id: 5, customer: "Sara", email: "sa***@gmail.com", emailKey: "ab12cd34ef56ab78" });
    expect(o?.email).toBe("sa***@gmail.com");
    expect(o?.emailKey).toBe("ab12cd34ef56ab78");
    expect(cleanOrder({ id: 5, emailKey: "not hex!" })?.emailKey).toBeUndefined();
  });
  it("the Orders search finds a masked order by the whole address", () => {
    expect(orderMatches({ id: 5, customer: "Sara", phone: "", email: "sa***@gmail.com" }, "sara@gmail.com")).toBe(true);
  });
  it("two customers with the same masked address stay two customers", () => {
    const a = customerKey({ phone: "", email: "sa***@gmail.com", emailKey: "1111111111111111" });
    const b = customerKey({ phone: "", email: "sa***@gmail.com", emailKey: "2222222222222222" });
    expect(a).not.toBe(b);
    expect(customerKey({ phone: "", email: "sara@gmail.com" })).toBe("e:sara@gmail.com");
  });
});
