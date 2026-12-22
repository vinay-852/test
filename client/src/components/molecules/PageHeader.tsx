import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  action?: ReactNode;
  breadcrumb?: string;
}

export function PageHeader({ title, description, action, breadcrumb }: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        {breadcrumb ? <p className="text-small text-faint">{breadcrumb}</p> : null}
        <h1 className="text-h1 font-extrabold tracking-tight text-ink">{title}</h1>
        {description ? <p className="mt-0.5 text-body text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
