import type { CSSProperties, ReactNode } from "react";
import { currencyWord, moneyText } from "./moneyText";

/* An amount with its currency, drawn: the one component for every price, total and figure whose number and currency have
   looks of their own. The number first, then the currency (owner, 23 Dec 2026), read in the currency's own direction
   wherever it stands: "46.00 JOD" keeps its order on an Arabic page, «46.00 د.أ» on an English one. `num`: the number drawn another way (one that counts up); `fixed`: always two decimals (moneyText.ts). */
export function Jod({ n = 0, num, lang, fixed = false, className, style, curAs: Cur = "small", curClass, curStyle, numAs: Num = "bdi", numClass, numStyle }: {
  n?: number;
  num?: ReactNode;
  lang: "ar" | "en";
  fixed?: boolean;
  className?: string;
  style?: CSSProperties;
  curAs?: "small" | "span";
  curClass?: string;
  curStyle?: CSSProperties;
  numAs?: "bdi" | "b" | "span";
  numClass?: string;
  numStyle?: CSSProperties;
}) {
  return (
    <span dir={lang === "ar" ? "rtl" : "ltr"} className={className} style={style}>
      <Num dir="ltr" className={numClass} style={numStyle}>{num ?? moneyText(n, { fixed })}</Num>{" "}
      <Cur className={curClass} style={curStyle}>{currencyWord(lang)}</Cur>
    </span>
  );
}
