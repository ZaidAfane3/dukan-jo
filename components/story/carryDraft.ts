import { merchantCall } from "../merchantApi";
import { cleanLine, isNewSlug } from "../safe";
import { loadSetup, PRODUCT_STEP, saveSetup, syncSetupProduct } from "../setup";
import { KINDS } from "./storyContent";
import { clearDraft, draftIntoSetup, hasDraft, productReady, readDraft, SELLS_MAX, type StoryDraft, type StoryProduct } from "./storyDraft";
import { kindOf } from "./useStory";

/* Puts what the visitor entered in the landing page's story into the store of the account he just made (SignupForm.tsx,
   after the account's empty setup is saved). The draft is dropped only once it is all in his store. */

/** A link he chose in the story that another store took before he signed up: the setup's link step says so, for this tab */
const LOST_LINK = "bastah-story-link";
export function lostLink(): string {
  try {
    const s = sessionStorage.getItem(LOST_LINK);
    return isNewSlug(s) ? s : "";
  } catch {
    return "";
  }
}

/* our own sample photo (an address) as picture data, so it becomes a picture of his store like one he uploads */
async function asPicture(src: string): Promise<string | null> {
  if (src.startsWith("data:")) return src;
  try {
    const r = await fetch(src);
    if (!r.ok) return null;
    const blob = await r.blob();
    return await new Promise((resolve) => {
      const f = new FileReader();
      f.onload = () => resolve(String(f.result));
      f.onerror = () => resolve(null);
      f.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/* a quantity he left empty: no limit (setup.ts syncSetupProduct) */
const setupProduct = (p: StoryProduct, image: string) => ({ kind: "standard" as const, name: p.name, price: p.price, image, ...(p.qty ? { quantity: Number(p.qty) } : {}) });

/* What he sells becomes his categories, in both languages, ready to pick for the next products. They are not marked as made
   in the categories window (categories.ts madeCategory), so his store never shows one that is still empty. True once saved */
async function carryKinds(d: StoryDraft): Promise<boolean> {
  const picked = new Set<string>([...d.kinds, ...d.products.flatMap((p) => KINDS.find((k) => k.name.ar === kindOf(p.id, d, "ar"))?.id ?? [])]);
  const sells = cleanLine(d.sells, SELLS_MAX);
  if (!picked.size && !sells) return true;
  try {
    /* loaded here only: the sign-up page needs nothing of the product pages otherwise */
    const [{ newCategoryId, saveCategoryList, savedCategoryList }, { categoryOfName }] = await Promise.all([import("../productFields"), import("../storefront/categories")]);
    const list = savedCategoryList();
    const add = [...KINDS.filter((k) => picked.has(k.id)).map((k) => ({ id: newCategoryId(), ar: k.name.ar, en: k.name.en })), ...(sells ? [categoryOfName(sells, newCategoryId())] : [])];
    const has = (n: string) => !!n && list.some((c) => [c.ar, c.en].some((x) => x.toLowerCase() === n.toLowerCase()));
    for (const c of add) if (!has(c.ar) && !has(c.en)) list.push(c);
    saveCategoryList(list);
    return add.every((c) => savedCategoryList().some((x) => x.ar === c.ar || (!!c.en && x.en === c.en)));
  } catch {
    return false;
  }
}

export async function carryDraft(): Promise<void> {
  const d = readDraft();
  const setup = loadSetup();
  if (!hasDraft(d) || !setup) return;
  /* the link may have gone to another store since he typed it. Unreachable: it is kept, and the server has the last word
     when it is saved (serverSync.ts takes a refused link back) */
  let slugOk = d.slug !== "";
  if (slugOk) {
    const r = await merchantCall(`/api/shop/slug?slug=${encodeURIComponent(d.slug)}`, "GET");
    const result = r?.data.result;
    if (result === "taken" || result === "reserved" || result === "invalid") {
      slugOk = false;
      try {
        sessionStorage.setItem(LOST_LINK, d.slug);
      } catch {
        /* storage blocked: the step just asks for a link */
      }
    }
  }
  let next = draftIntoSetup(setup, d, slugOk);
  /* the finished products join his product list, and the first of them is the setup step's own. With none finished, the
     first one waits in the step, filled in as far as he got. What could not go anywhere keeps the draft */
  let left = (await carryKinds(d)) ? 0 : 1;
  let own = false;
  const unfinished: { p: StoryProduct; image: string }[] = [];
  for (const p of d.products) {
    const image = await asPicture(p.image);
    const id = image && productReady(p) ? syncSetupProduct({ ...setupProduct(p, image), categories: [kindOf(p.id, d, "ar")].filter(Boolean) }) : null;
    if (image && id !== null) {
      if (!own) next = { ...next, product: { ...setupProduct(p, image), id }, done: next.done.map((was, i) => was || i === PRODUCT_STEP - 1) };
      own = true;
    } else if (image) unfinished.push({ p, image });
    else left++;
  }
  const waits = own ? undefined : unfinished.shift();
  if (waits) next = { ...next, product: setupProduct(waits.p, waits.image) };
  saveSetup(next);
  if (left + unfinished.length === 0) clearDraft();
}
