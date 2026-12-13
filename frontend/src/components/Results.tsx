import { useState } from "react";
import { chartFor } from "../chart";
import type { Cell } from "../types";
import Chart from "./Chart";

interface Sort {
  column: number;
  down: boolean;
}

export function sortRows(rows: Cell[][], { column, down }: Sort): Cell[][] {
  return [...rows].sort((a, b) => {
    const x = a[column];
    const y = b[column];
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1; // NULLs stay last
    const order = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
    return down ? -order : order;
  });
}

export default function Results({ columns, rows, truncated }: { columns: string[]; rows: Cell[][]; truncated: boolean }) {
  const series = chartFor(columns, rows);
  const [view, setView] = useState<"chart" | "table">(series ? "chart" : "table");
  const [sort, setSort] = useState<Sort | null>(null);
  const shown = sort ? sortRows(rows, sort) : rows;

  return (
    <section className="results" aria-label="Result">
      <div className="bar">
        <span className="label">
          Rows ({rows.length}){truncated && `: only the first ${rows.length} are shown (row limit)`}
        </span>
        {series && (
          <span className="views">
            {(["chart", "table"] as const).map((v) => (
              <button key={v} type="button" className="ghost" aria-pressed={view === v} onClick={() => setView(v)}>
                {v === "chart" ? "Chart" : "Table"}
              </button>
            ))}
          </span>
        )}
      </div>
      {series && view === "chart" ? (
        <Chart series={series} />
      ) : (
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                {columns.map((name, i) => (
                  <th key={i} aria-sort={sort?.column === i ? (sort.down ? "descending" : "ascending") : "none"}>
                    <button type="button" onClick={() => setSort({ column: i, down: sort?.column === i && !sort.down })}>
                      {name}
                      {sort?.column === i && <span aria-hidden="true">{sort.down ? " ▼" : " ▲"}</span>}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((row, i) => (
                <tr key={i}>
                  {row.map((v, j) => (
                    <td key={j}>{v === null ? "NULL" : v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
