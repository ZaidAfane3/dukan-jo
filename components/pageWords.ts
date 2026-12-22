import { visibleLength } from "./safe";

/* One language's boxes in the page editor (InfoPages.tsx): the title, how long the text is, and the title the box opened
   with (a new policy opens with the template's title in it) */
export type PageSide = { title: string; text: number; opened: string };

/** Whether he wrote the page in this language: it has a text, or a title of his. On a page not saved yet, the template's
    title he left as it came, with no text, is nothing written: the page is not made in that language. With a text it is
    the page's title like one he typed. */
export function sideWritten(s: PageSide, isNew: boolean): boolean {
  return s.text > 0 || (visibleLength(s.title) > 0 && !(isNew && s.title === s.opened));
}
