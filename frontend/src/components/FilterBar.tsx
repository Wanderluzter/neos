import { FILTER_LABELS } from "../types";
import type { FilterKey, FilterOptions } from "../types";
import type { NewsFilters } from "../api";

const ORDER: FilterKey[] = ["source", "category", "author", "sentiment", "intention", "verification_label", "status"];

export function FilterBar({
  options,
  value,
  onChange,
}: {
  options: FilterOptions | null;
  value: NewsFilters;
  onChange: (next: NewsFilters) => void;
}) {
  const activeCount = Object.values(value).filter(Boolean).length;

  return (
    <div className="filterbar">
      {ORDER.map((key) => {
        const choices = options?.[key] ?? [];
        return (
          <select
            key={key}
            className="filterbar__select"
            value={value[key] ?? ""}
            onChange={(e) => onChange({ ...value, [key]: e.target.value || undefined })}
            disabled={choices.length === 0}
          >
            <option value="">{FILTER_LABELS[key]}</option>
            {choices.map((choice) => (
              <option key={choice} value={choice}>
                {choice}
              </option>
            ))}
          </select>
        );
      })}
      <input
        type="date"
        className="filterbar__date"
        value={value.date_from ?? ""}
        onChange={(e) => onChange({ ...value, date_from: e.target.value || undefined })}
        title="Data inicial"
      />
      <span className="filterbar__date-sep">até</span>
      <input
        type="date"
        className="filterbar__date"
        value={value.date_to ?? ""}
        onChange={(e) => onChange({ ...value, date_to: e.target.value || undefined })}
        title="Data final"
      />
      {activeCount > 0 && (
        <button className="filterbar__clear" onClick={() => onChange({})}>
          Limpar filtros ({activeCount})
        </button>
      )}
    </div>
  );
}
