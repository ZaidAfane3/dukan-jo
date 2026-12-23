/* components/foldText.ts foldText, for a search inside the database: a column folded the same way as the words typed. */
import { foldText } from "@/components/foldText";

/* what foldText drops: accents, tashkeel, Quranic marks, the dagger alef, tatweel and the invisible direction marks */
const DROPPED = "[\\u0300-\\u036f\\u0610-\\u061a\\u064b-\\u065f\\u0670\\u06d6-\\u06ed\\u0640\\u061c\\u200b-\\u200f\\u2066-\\u2069]";
const FROM = "ٱٲٳةى٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹";
const TO = "اااهي01234567890123456789";

/** A text column folded for comparing (SQL; `col`: only a column's name, never something typed) */
export const foldSql = (col: string): string => `translate(regexp_replace(lower(normalize(${col}, NFKD)), '${DROPPED}', '', 'g'), '${FROM}', '${TO}')`;

/** What was typed as a LIKE value: anywhere in the text, its %, _ and \ taken as ordinary letters */
export const likeOf = (s: string) => `%${s.replace(/[\u0000-\u001f\u007f]/g, "").replace(/[\\%_]/g, (c) => "\\" + c)}%`;

/** What was typed, folded, as the LIKE value of foldSql columns */
export const foldLike = (q: string): string => likeOf(foldText(q) || q);
