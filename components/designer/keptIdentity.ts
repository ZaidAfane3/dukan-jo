import { savedPhone } from "../safeAccount";
import { accountPhone, type SavedSetup } from "../setup";
import { shownMobile } from "../phone";
import type { DraftBody, Identity, IdentityChange } from "../store/design";
import type { Kinds } from "../store/kinds";
import { okPhone } from "./footerForms";
import type { Draft } from "./panelParts";

/* THE SETUP BESIDE THE DESIGN: what he types in Store identity are fields of his setup. A Save sends only what he changed
   of them, with the values he saw (store/design.ts IdentityChange); what the setup can't take yet waits in the draft. */

const FIELDS = ["name", "description", "descriptionEn", "color", "phone"] as const;

/** The store's name, description, colour and phone as the setup has them (the store name is only what he typed himself,
    in setup or here, never his own name from signup) */
export function setupIdentity(s: Pick<SavedSetup, "name" | "description" | "descriptionEn" | "color" | "phone" | "whatsapp"> | null): Draft["identity"] {
  return { name: s?.name ?? "", description: s?.description ?? "", descriptionEn: s?.descriptionEn ?? "", color: s?.color ?? "#ae72ff", phone: shownMobile(s?.phone || (s?.whatsapp === undefined ? accountPhone() : "")) };
}
const whole = (id: Draft["identity"]): Identity => ({ ...id, descriptionEn: id.descriptionEn ?? "" });

/** What he changed of Store identity since he `saw` the setup, or undefined. A phone number not finished goes as he typed
    it: only a draft keeps one. `all` (a Save that publishes): also what the designer filled in by itself. */
export function identityChange(saw: Kinds["setup"] | null, id: Draft["identity"], all = false): IdentityChange | undefined {
  if (!saw) return undefined;
  const shown = whole(setupIdentity(saw));
  const now = whole(id);
  const wants: Identity = { name: now.name.trim(), description: now.description.trim(), descriptionEn: now.descriptionEn.trim(), color: now.color, phone: okPhone(now.phone) ? savedPhone(now.phone) : now.phone };
  const fields = FIELDS.filter((f) => (all || now[f] !== shown[f]) && wants[f] !== (saw[f] ?? ""));
  if (!fields.length) return undefined;
  return { was: Object.fromEntries(fields.map((f) => [f, saw[f] ?? null])), set: Object.fromEntries(fields.map((f) => [f, wants[f]])) };
}

/** Store identity when a kept draft opens: the setup's, except a field the draft kept against the value the setup still has
    (a name too short, a phone number not finished, words he left unsaved) */
export function identityFromDraft(kept: DraftBody["identity"], setup: Draft["identity"]): Draft["identity"] {
  if (!kept?.base) return setup;
  const [base, now, out] = [kept.base, whole(setup), { ...setup }];
  for (const f of FIELDS) if (base[f] === now[f]) out[f] = kept[f];
  return out;
}

/** Store identity as his work in this browser keeps it (store/unsent.ts) */
export const identityKeptHere = (saw: Kinds["setup"] | null, id: Draft["identity"]): DraftBody["identity"] => ({ ...whole(id), base: whole(setupIdentity(saw)) });
