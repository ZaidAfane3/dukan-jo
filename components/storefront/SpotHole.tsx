"use client";

/* In the designer: the open settings point at a part of the store that is empty or hidden. It gets a dashed place with what
   will show there, so he sees where his change goes (customers never see it). A Purple text edge on the
   Lavender tint, with Dark words, like the designer's editing frame. */
export function SpotHole({ spot, text, className = "" }: { spot: string; text: string; className?: string }) {
  return (
    <span data-spot={spot} className={`inline-flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-lavender-tint px-3 py-1.5 text-xs font-bold text-fg ${className}`}>
      {text}
    </span>
  );
}

/* the words of those places */
export const holeWords = {
  en: { links: "Your links will show here", tagline: "Your short line will show here", bar: "The announcement bar is off: it will show here when you turn it on", column: "This column is hidden: it will show here when you show it", license: "Your license will show here", about: "Your store description will show here" },
  ar: { links: "ستظهر روابطك هنا", tagline: "سيظهر سطرك القصير هنا", bar: "الشريط الإعلاني مخفي، وسيظهر هنا عند تفعيله", column: "هذا العمود مخفي، وسيظهر هنا عند إظهاره", license: "ستظهر رخصتك هنا", about: "سيظهر وصف متجرك هنا" },
};
