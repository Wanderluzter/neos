import { useEffect, useMemo, useState } from "react";
import { fetchCalendar, fetchDigest } from "../api";
import type { CalendarResponse, DigestResponse } from "../types";

type Mode = "week" | "month";

function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function startOfWeek(d: Date): Date {
  const date = new Date(d);
  const day = (date.getDay() + 6) % 7; // segunda = 0
  date.setDate(date.getDate() - day);
  date.setHours(0, 0, 0, 0);
  return date;
}

function addDays(d: Date, n: number): Date {
  const date = new Date(d);
  date.setDate(date.getDate() + n);
  return date;
}

function addMonths(d: Date, n: number): Date {
  const date = new Date(d);
  date.setMonth(date.getMonth() + n);
  return date;
}

/** Grid de 6 semanas (42 dias) cobrindo o mês, começando na segunda-feira da
 * semana que contém o dia 1 — inclui dias do mês anterior/seguinte pra
 * preencher as bordas, como qualquer calendário mensal. */
function monthGrid(anchor: Date): Date[] {
  const firstOfMonth = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const gridStart = startOfWeek(firstOfMonth);
  return Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
}

function weekGrid(anchor: Date): Date[] {
  const start = startOfWeek(anchor);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

const WEEKDAY_LABELS = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];

const VERIFICATION_DOT: Record<string, string> = {
  verificavel: "dot--verified",
  nao_verificavel: "dot--unverified",
  inconclusivo: "dot--inconclusive",
};

export function CalendarView() {
  const [mode, setMode] = useState<Mode>("month");
  const [anchor, setAnchor] = useState(new Date());
  const [data, setData] = useState<CalendarResponse>({});
  const [loading, setLoading] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [digest, setDigest] = useState<DigestResponse | null>(null);
  const [digestLoading, setDigestLoading] = useState(false);

  const days = useMemo(() => (mode === "month" ? monthGrid(anchor) : weekGrid(anchor)), [mode, anchor]);
  const rangeStart = toISODate(days[0]);
  const rangeEnd = toISODate(days[days.length - 1]);
  const currentMonth = anchor.getMonth();
  const todayISO = toISODate(new Date());

  useEffect(() => {
    setLoading(true);
    fetchCalendar(rangeStart, rangeEnd)
      .then(setData)
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangeStart, rangeEnd]);

  function selectDay(dateISO: string) {
    setSelectedDate(dateISO);
    setDigestLoading(true);
    fetchDigest(dateISO)
      .then(setDigest)
      .finally(() => setDigestLoading(false));
  }

  function navigate(step: number) {
    setAnchor((prev) => (mode === "month" ? addMonths(prev, step) : addDays(prev, step * 7)));
  }

  const headerLabel =
    mode === "month"
      ? anchor.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })
      : `${days[0].toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })} – ${days[6].toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}`;

  return (
    <div className="calendar">
      <div className="calendar__toolbar">
        <div className="calendar__nav">
          <button className="btn" onClick={() => navigate(-1)}>
            ‹
          </button>
          <span className="calendar__label">{headerLabel}</span>
          <button className="btn" onClick={() => navigate(1)}>
            ›
          </button>
          <button
            className="filterbar__clear"
            onClick={() => {
              setAnchor(new Date());
            }}
          >
            hoje
          </button>
        </div>
        <div className="calendar__mode">
          <button className={`tab ${mode === "week" ? "tab--active" : ""}`} onClick={() => setMode("week")}>
            Semana
          </button>
          <button className={`tab ${mode === "month" ? "tab--active" : ""}`} onClick={() => setMode("month")}>
            Mês
          </button>
        </div>
      </div>

      <div className="calendar__weekdays">
        {WEEKDAY_LABELS.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>

      <div className={`calendar__grid calendar__grid--${mode}`}>
        {days.map((day) => {
          const iso = toISODate(day);
          const items = data[iso] ?? [];
          const isOutside = mode === "month" && day.getMonth() !== currentMonth;
          const isToday = iso === todayISO;
          return (
            <button
              key={iso}
              className={`calendar__day ${isOutside ? "calendar__day--outside" : ""} ${
                selectedDate === iso ? "calendar__day--selected" : ""
              } ${isToday ? "calendar__day--today" : ""}`}
              onClick={() => selectDay(iso)}
            >
              <span className="calendar__day-number">{day.getDate()}</span>
              <span className="calendar__day-list">
                {items.slice(0, 30).map((item) => (
                  <span key={item.id} className="calendar__day-item">
                    <span className={`dot ${VERIFICATION_DOT[item.ai_verification_label ?? ""] ?? ""}`} />
                    {item.title}
                  </span>
                ))}
                {items.length === 0 && !loading && <span className="calendar__day-empty">—</span>}
              </span>
              {items.length > 0 && <span className="calendar__day-count">{items.length}</span>}
            </button>
          );
        })}
      </div>

      {selectedDate && (
        <section className="digest">
          <h3 className="sources__section-title">
            Resumo de {new Date(`${selectedDate}T12:00:00`).toLocaleDateString("pt-BR", {
              day: "2-digit",
              month: "long",
            })}{" "}
            por tópico {digestLoading && <span className="analysis-table__loading">carregando…</span>}
          </h3>
          <p className="sources__hint">
            Ordenado pela confiança de verificação dentro de cada assunto — não é um resumo narrativo novo, é a
            triagem que já existe pra cada notícia, reorganizada por relevância.
          </p>
          {!digestLoading && digest && Object.keys(digest).length === 0 && (
            <p className="feed__empty">Nenhuma notícia classificada nesse dia ainda.</p>
          )}
          <div className="digest__categories">
            {digest &&
              Object.entries(digest).map(([category, items]) => (
                <div key={category} className="digest__category">
                  <h4 className="sources__group-title">{category}</h4>
                  <ul className="digest__list">
                    {items.map((item) => (
                      <li key={item.id} className="digest__item">
                        <a href={item.link} target="_blank" rel="noreferrer" className="digest__item-title">
                          {item.title}
                        </a>
                        <span className="digest__item-meta">
                          {item.source}
                          {item.ai_confidence != null ? ` · ${Math.round(item.ai_confidence * 100)}% confiança` : ""}
                          {item.ai_verification_label ? ` · ${item.ai_verification_label}` : ""}
                        </span>
                        {item.ai_summary && <p className="digest__item-summary">{item.ai_summary}</p>}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
