import type { StreamEvent, Turn } from "./types";

/** The turn after one more event from the server. */
export function applyEvent(turn: Turn, event: StreamEvent): Turn {
  switch (event.type) {
    case "thinking":
      return { ...turn, steps: [...turn.steps, { step: event.step }] };
    case "sql":
    case "checked": {
      const { type: _, ...change } = event;
      return { ...turn, steps: turn.steps.map((s) => (s.step === event.step ? { ...s, ...change } : s)) };
    }
    case "final": {
      const { type: _, ...answer } = event;
      // A last step with no query was only the model writing its answer.
      return { ...turn, steps: turn.steps.filter((s) => s.query !== undefined), answer };
    }
    case "failed":
      return { ...turn, failure: event.detail };
  }
}
