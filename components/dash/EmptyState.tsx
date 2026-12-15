import { DkIcon, type DkIconName } from "./Icon";

/** An empty list (mock-up mps.js:452-454, :1494): a two-tone 48px icon, a 16px bold title, a muted hint (380px at most)
    and, when there is one, the main espresso pill button with «+» (e.g. «لا توجد تذاكر بعد» / «+ تذكرة جديدة»).

    <EmptyState icon="tickets" title="لا توجد تذاكر بعد" hint="افتح تذكرة إذا احتجت مساعدة في متجرك."
      action={<Button>+ تذكرة جديدة</Button>} /> */
export function EmptyState({ icon, title, hint, action, className = "" }: { icon?: DkIconName; title: React.ReactNode; hint?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={`dk-empty ${className}`}>
      {icon && <DkIcon name={icon} size={48} />}
      <h3>{title}</h3>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}
