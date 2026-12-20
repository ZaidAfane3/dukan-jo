/* r2 PR #47: Ctrl/Cmd+S (and undo / redo) in the designer is left to a dialog of the designer's own, never blocked by
   the store's own dialogs inside the computer preview (its cart panel on the Cart page, its menu): with the Cart page
   open, Ctrl+S saved nothing and said nothing. */
import { describe, expect, it } from "vitest";
import { ownDialogOpen } from "./ownDialog";

/* a page as the designer's document: each dialog, and whether it sits inside the preview box */
const page = (dialogs: { inPreview: boolean }[]) => ({
  querySelectorAll: (sel: string) => {
    expect(sel).toContain('[role="dialog"]');
    expect(sel).toContain('[role="alertdialog"]');
    return dialogs.map((d) => ({ closest: (s: string) => (d.inPreview && s === "[data-designer-preview]" ? {} : null) })) as unknown as NodeListOf<Element>;
  },
});

describe("the designer's keys and the dialogs on the page", () => {
  it("the store's cart panel or menu inside the preview never blocks them", () => {
    expect(ownDialogOpen(page([]))).toBe(false);
    expect(ownDialogOpen(page([{ inPreview: true }]))).toBe(false);
    expect(ownDialogOpen(page([{ inPreview: true }, { inPreview: true }]))).toBe(false);
  });

  it("a dialog of the designer's own does, with or without one in the preview", () => {
    expect(ownDialogOpen(page([{ inPreview: false }]))).toBe(true);
    expect(ownDialogOpen(page([{ inPreview: true }, { inPreview: false }]))).toBe(true);
  });
});
