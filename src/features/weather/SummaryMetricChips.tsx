export interface MetricChip {
  value: string;
  label: string;
}

export interface SummaryMetricChipsProps {
  chips: MetricChip[];
  onOpen: () => void;
}

/** Vier Kennzahlen-Chips (Wind, Luftfeuchte, UV, AQI); Klick öffnet Details. */
export function SummaryMetricChips({ chips, onOpen }: SummaryMetricChipsProps) {
  return (
    <div className="metric-chips" role="group" aria-label="Kennzahlen">
      {chips.map((chip) => (
        <button
          key={chip.label}
          type="button"
          className="metric-chip"
          onClick={onOpen}
          aria-label={`${chip.label}: ${chip.value}`}
        >
          <span className="metric-chip__value">{chip.value}</span>
          <span className="metric-chip__label">{chip.label}</span>
        </button>
      ))}
    </div>
  );
}
