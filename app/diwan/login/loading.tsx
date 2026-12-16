/* Shown while the staff sign-in loads: the sign-in's own shape (LoginForm.tsx: the square language button in the top
   corner, the mark and the name, then the card with its title and line, two fields and the button), not Diwan's frame.
   Plain markup with no client code, so it shows at once even before Diwan's code has downloaded (as app/diwan/loading.tsx);
   the words for screen readers come in both languages, the one not in use hidden. */
const bone = "block rounded-full bg-fg/10";

export default function Loading() {
  return (
    <div role="status" className="min-h-screen animate-pulse bg-page motion-reduce:animate-none">
      <span className="sr-only [html[lang=en]_&]:hidden">جارٍ التحميل…</span>
      <span className="sr-only hidden [html[lang=en]_&]:block">Loading…</span>
      <div aria-hidden className="flex justify-end gap-2 px-4 pt-4">
        <span className="h-9 w-9 rounded-lg bg-fg/10" />
      </div>
      <div aria-hidden className="mx-auto w-full max-w-sm px-4 pb-16 pt-6 sm:pt-12">
        <div className="mb-8 flex flex-col items-center">
          <span className="h-10 w-10 rounded-lg bg-fg/10" />
          <span className={`${bone} mt-3 h-[30px] w-28`} />
          <span className={`${bone} mt-2 h-3.5 w-32`} />
        </div>
        <div className="rounded-2xl bg-card p-6 ring-1 ring-fg/[0.08] sm:p-7">
          <span className={`${bone} h-5 w-32`} />
          <span className={`${bone} mt-2.5 h-3.5 w-full`} />
          <div className="mt-6 space-y-5">
            {[0, 1].map((i) => (
              <div key={i}>
                <span className={`${bone} mb-2.5 h-3 w-20`} />
                <span className="block h-11 w-full rounded-xl bg-fg/10" />
              </div>
            ))}
            <span className="block h-11 w-full rounded-xl bg-fg/10" />
          </div>
        </div>
      </div>
    </div>
  );
}
