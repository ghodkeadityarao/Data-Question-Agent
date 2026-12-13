import type { Cell } from "./types";

export interface Series {
  kind: "bar" | "line";
  labelName: string;
  valueName: string;
  points: { label: string; value: number }[];
}

const DATE = /^\d{4}(-\d{2}){0,2}$/;
const ID = /(^|_)id$/i;
const PERIOD = /year|month|date|day|quarter/i;

/** What to draw for a result, or null when a table says it better. */
export function chartFor(columns: string[], rows: Cell[][]): Series | null {
  if (rows.length < 2 || rows.length > 30) return null;
  const numeric = columns.map((_, i) => rows.every((r) => typeof r[i] === "number"));
  let label = columns.findIndex((_, i) => rows.every((r) => typeof r[i] === "string"));
  if (label < 0) label = columns.findIndex((name, i) => numeric[i] && PERIOD.test(name));
  if (label < 0) return null;
  let value = -1;
  columns.forEach((name, i) => {
    if (i !== label && numeric[i] && !ID.test(name)) value = i;
  });
  if (value < 0) return null;

  const points = rows.map((r) => ({ label: String(r[label]), value: r[value] as number }));
  if (new Set(points.map((p) => p.label)).size !== points.length) return null;
  const overTime = PERIOD.test(columns[label]) || points.every((p) => DATE.test(p.label));
  if (!overTime && points.some((p) => p.value < 0)) return null;
  if (overTime) points.sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  return { kind: overTime ? "line" : "bar", labelName: columns[label], valueName: columns[value], points };
}
