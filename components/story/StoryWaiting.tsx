"use client";

import type { Lang } from "../content";
import { STORY } from "./storyContent";
import { hasDraft } from "./storyDraft";
import { useShownStore, useStory } from "./useStory";

/** On the sign-up form: the store he put together on the landing page, waiting to move into the account he is making.
    Nothing when he came here without one. */
export function StoryWaiting({ lang }: { lang: Lang }) {
  const { draft } = useStory();
  const store = useShownStore(draft, lang);
  if (!hasDraft(draft)) return null;
  const t = STORY.signup;
  const name = draft.name.trim();
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-silver bg-card p-3">
      {draft.products.length > 0 ? (
        <span className="flex shrink-0">
          {store.products.map((p) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={p.id} src={p.image} alt="" className="-ms-4 h-12 w-12 rounded-xl border-2 border-card object-cover first:ms-0" style={{ objectPosition: p.focus }} />
          ))}
        </span>
      ) : (
        <span aria-hidden className="h-12 w-12 shrink-0 rounded-xl" style={{ background: store.color }} />
      )}
      <span className="min-w-0">
        <b className="block truncate text-sm">{name ? t.title[lang].replace("{name}", name) : t.titleNoName[lang]}</b>
        <span className="block text-xs text-muted">{t.body[lang]}</span>
      </span>
    </div>
  );
}
