import type { ReactNode } from "react";

export default function PageHeader({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
  return (
    <section className="border-b border-navy-100 bg-gradient-to-b from-navy-50/70 to-white">
      <div className="container-x py-10 sm:py-14">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="h1 mt-2 max-w-3xl">{title}</h1>
        {children && <div className="lead mt-3 max-w-3xl">{children}</div>}
      </div>
    </section>
  );
}
