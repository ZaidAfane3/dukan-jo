import { cleanSetup } from "../safeAccount";
import { SLUG_RULE, visibleLength } from "../safe";
import type { SavedSetup } from "../setup";
import { hasExactly, same } from "./item";
import type { KindRule } from "./kinds";
import type { Holding, Op, OpRule } from "./ops";
import { isObj } from "../isObj";

/* THE STORE'S SETUP. His fields go one change at a time. His link and a step he finished are ops of their own: a page
   never sends `slug` or `done` as a field. */

/** As the pages have it: pickup and the shipping choice are one field, so they always change together */
export type SetupValue = Omit<SavedSetup, "pickup" | "shipping"> & { delivery: { pickup: boolean; shipping: SavedSetup["shipping"] } };

export const setupKind: KindRule<SetupValue> = {
  key: "seen-setup",
  /* the saved text has pickup and shipping beside the other fields; a value that was read has them in `delivery` */
  read(v) {
    const o = isObj(v) ? v : { pays: [] };
    const { pickup, shipping, ...rest } = cleanSetup(isObj(o.delivery) ? { ...o, pickup: o.delivery.pickup, shipping: o.delivery.shipping } : o) as SavedSetup;
    return { ...rest, delivery: { pickup: pickup === true, shipping } };
  },
  write: (v) => JSON.stringify(flatSetup(v)),
  fields: ["name", "description", "descriptionEn", "color", "phone", "whatsapp", "logo", "product", "delivery", "pays"],
};
/** The setup in the shape it is saved in, which the storefront and the server read */
export const flatSetup = ({ delivery, ...rest }: SetupValue): SavedSetup => ({ ...rest, ...delivery });

/** What he changed of the delivery since `was` stays, the rest is as it is `now` (as onTop in apply.ts does for whole
    fields). Another way of delivering has fields of its own, so they come with it. */
export function deliveryOnTop(was: SetupValue["delivery"], mine: SetupValue["delivery"], now: SetupValue["delivery"]): SetupValue["delivery"] {
  const pickup = mine.pickup === was.pickup ? now.pickup : mine.pickup;
  const [a, b, c] = [was.shipping, mine.shipping, now.shipping];
  if (same(a, b)) return { pickup, shipping: c };
  if (!a || !b || !c) return { pickup, shipping: b };
  /* Bastah Ship's pickup place stays saved whichever way he delivers */
  const fields = (a.mode === b.mode && b.mode === c.mode ? Object.keys({ ...b, ...c }) : ["city", "address", "courierNote"]) as (keyof typeof b)[];
  return { pickup, shipping: { ...b, ...Object.fromEntries(fields.filter((f) => same(a[f], b[f])).map((f) => [f, c[f]])) } };
}

/** The setup's steps by their place in `done` */
export const STEP = { store: 0, contact: 1, link: 2, product: 3, delivery: 4, design: 5 } as const;
/** The setup with this step done. Once done it stays so. */
export const withStep = (s: SetupValue, step: number): SetupValue => (s.done[step] === true ? s : { ...s, done: s.done.map((d, i) => d || i === step) });

/** The store link he chose. `was`: the one he saw ("" for none). */
export type LinkOp = Op & { kind: "setup"; was: string; slug: string };
export const linkOp = (was: string, slug: string): LinkOp => ({ op: "link", kind: "setup", id: "link", was, slug });
/** A step of the setup page is finished (1, 2 or 5); the link, the first product and the design finish theirs by themselves */
type StepOp = Op & { kind: "setup"; step: 1 | 2 | 5 };
export const stepOp = (step: StepOp["step"]): StepOp => ({ op: "step", kind: "setup", id: "main", step });

/* whether the setup has what the step asks for */
const stepFilled = (s: SetupValue, step: StepOp["step"]): boolean =>
  step === 1 ? visibleLength(s.name) >= 2 : step === 2 ? !!(s.phone || s.whatsapp) : s.delivery.pickup || !!s.delivery.shipping;

/** After a request that changed his products: the setup's product step is done once one of his own is in the store,
    wherever he added it (owner, 16 Dec 2026), and stays done when he deletes it; and the product the step's own Save made
    in this request, or changed after a Save whose answer was lost, is named in the setup by the id it was given. The same for the server and this browser's own store. */
export async function setupAfterProducts(held: Holding): Promise<void> {
  const there = held.touched("products").filter((x) => x.next && !x.next.deletedAt);
  if (!there.length) return;
  const [saved, now] = [await held.was("setup"), await held.value("setup")];
  if (same(saved, now) && (await held.text(setupKind.key)) === null) return;
  const made = (there.find((x) => !x.before) ?? (there.length === 1 ? there[0] : undefined))?.next;
  const next = withStep(made && now.product && !now.product.id && !same(now.product, saved.product) ? { ...now, product: { ...now.product, id: made.id } } : now, STEP.product);
  if (next !== now) held.setValue("setup", next);
}

export const setupOps: Readonly<Record<string, OpRule>> = {
  link: {
    /* a word that is well formed but not his to take ("api") is said so by the server's rule (server/store/rules/setup.ts) */
    read: (v) => (hasExactly(v, ["op", "kind", "id", "was", "slug"]) && v.id === "link" && typeof v.was === "string" && typeof v.slug === "string" && SLUG_RULE.test(v.slug) ? (v as Op) : null),
    async run(held, op: LinkOp) {
      const now = await held.value("setup");
      if (now.slug !== op.slug && now.slug !== op.was) return { no: "changed" };
      const next = withStep(now.slug === op.slug ? now : { ...now, slug: op.slug }, STEP.link);
      if (next !== now) held.setValue("setup", next);
    },
  },
  step: {
    read: (v) => (hasExactly(v, ["op", "kind", "id", "step"]) && v.id === "main" && (v.step === 1 || v.step === 2 || v.step === 5) ? (v as Op) : null),
    async run(held, op: StepOp) {
      const now = await held.value("setup");
      if (!stepFilled(now, op.step)) return { no: "invalid" };
      const next = withStep(now, op.step - 1);
      if (next !== now) held.setValue("setup", next);
    },
  },
};
