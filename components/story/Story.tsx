"use client";

import { useEffect, useRef, useState } from "react";
import { Hero } from "../Hero";
import { usePrefs } from "../Prefs";
import { ProductsPage } from "./StoryDash";
import { KindStep, LinkStep, LookStep, PayStep, ProductsStep } from "./StorySteps";
import { StoryStore, type StoreScene } from "./StoryStore";
import { useShownStore, useStory } from "./useStory";

/* The landing page's story: the visitor names his store (Hero.tsx), and that same store stays beside the page while he
   scrolls and says what it sells, gives it a link, products, a colour and ways to pay (StorySteps.tsx). While he adds products
   his dashboard's Products page stands in its place (StoryDash.tsx), where they really go. StoryJordan.tsx and StoryAsk.tsx carry
   on with the same store. The step in the middle of the screen decides what the store shows. */

/* the step beside which the Products page shows */
const PRODUCTS_SCENE = 3;
const STEPS = [
  { id: "story-kind", Step: KindStep },
  { id: "story-link", Step: LinkStep },
  { id: "story-products", Step: ProductsStep },
  { id: "story-look", Step: LookStep },
  { id: "story-pay", Step: PayStep },
];

export function Story() {
  const { lang } = usePrefs();
  const { draft, change } = useStory();
  const store = useShownStore(draft, lang);
  const [scene, setScene] = useState<StoreScene>(0);
  const box = useRef<HTMLElement>(null);

  useEffect(() => {
    const parts = [...(box.current?.querySelectorAll<HTMLElement>("[data-step]") ?? [])];
    if (!("IntersectionObserver" in window)) return;
    /* a line across the screen, a little under its middle (on a phone the store covers the top): the step on it is the one shown */
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setScene(Number((e.target as HTMLElement).dataset.step) as StoreScene)), { rootMargin: "-62% 0px -37% 0px" });
    parts.forEach((p) => io.observe(p));
    return () => io.disconnect();
  }, []);

  return (
    <section ref={box} className="st" id="story">
      <div className="wrap st-grid">
        <div className="st-hero" data-step={0}>
          <Hero />
        </div>
        <div className={`st-stage${scene === PRODUCTS_SCENE ? " is-dash" : ""}`}>
          <StoryStore store={store} lang={lang} scene={scene} />
          <ProductsPage store={store} lang={lang} on={scene === PRODUCTS_SCENE} />
        </div>
        <div className="st-steps">
          {STEPS.map(({ id, Step }, i) => (
            <div key={id} id={id} className={`st-step${scene === i + 1 ? " is-now" : ""}`} data-step={i + 1}>
              <div className="st-body">
                <Step lang={lang} draft={draft} change={change} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
