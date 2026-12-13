import type { Step } from "../types";
import Icon from "./Icon";
import Sql from "./Sql";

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
        <li key={s.step} className={s.status ?? "running"}>
          <span className="dot">{s.status && <Icon name={s.status === "passed" ? "check" : "cross"} />}</span>
          {s.query === undefined ? (
            <p className="pending">Writing the next step…</p>
          ) : (
            <>
              <Sql query={s.query} label={`Query ${s.step}`} />
              <p className={`verdict ${s.status ?? "pending"}`}>{verdict(s)}</p>
            </>
          )}
        </li>
      ))}
    </ol>
  );
}
