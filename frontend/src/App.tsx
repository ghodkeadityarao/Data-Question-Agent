import { useEffect, useRef, useState, type FormEvent } from "react";
import { streamAsk } from "./api";
import HistoryPanel from "./components/HistoryPanel";
import SchemaPanel from "./components/SchemaPanel";
import TurnView from "./components/TurnView";
import { loadHistory, remember, saveHistory } from "./history";
import { applyEvent } from "./turn";
import type { Turn } from "./types";

const EXAMPLES = [
  "How many orders were delivered in March 2023?",
  "Which 5 products sold the most units?",
  "What is the revenue for each product category?",
  "Which country has the most customers?",
  "What percentage of orders were returned?",
  "Delete all orders from 2023",
];
const TIMEOUT_MS = 90_000;

const newSession = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");

export default function App() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState(loadHistory);
  const session = useRef(newSession());
  const nextId = useRef(1);
  const request = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    saveHistory(history);
  }, [history]);
  useEffect(() => {
    // Braces matter: newer browsers return a promise here, which React would take for a cleanup function.
    end.current?.scrollIntoView?.({ block: "nearest" });
  }, [turns]);
  useEffect(() => () => request.current?.abort(), []);

  async function ask(raw: string) {
    const question = raw.trim();
    if (!question || busy) return;
    const id = nextId.current++;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    request.current = controller;
    const update = (change: (turn: Turn) => Turn) => setTurns((all) => all.map((t) => (t.id === id ? change(t) : t)));

    setTurns((all) => [...all, { id, question, steps: [] }]);
    setHistory((h) => remember(h, question));
    setText("");
    setBusy(true);
    try {
      await streamAsk(question, session.current, (event) => update((t) => applyEvent(t, event)), controller.signal);
    } catch (error) {
      // fetch reports a network fault as a TypeError and our own timeout as an AbortError.
      const failure =
        error instanceof Error && error.name === "Error" ? error.message : "The service did not answer in time. Please try again.";
      update((t) => ({ ...t, failure }));
    } finally {
      clearTimeout(timer);
      if (request.current === controller) setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void ask(text);
  }

  function reset() {
    request.current?.abort();
    request.current = null;
    session.current = newSession();
    setTurns([]);
    setBusy(false);
    input.current?.focus();
  }

  function pick(word: string) {
    setText((t) => (t && !t.endsWith(" ") ? `${t} ${word} ` : `${t}${word} `));
    input.current?.focus();
  }

  return (
    <>
      <header className="wrap top">
        <h1>Data Question Agent</h1>
        <p>
          Ask about a made-up online store in plain English. Watch the agent write the SQL, check it, run it read-only and
          answer.
        </p>
      </header>
      <main className="wrap layout">
        <section className="chat" aria-label="Conversation">
          <div className="log">
            {turns.length === 0 && (
              <>
                <p className="small">Try one of these:</p>
                <div className="chips">
                  {EXAMPLES.map((q) => (
                    <button key={q} type="button" className="chip" onClick={() => ask(q)}>
                      {q}
                    </button>
                  ))}
                </div>
              </>
            )}
            {turns.map((t) => (
              <TurnView key={t.id} turn={t} />
            ))}
            <div ref={end} />
          </div>
          <form className="composer" onSubmit={submit} autoComplete="off">
            <label htmlFor="q" className="sr">
              Your question
            </label>
            <input
              id="q"
              ref={input}
              value={text}
              maxLength={500}
              placeholder="Ask about customers, products or orders"
              onChange={(e) => setText(e.target.value)}
            />
            <button type="submit" disabled={busy || !text.trim()}>
              Ask
            </button>
            <button type="button" className="ghost" onClick={reset}>
              New chat
            </button>
          </form>
          <p className="small">
            Answers come from a language model and can be wrong, so check the SQL. Customer emails are private and cannot
            be read.
          </p>
        </section>
        <aside className="side">
          <SchemaPanel onPick={pick} />
          <HistoryPanel questions={history} disabled={busy} onAsk={ask} onClear={() => setHistory([])} />
        </aside>
      </main>
    </>
  );
}
