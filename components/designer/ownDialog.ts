/* Whether one of the designer's own dialogs is open (its pop-ups, pickers, the picture editor, the leave and ask boxes):
   the keyboard keys (Ctrl/Cmd+S to save, Ctrl/Cmd+Z / Y to undo and redo) are left to it then. A dialog of the store
   inside the computer preview (its cart panel when he opens the Cart page, its menu while he edits the sidebar) is part
   of the page he is designing, not one on top of the designer, so it never blocks them: with the Cart page open,
   Ctrl+S saved nothing and said nothing (r2 PR #47). The preview's box is marked data-designer-preview. */

/* the attribute that marks the designer's preview box (Designer.tsx: data-designer-preview) */
const DESIGNER_PREVIEW = "data-designer-preview";

/** A dialog of the designer's own is open in `root` (the page): one outside the preview */
export function ownDialogOpen(root: Pick<ParentNode, "querySelectorAll">): boolean {
  return Array.from(root.querySelectorAll('[role="dialog"], [role="alertdialog"]')).some((d) => !d.closest(`[${DESIGNER_PREVIEW}]`));
}
