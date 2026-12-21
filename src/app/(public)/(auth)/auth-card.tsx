import type * as React from "react";

export function AuthCard({
  title,
  lead,
  children,
  footer,
}: {
  title: string;
  lead?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-6 shadow-soft sm:p-8">
      <h1 className="text-2xl">{title}</h1>
      {lead && <p className="mt-3 text-muted-foreground">{lead}</p>}
      <div className="mt-6">{children}</div>
      {footer && <div className="mt-6 border-t border-border pt-5 text-sm">{footer}</div>}
    </div>
  );
}

export function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="status"
      className="mb-5 rounded-lg border border-tip-border bg-tip p-4 text-tip-foreground"
    >
      {children}
    </p>
  );
}
