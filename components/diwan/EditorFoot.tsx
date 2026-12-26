"use client";

import type { SaveState } from "../saveState";
import { ChangedMeanwhile } from "./ChangedMeanwhile";
import { DeletedMeanwhile } from "./saveFail";
import { Btn, SaveBtn, useT } from "./ui";

/** The end of the pages' and the pop-ups' editor: what went wrong, then Save and Cancel. `onNewer`: loads what another
    staff member saved meanwhile (null when nobody did). */
export function EditorFoot({ err, gone, onNewer, save, editing, onCancel }: { err: string; gone: boolean; onNewer: (() => void) | null; save: SaveState; editing: boolean; onCancel: () => void }) {
  const t = useT();
  return (
    <>
      {err && <p role="alert" className="text-sm font-semibold text-red-600">{err}</p>}
      {gone && <DeletedMeanwhile />}
      {onNewer && <p><ChangedMeanwhile onLoad={onNewer} /></p>}
      <div className="flex flex-wrap gap-2">
        <SaveBtn type="submit" state={save}>{editing ? t("Save changes", "حفظ التعديلات") : t("Save as draft", "حفظ كمسودة")}</SaveBtn>
        <Btn kind="ghost" type="button" onClick={onCancel}>{t("Cancel", "إلغاء")}</Btn>
      </div>
    </>
  );
}
