"use client";

import { useContext, useState } from "react";
import { content } from "./content";
import { usePrefs } from "./Prefs";
import { useLeaveGuard } from "./leaveGuard";
import { isNewSlug, isSlug, slugDropped, slugDroppedText, SLUG_RULE, typedSlug } from "./safe";
import { reservedSlugError } from "./safeAccount";
import { card3d, FieldError, focusFirst, Label, PreviewPanel, RequiredNote, SaveButton, type StepProps, StepSave } from "./OnboardingParts";

/* The setup's third step (Onboarding.tsx): the store's link */

/* ====================================================================
   Step 3: Store link
   ==================================================================== */

export function LinkStep({ store, onSave }: StepProps) {
  const { lang } = usePrefs();
  const c = content[lang].onboarding;
  const saving = useContext(StepSave);
  const [slug, setSlug] = useState(store.slug);
  useLeaveGuard(saving?.state !== "success" && slug !== store.slug);
  const [touched, setTouched] = useState(false);
  const [tried, setTried] = useState(false);
  /* the link Bastah said belongs to another store */
  const [taken, setTaken] = useState("");
  /* the link Bastah said can't be newly chosen (a reserved name): shown with the reserved-name message below */
  const [reserved, setReserved] = useState("");
  /* that link was another store's until recently, kept for it 2 days (server/slugHolds.ts): said so */
  const [held, setHeld] = useState(false);
  /* the link the store already has is always fine to keep; the rules for new choices apply to a different one */
  const valid = (slug !== "" && slug === store.slug && isSlug(slug)) || isNewSlug(slug);
  /* Wrong after he leaves the field, or still empty after he pressed Save */
  const showError = (!valid && ((touched && slug !== "") || tried)) || (taken !== "" && taken === slug) || (reserved !== "" && reserved === slug);
  /* no link is suggested to him (no «استخدم …» from the store name, no example links): he types his own (owner, 16 Dec 2026) */

  const clean = typedSlug;
  /* he typed something a link can't hold (Arabic letters, symbols): say so instead of dropping it silently */
  const [dropped, setDropped] = useState(false);

  return (
    <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="space-y-6 lg:order-2">
        <RequiredNote text={c.requiredNote} show={tried && showError} />
        <div className="!mt-4">
          <Label title={c.link.label} hint={c.link.hint} required htmlFor="ob-link" />
          <div dir="ltr" className={`flex h-12 items-center overflow-hidden rounded-xl border bg-card text-sm transition focus-within:ring-2 ${showError ? "border-rose-500 focus-within:ring-rose-500/25" : "border-control focus-within:border-primary focus-within:ring-primary/25"}`}>
            <span className="flex h-full items-center border-e border-fg/15 bg-soft/60 px-3 font-semibold">{c.link.prefix}</span>
            <input
              id="ob-link"
              required
              value={slug}
              onChange={(e) => { setDropped(slugDropped(e.target.value)); setSlug(clean(e.target.value)); setTried(false); }}
              onBlur={() => setTouched(true)}
              placeholder={c.link.ph}
              spellCheck={false}
              autoCapitalize="none"
              aria-label={c.link.label}
              aria-invalid={showError}
              className="h-full min-w-0 flex-1 bg-transparent px-3 outline-none placeholder:text-muted/70"
            />
          </div>
          {showError ? (
            <FieldError id="ob-link-err">
              {taken !== "" && taken === slug
                ? lang === "ar"
                  ? "هذا الرابط مستخدم لمتجر آخر. اختر رابطًا غيره."
                  : "This link is taken by another store. Choose another one."
                : !slug
                  ? c.link.errEmpty
                  : SLUG_RULE.test(slug)
                    ? held
                      ? lang === "ar"
                        ? "استخدم متجر آخر هذا الرابط حتى وقت قريب، وهو محفوظ لذلك المتجر لمدة يومين. اختر رابطًا آخر."
                        : "Another store used this link until recently, and it is kept for that store for 2 days. Choose another one."
                      : reservedSlugError[lang]
                    : c.link.invalid}
            </FieldError>
          ) : dropped ? (
            <p role="status" className="mt-2 text-xs text-amber-700">{slugDroppedText[lang]}</p>
          ) : null}
        </div>
        <SaveButton
          onClick={async () => {
            if (!valid) {
              setTried(true);
              focusFirst(["ob-link"]);
              return;
            }
            /* a store link belongs to one store: not his to take, the field says why */
            const r = await onSave({ slug });
            if (r?.result !== "refused" || (r.code !== "slug-taken" && r.code !== "slug-reserved")) return;
            if (r.code === "slug-taken") setTaken(slug);
            else {
              setReserved(slug);
              setHeld(r.said?.held === true);
            }
            /* a moment later: the step lets go of its fields first (saveHold.ts) */
            setTimeout(() => focusFirst(["ob-link"]), 60);
          }}
        >
          {c.save}
        </SaveButton>
      </div>

      <div className="lg:order-1">
        <PreviewPanel hint={c.link.previewHint}>
          <div style={{ transformStyle: "preserve-3d" }}>
            <div className={card3d} style={{ transform: "translateZ(10px)", transformStyle: "preserve-3d" }}>
              <div className="px-4 pt-4" style={{ transform: "translateZ(30px)" }}>
                <div dir="ltr" className="flex items-center gap-2 rounded-full bg-soft px-4 py-2.5 text-sm font-semibold shadow-sm">
                  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18" />
                  </svg>
                  <span className="truncate">https://{c.link.prefix}{slug || c.link.fallback}</span>
                </div>
              </div>
              <div className="mt-4 rounded-b-2xl bg-white/60 p-4">
                <div className="h-9 rounded-lg bg-fg/10" />
                <div className="mt-4 flex items-center gap-3">
                  <span className="h-12 w-12 rounded-full" style={{ backgroundColor: store.color }} />
                  <span className="h-3 w-24 rounded-full bg-fg/15" />
                </div>
                <div className="mt-4 grid grid-cols-4 gap-2">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="aspect-square rounded-lg bg-fg/10" />
                  ))}
                </div>
                <div className="mt-4 space-y-2">
                  <div className="h-2.5 w-2/3 rounded-full bg-fg/10" />
                  <div className="h-2.5 w-1/2 rounded-full bg-fg/10" />
                </div>
              </div>
            </div>
          </div>
        </PreviewPanel>
      </div>
    </div>
  );
}
