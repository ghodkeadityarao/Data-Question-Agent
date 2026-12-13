import Icon from "./Icon";

interface Props {
  questions: string[];
  disabled: boolean;
  onAsk: (question: string) => void;
  onClear: () => void;
}

export default function HistoryPanel({ questions, disabled, onAsk, onClear }: Props) {
  return (
    <section className="panel" aria-labelledby="history-title">
      <h2 id="history-title">
        <Icon name="clock" />
        History
      </h2>
      {questions.length === 0 ? (
        <p className="small">Questions you ask are saved in this browser.</p>
      ) : (
        <>
          <ul className="history">
            {questions.map((q) => (
              <li key={q}>
                <button type="button" disabled={disabled} onClick={() => onAsk(q)} title="Ask again">
                  {q}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="ghost" onClick={onClear}>
            Clear history
          </button>
        </>
      )}
    </section>
  );
}
