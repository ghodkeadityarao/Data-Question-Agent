const KEY = "dqa.history";
export const MAX_SAVED = 20;

export function loadHistory(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(saved) ? saved.filter((q) => typeof q === "string").slice(0, MAX_SAVED) : [];
  } catch {
    return [];
  }
}

export function saveHistory(questions: string[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(questions));
  } catch {
    // Storage can be blocked or full; the history then lasts until the page is closed.
  }
}

/** Newest first, without repeats. */
export const remember = (history: string[], question: string) =>
  [question, ...history.filter((q) => q !== question)].slice(0, MAX_SAVED);
