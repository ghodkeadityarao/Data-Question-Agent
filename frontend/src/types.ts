export type Cell = string | number | null;

export interface Answer {
  answer: string;
  refused: boolean;
  category: string;
  sql: string;
  columns: string[];
  rows: Cell[][];
  truncated: boolean;
  steps: number;
  queries_run: number;
  queries_blocked: number;
}

/** One line of the /ask/stream reply. */
export type StreamEvent =
  | { type: "thinking"; step: number }
  | { type: "sql"; step: number; query: string }
  | { type: "checked"; step: number; status: "passed" | "blocked" | "error"; error: string; rows: number }
  | ({ type: "final" } & Answer)
  | { type: "failed"; detail: string };

export interface Step {
  step: number;
  query?: string;
  status?: "passed" | "blocked" | "error";
  error?: string;
  rows?: number;
}

export interface Turn {
  id: number;
  question: string;
  steps: Step[];
  answer?: Answer;
  failure?: string;
}
