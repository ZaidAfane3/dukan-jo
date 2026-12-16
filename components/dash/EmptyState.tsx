import Link from "next/link";
import { isValidElement } from "react";
import { DkIcon, type DkIconName } from "./Icon";
import { dkBtn } from "./Button";

/** What the empty state's one button does: a click or a link. Its label is the page's own words, «+» included. */
export type EmptyAction = { label: React.ReactNode; onClick?: () => void; href?: string; disabled?: boolean };

/** The one empty state of the whole app (owner, 16 Dec 2026: «when the page is empty for anything use this, we always use
    this way»), drawn as the Discounts page's empty page: a big rounded Silver card filling the width, a two-tone 48px icon
    in the middle, one muted line (or a bold title and a line) and, when the page has one, the main dark «+ …» button under
    it. Each page keeps its own icon, words and action; without an action there is no button. The look is in
    app/globals.css (.dk-empty), nowhere else.

    - `icon`: a dashboard icon name, or a page's own two-tone icon (an element)
    - `action`: { label, onClick | href } (drawn as the main dark pill), or an element for a special button
      (a StatefulButton, a file picker…), which should use dkBtn("ink") to look the same
    - `compact`: the same card, smaller, for a small "nothing here" inside another card or a narrow column

    <EmptyState icon="tickets" title="لا توجد تذاكر بعد" hint="افتح تذكرة إذا احتجت مساعدة في متجرك."
      action={{ label: "+ تذكرة جديدة", onClick: openNew }} /> */
export function EmptyState({
  icon,
  title,
  hint,
  action,
  compact = false,
  className = "",
  live = false,
}: {
  icon?: DkIconName | React.ReactElement;
  title?: React.ReactNode;
  hint?: React.ReactNode;
  action?: EmptyAction | React.ReactElement | false | null;
  compact?: boolean;
  className?: string;
  /** announce it to screen readers when it appears in place of results (a search or a filter with nothing) */
  live?: boolean;
}) {
  let button: React.ReactNode = null;
  if (action && isValidElement(action)) button = action;
  else if (action && typeof action === "object" && "label" in action) {
    const a = action as EmptyAction;
    const cls = dkBtn("ink", compact ? "sm" : "md");
    button = a.href ? (
      <Link href={a.href} className={cls}>
        {a.label}
      </Link>
    ) : (
      <button type="button" className={cls} onClick={a.onClick} disabled={a.disabled}>
        {a.label}
      </button>
    );
  }
  return (
    <div className={`dk-empty${compact ? " dk-empty--compact" : ""}${className ? ` ${className}` : ""}`} role={live ? "status" : undefined}>
      {icon && <span className="dk-empty-icon">{typeof icon === "string" ? <DkIcon name={icon as DkIconName} size={compact ? 32 : 48} /> : icon}</span>}
      {title && <h3>{title}</h3>}
      {hint && <p>{hint}</p>}
      {button}
    </div>
  );
}
