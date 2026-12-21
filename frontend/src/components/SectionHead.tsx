import type { ReactNode } from "react";

/** Título de seção no estilo de jornal: nome em serifa e um fio até a margem. */
export function SectionHead({ title, note }: { title: string; note?: ReactNode }) {
  return (
    <div className="section-head">
      <h2 className="section-head__title">{title}</h2>
      <span className="section-head__rule" aria-hidden="true" />
      {note && <span className="section-head__note">{note}</span>}
    </div>
  );
}
