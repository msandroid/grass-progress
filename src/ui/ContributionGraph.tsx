import { useMemo } from "react";
import type { CalendarDay, CalendarMetric, GrassLevel } from "../core/types";
import type { UiDictionary } from "./i18n";

interface ContributionGraphProps {
  days: CalendarDay[];
  selectedYear: number | "rolling";
  metric: CalendarMetric;
  onChangeMetric: (metric: CalendarMetric) => void;
  dict: UiDictionary;
}

interface GridCell {
  date: string;
  value: number;
  level: GrassLevel;
  outsideRange: boolean;
}

const METRICS: CalendarMetric[] = ["all", "code", "assets", "tasks"];

export function ContributionGraph({
  days,
  selectedYear,
  metric,
  onChangeMetric,
  dict
}: ContributionGraphProps) {
  const { weeks, monthLabels, totalCount, periodLabel } = useMemo(() => {
    const dayLookup = new Map<string, CalendarDay>();
    for (const d of days) dayLookup.set(d.date, d);

    let rangeStart: Date;
    let rangeEnd: Date;
    let label: string;

    if (selectedYear === "rolling") {
      const latestStr = days[days.length - 1]?.date;
      rangeEnd = latestStr ? parseUtcDate(latestStr) : new Date();
      rangeStart = new Date(rangeEnd);
      rangeStart.setUTCDate(rangeEnd.getUTCDate() - 364);
      label = dict.lastYearOption;
    } else {
      rangeStart = new Date(Date.UTC(selectedYear, 0, 1));
      rangeEnd = new Date(Date.UTC(selectedYear, 11, 31));
      label = dict.formatYearLabel(selectedYear);
    }

    // Align grid start to Sunday (0) and grid end to Saturday (6)
    const gridStart = new Date(rangeStart);
    gridStart.setUTCDate(rangeStart.getUTCDate() - rangeStart.getUTCDay());

    const gridEnd = new Date(rangeEnd);
    gridEnd.setUTCDate(rangeEnd.getUTCDate() + (6 - rangeEnd.getUTCDay()));

    const rawValues: number[] = [];
    const tempCells: Array<{ date: string; value: number; outside: boolean }> = [];

    const cursor = new Date(gridStart);
    let sum = 0;
    while (cursor <= gridEnd) {
      const iso = cursor.toISOString().slice(0, 10);
      const outside = cursor < rangeStart || cursor > rangeEnd;
      const entry = dayLookup.get(iso);
      const val = outside || !entry ? 0 : entry[metric];
      if (!outside) {
        sum += val;
        if (val > 0) rawValues.push(val);
      }
      tempCells.push({ date: iso, value: val, outside });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    const maxPositive = rawValues.length > 0 ? Math.max(...rawValues) : 1;

    const computedWeeks: GridCell[][] = [];
    const computedMonths: Array<{ weekIndex: number; text: string }> = [];
    let prevMonth = -1;

    for (let i = 0; i < tempCells.length; i += 7) {
      const slice = tempCells.slice(i, i + 7);
      const weekIndex = computedWeeks.length;

      const firstInRange = slice.find((c) => !c.outside);
      if (firstInRange) {
        const m = Number(firstInRange.date.slice(5, 7)) - 1;
        if (m !== prevMonth) {
          computedMonths.push({ weekIndex, text: dict.months[m] });
          prevMonth = m;
        }
      }

      computedWeeks.push(
        slice.map((c) => ({
          date: c.date,
          value: c.value,
          outsideRange: c.outside,
          level: c.outside ? 0 : valueToQuartileLevel(c.value, maxPositive)
        }))
      );
    }

    return {
      weeks: computedWeeks,
      monthLabels: computedMonths,
      totalCount: sum,
      periodLabel: label
    };
  }, [days, selectedYear, metric, dict]);

  const monthByWeek = new Map<number, string>();
  for (const m of monthLabels) {
    // Avoid label collision when adjacent weeks cross month boundary on week 0/1
    if (!monthByWeek.has(m.weekIndex - 1)) {
      monthByWeek.set(m.weekIndex, m.text);
    }
  }

  return (
    <section className="gp-card">
      <div className="gp-card-header">
        <h2 className="gp-card-title">
          {dict.formatContributionSummary(totalCount, periodLabel)}
        </h2>

        <div className="gp-metric-tabs">
          {METRICS.map((m) => (
            <button
              key={m}
              type="button"
              className={`gp-metric-tab ${metric === m ? "is-active" : ""}`}
              onClick={() => onChangeMetric(m)}
            >
              {dict.metricLabels[m]}
            </button>
          ))}
        </div>
      </div>

      <div className="gp-calendar-scroll">
        <div
          className="gp-calendar-months"
          style={{
            gridTemplateColumns: `30px repeat(${weeks.length}, 12px)`
          }}
        >
          <span />
          {weeks.map((_, wIdx) => (
            <span key={wIdx}>{monthByWeek.get(wIdx) ?? ""}</span>
          ))}
        </div>

        <div className="gp-calendar-body">
          <div className="gp-calendar-weekdays">
            <span />
            <span>{dict.weekdays.mon}</span>
            <span />
            <span>{dict.weekdays.wed}</span>
            <span />
            <span>{dict.weekdays.fri}</span>
            <span />
          </div>

          <div className="gp-calendar-weeks">
            {weeks.map((week, wIdx) => (
              <div key={wIdx} className="gp-calendar-week">
                {week.map((cell) => (
                  <div
                    key={cell.date}
                    className={`gp-day-cell grass-lv-${cell.level} ${
                      cell.outsideRange ? "is-outside" : ""
                    }`}
                    title={
                      cell.outsideRange
                        ? ""
                        : dict.formatDayTooltip(
                            cell.date,
                            cell.value,
                            dict.metricLabels[metric]
                          )
                    }
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="gp-legend-bar">
        <span className="gp-card-meta">{dict.calendarHeading}</span>
        <div className="gp-legend-group">
          <span>{dict.legendLess}</span>
          <span className="gp-legend-swatch grass-lv-0" />
          <span className="gp-legend-swatch grass-lv-1" />
          <span className="gp-legend-swatch grass-lv-2" />
          <span className="gp-legend-swatch grass-lv-3" />
          <span className="gp-legend-swatch grass-lv-4" />
          <span>{dict.legendMore}</span>
        </div>
      </div>
    </section>
  );
}

function parseUtcDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

function valueToQuartileLevel(value: number, maxPositive: number): GrassLevel {
  if (value <= 0) return 0;
  const r = value / Math.max(maxPositive, 1);
  if (r <= 0.25) return 1;
  if (r <= 0.5) return 2;
  if (r <= 0.75) return 3;
  return 4;
}
