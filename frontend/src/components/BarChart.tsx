export function BarChart({
  title,
  data,
  onBarClick,
  activeKey,
}: {
  title: string;
  data: Record<string, number>;
  onBarClick?: (key: string) => void;
  activeKey?: string;
}) {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  const max = entries.length > 0 ? entries[0][1] : 0;

  return (
    <div className="barchart">
      <h3 className="barchart__title">{title}</h3>
      {entries.length === 0 && <p className="barchart__empty">Sem dados ainda.</p>}
      <div className="barchart__rows">
        {entries.map(([label, count]) => (
          <button
            key={label}
            className={`barchart__row ${activeKey === label ? "barchart__row--active" : ""}`}
            onClick={() => onBarClick?.(label)}
            disabled={!onBarClick}
          >
            <span className="barchart__label">{label}</span>
            <span className="barchart__track">
              <span className="barchart__fill" style={{ width: `${max ? (count / max) * 100 : 0}%` }} />
            </span>
            <span className="barchart__count">{count}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
