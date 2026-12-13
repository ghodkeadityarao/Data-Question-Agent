import type { Series } from "../chart";

const format = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

function Bars({ series }: { series: Series }) {
  const top = Math.max(...series.points.map((p) => p.value)) || 1;
  return (
    <ul className="bars">
      {series.points.map((p) => (
        <li key={p.label}>
          <span>{p.label}</span>
          <svg aria-hidden="true" preserveAspectRatio="none">
            <rect height="100%" width={`${(p.value / top) * 100}%`} rx="3" />
          </svg>
          <span className="num">{format(p.value)}</span>
        </li>
      ))}
    </ul>
  );
}

function Line({ series }: { series: Series }) {
  const values = series.points.map((p) => p.value);
  const low = Math.min(0, ...values);
  const span = Math.max(...values) - low || 1;
  const xy = values.map((v, i) => `${(i / (values.length - 1)) * 600},${150 - ((v - low) / span) * 140}`);
  const first = series.points[0];
  const last = series.points[series.points.length - 1];
  return (
    <figure className="line">
      <figcaption className="small">Highest: {format(Math.max(...values))}</figcaption>
      <svg viewBox="0 0 600 160" preserveAspectRatio="none" aria-hidden="true">
        <polyline points={xy.join(" ")} />
      </svg>
      <div className="axis small">
        <span>{first.label}</span>
        <span>{last.label}</span>
      </div>
    </figure>
  );
}

export default function Chart({ series }: { series: Series }) {
  return (
    <div role="img" aria-label={`${series.kind} chart of ${series.valueName} by ${series.labelName}`}>
      {series.kind === "bar" ? <Bars series={series} /> : <Line series={series} />}
    </div>
  );
}
