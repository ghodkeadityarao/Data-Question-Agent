import type { Step } from "../types";

const rowCount = (n: number) => `${n} ${n === 1 ? "row" : "rows"}`;

function verdict(step: Step): string {
  if (step.status === "passed") return `Passed the safety check, ${rowCount(step.rows ?? 0)}`;
  if (step.status === "blocked") return `Blocked: ${step.error}`;
  if (step.status === "error") return `SQL error: ${step.error}`;
  return "Running the safety check…";
}

/** The loop as it happens: the SQL the model wrote, then what the guard said about it. */
export default function Steps({ steps, running }: { steps: Step[]; running: boolean }) {
  if (!steps.length) return running ? <p className="pending">Sending your question…</p> : null;
  return (
    <ol className="steps">
      {steps.map((s) => (
        <li key={s.step}>
          {s.query === undefined ? (
            <p className="pending">Writing the next step…</p>
          ) : (
            <>
              <div className="label">Query {s.step}</div>
              <pre>{s.query}</pre>
              <p className={`verdict ${s.status ?? "pending"}`}>{verdict(s)}</p>
            </>
          )}
        </li>
      ))}
    </ol>
  );
}
