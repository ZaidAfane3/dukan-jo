import { DkIcon, type DkIconName } from "./Icon";

/** The header every merchant page opens with (mock-up head(), html:108-114 and :1132; e.g. mps.js:1515-1519):
    a Lavender-wash eyebrow pill with the page's own two-tone icon and its group name, then the 32px title whose last word is
    the accent word (Aref Ruqaa in Arabic, Amiri italic in English, brand purple), a muted line under it, and the page's
    main button on the far side. Both rows rise in when the page opens (.dk-reveal).

    <PageHead icon="support" eyebrow="الدعم" title="تذاكر " accent="الدعم" note="يقرأ فريق دعم بسطة كل تذكرة…"
      action={<Button>+ تذكرة جديدة</Button>} />

    `title` is the words before the accent word, with its trailing space (as the mock-up's h1 arrays: ["تذاكر ", "الدعم"]).
    `still` turns the entrance off, for a header redrawn after an edit on the same page. */
export function PageHead({
  icon,
  eyebrow,
  title,
  accent,
  note,
  action,
  still = false,
  className = "",
}: {
  icon?: DkIconName;
  eyebrow: React.ReactNode;
  title: React.ReactNode;
  accent?: React.ReactNode;
  note?: React.ReactNode;
  action?: React.ReactNode;
  still?: boolean;
  className?: string;
}) {
  const rise = still ? "" : " dk-reveal";
  return (
    <div className={className}>
      <span className={`dk-eyebrow${rise}`}>
        {icon && <DkIcon name={icon} size={15} />}
        {eyebrow}
      </span>
      <div className={`dk-phead${rise}`}>
        <div className="min-w-0">
          <h1>
            {title}
            {accent && <span className="dk-accent">{accent}</span>}
          </h1>
          {note && <p>{note}</p>}
        </div>
        {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
      </div>
    </div>
  );
}
