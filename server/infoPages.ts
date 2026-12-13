import { cleanRichBi } from "@/components/safeDesign";
import type { InfoPagesSwitches } from "@/components/diwan/platformSettings";

/* A save of the store's info pages ("seen-pages", app/api/store) as the server keeps it. The browser's copy is never
   trusted: each page's formatted text is cleaned again by the same rules the store reads it with
   (components/safeDesign.ts cleanRich: no HTML, only the blocks, marks and safe links the editor makes), and what
   Diwan has switched off (platform setting info_pages) is not kept:
   - the formatting off: no page keeps formatted text (its plain text, saved beside it, stays)
   - automated policies off: no policy keeps «استخدم السياسة التلقائية» on
   - his own policies off: such a page is kept as an ordinary page
   Only these fields are looked at; everything else of the list is saved as it came (the store's readers check it). */

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** The list to keep instead of the one sent, or null when the one sent is kept as it is (or is not a list) */
export function enforcePagesSave(raw: string, sw: InfoPagesSwitches): string | null {
  let list: unknown;
  try {
    list = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(list)) return null;
  let changed = false;
  const out = list.map((p) => {
    if (!isObj(p)) return p;
    const next: Record<string, unknown> = { ...p };
    if ("rich" in next) {
      const rich = sw.rich ? cleanRichBi(next.rich) : undefined;
      if (rich === undefined) delete next.rich;
      else next.rich = rich;
    }
    if ("auto" in next && (!sw.auto || next.auto !== true)) delete next.auto;
    if ("pol" in next && (!sw.ownPolicies || next.pol !== true)) delete next.pol;
    if ("legal" in next && !(typeof next.legal === "string" && ["returns", "terms", "privacy"].includes(next.legal))) delete next.legal;
    if (JSON.stringify(next) !== JSON.stringify(p)) changed = true;
    return next;
  });
  return changed ? JSON.stringify(out) : null;
}
