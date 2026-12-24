"use client";

import { useSearchParams } from "next/navigation";
import { Skeleton } from "@/components/Skeleton";

/* The loading screen of /signup (app/(merchant)/signup/loading.tsx), drawn in the real page's own frame (components/SignupForm.tsx:
   the same grid, column paddings and field sizes; signup/SignupPanel.tsx: the same dark panel), so the form and the
   panel arrive where their shapes were. The tab the page opens on is read from the address the same way the page does
   (app/(merchant)/signup/page.tsx): sign in has two fields, create account four, so the form's height (and with it, centred, its
   place) follows. No words: blocks only, Silver on the page, a light veil on the dark panel. */

/** a label and its 48 px field (SignupForm.tsx Field); `hint`: the small line under the password when creating */
function Field({ label, hint = false }: { label: string; hint?: boolean }) {
  return (
    <div>
      <div className="mb-2 flex h-5 items-center">
        <Skeleton className={`h-3 !rounded-md ${label}`} />
      </div>
      <Skeleton className="h-12 w-full" />
      {hint && (
        <div className="mt-1.5 flex h-[23px] items-center">
          <Skeleton className="h-2.5 w-20 !rounded-md" />
        </div>
      )}
    </div>
  );
}

/** a block on the dark panel */
const Veil = ({ className = "" }: { className?: string }) => <div aria-hidden className={`rounded-xl bg-white/10 ${className}`} />;

export function SignupSkeleton() {
  const q = useSearchParams();
  const login = q?.get("tab") === "login" || (q?.get("next") === "demo" && !q?.get("tab"));
  return (
    <main role="status" aria-label="Loading" className="grid min-h-screen bg-page lg:grid-cols-[minmax(0,1fr)_clamp(420px,40vw,560px)]">
      <div className="flex flex-col px-6 py-6 sm:px-10">
        <header className="flex items-center justify-between">
          {/* the logo (56 px tall) and the language switch */}
          <Skeleton className="h-14 w-[101px] !rounded-lg" />
          <Skeleton className="h-9 w-[61px] !rounded-lg" />
        </header>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          {/* the two tabs */}
          <Skeleton className="h-[50px] w-full" />
          <div className="mt-8 space-y-5">
            {login ? (
              <>
                <Field label="w-36" />
                <Field label="w-20" />
                <div className="flex h-5 items-center">
                  <Skeleton className="h-3 w-28 !rounded-md" />
                </div>
                <div className="flex h-4 items-center justify-center">
                  <Skeleton className="h-2.5 w-44 !rounded-md" />
                </div>
              </>
            ) : (
              <>
                <Field label="w-40" />
                <Field label="w-24" />
                <Field label="w-20" />
                <Field label="w-20" hint />
              </>
            )}
            {/* the main button, and under "create" the line about the terms (one line in Arabic, two in English) */}
            <Skeleton className="h-12 w-full" />
            {!login && (
              <div className="flex flex-col items-center justify-center gap-[13px] py-1.5">
                <Skeleton className="h-2.5 w-11/12 !rounded-md" />
                <Skeleton className="hidden h-2.5 w-1/4 !rounded-md ltr:block" />
              </div>
            )}
          </div>
          {/* "or", then Google and "Continue without an account" */}
          <div className="mt-6 flex h-4 items-center gap-3">
            <span className="h-px flex-1 bg-fg/15" />
            <Skeleton className="h-2.5 w-4 !rounded" />
            <span className="h-px flex-1 bg-fg/15" />
          </div>
          <Skeleton className="mt-6 h-12 w-full" />
          <Skeleton className="mt-3 h-12 w-full" />
        </div>
      </div>
      {/* the dark panel (SignupPanel.tsx: its frame, colour and glow): the label, the two-line title, the card, the caption
          and the three story bars */}
      <aside aria-hidden className="sp sticky top-3 m-3 ms-0 hidden h-[calc(100vh-24px)] min-h-[620px] flex-col items-center overflow-hidden rounded-[28px] bg-page px-9 pb-[30px] pt-10 [isolation:isolate] lg:flex">
        <div className="flex w-full max-w-[440px] flex-1 flex-col items-center">
          <Veil className="mt-[23px] h-[27px] w-[167px] !rounded-full" />
          <div className="mt-4 flex h-[101px] flex-col items-center justify-center gap-5">
            <Veil className="h-[30px] w-[290px] !rounded-lg" />
            <Veil className="h-[30px] w-[110px] !rounded-lg" />
          </div>
          <Veil className="mt-8 h-[493px] w-full max-w-[400px] !rounded-[24px]" />
          <Veil className="mt-7 h-[22px] w-[151px] !rounded-md" />
        </div>
        <div className="flex gap-1">
          <Veil className="h-1 w-[76px] !rounded-full" />
          <Veil className="h-1 w-[76px] !rounded-full" />
          <Veil className="h-1 w-[76px] !rounded-full" />
        </div>
      </aside>
    </main>
  );
}
