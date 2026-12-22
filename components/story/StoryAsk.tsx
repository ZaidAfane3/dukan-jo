"use client";

import { Arrow, useAppLink, useMagnetic } from "../Nav";
import { usePrefs } from "../Prefs";
import { linkAttrs } from "../siteContent";
import { KINDS, STORY } from "./storyContent";
import { hasDraft } from "./storyDraft";
import { Awning, PayMarks } from "./StoryStore";
import { useShownStore, useStory, wordsOn } from "./useStory";

/* The end of the story: his store with everything he entered listed, and the account that keeps it. Each line he left
   empty leads back to its step. */
export function StoryAsk() {
  const { lang } = usePrefs();
  const { draft } = useStory();
  const store = useShownStore(draft, lang);
  const t = STORY.ask;
  const appLink = useAppLink();
  const magnet = useMagnetic<HTMLAnchorElement>();
  const any = hasDraft(draft);
  const sells = [...KINDS.filter((k) => draft.kinds.includes(k.id)).map((k) => k.name[lang]), draft.sells.trim()].filter(Boolean);
  const add = (step: string) => <a className="sa-add" href={`#${step}`}>{t.add[lang]}</a>;
  return (
    <section className="sa" id="story-save" style={{ "--c": store.color, "--on": wordsOn(store.color) } as React.CSSProperties}>
      <div className="wrap sa-in">
        <div className="sa-words">
          <h2 className="h2">{draft.name.trim() ? t.title[lang].replace("{name}", draft.name.trim()) : t.titleNoName[lang]}</h2>
          <p className="lead">{(any ? t.body : t.bodyEmpty)[lang]}</p>
          <div className="actions">
            <a ref={magnet} className="btn btn--fill btn--lg" {...linkAttrs(appLink("/signup"))}>
              {t.go[lang]}
              <Arrow />
            </a>
          </div>
        </div>
        <div className="sa-card">
          <Awning />
          <div className="sa-list">
            <p>{t.kept[lang]}</p>
            <dl>
              <div>
                <dt>{t.name[lang]}</dt>
                <dd>{draft.name.trim() || add("story")}</dd>
              </div>
              <div>
                <dt>{t.kind[lang]}</dt>
                <dd>{sells.length ? sells.join(lang === "ar" ? "، " : ", ") : add("story-kind")}</dd>
              </div>
              <div>
                <dt>{t.link[lang]}</dt>
                <dd>{draft.slug ? <bdi dir="ltr">bastah.co/{draft.slug}</bdi> : add("story-link")}</dd>
              </div>
              <div>
                <dt>{t.products[lang]}</dt>
                <dd>
                  {draft.products.length ? (
                    <span className="sa-pics">
                      {store.products.map((p) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={p.id} src={p.image} alt={p.name} width={44} height={44} style={{ objectPosition: p.focus }} />
                      ))}
                    </span>
                  ) : (
                    add("story-products")
                  )}
                </dd>
              </div>
              <div>
                <dt>{t.look[lang]}</dt>
                <dd>{draft.color ? <i className="sa-dot" role="img" aria-label={draft.color} /> : add("story-look")}</dd>
              </div>
              <div>
                <dt>{t.pay[lang]}</dt>
                <dd>
                  {draft.pays?.length ? (
                    <span className="sa-pays">
                      {draft.pays.map((w) => (
                        <span key={w}>
                          <span className="sr-only">{STORY.pay[w][lang]}</span>
                          <PayMarks way={w} />
                        </span>
                      ))}
                    </span>
                  ) : (
                    add("story-pay")
                  )}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
