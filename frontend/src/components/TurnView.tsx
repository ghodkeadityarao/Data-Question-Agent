import type { Turn } from "../types";
import Refusal from "./Refusal";
import Results from "./Results";
import Steps from "./Steps";

export default function TurnView({ turn }: { turn: Turn }) {
  const { answer, failure } = turn;
  return (
    <article className="turn">
      <p className="q">{turn.question}</p>
      <div className="a">
        <Steps steps={turn.steps} running={!answer && !failure} />
        {failure && (
          <p className="failure" role="alert">
            {failure}
          </p>
        )}
        {answer?.refused && <Refusal answer={answer} />}
        {answer && !answer.refused && (
          <>
            <p className="answer">{answer.answer}</p>
            <Results columns={answer.columns} rows={answer.rows} truncated={answer.truncated} />
          </>
        )}
      </div>
    </article>
  );
}
