import type { StreamEvent } from "./types";

const CUT_OFF = "The connection ended before the answer arrived. Please try again.";

/** Ask a question and call onEvent for each line as it arrives. Rejects with a message fit to show. */
export async function streamAsk(
  question: string,
  sessionId: string,
  onEvent: (event: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch("/ask/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, session_id: sessionId }),
    signal,
  });
  if (!response.ok || !response.body) {
    if (response.status === 429) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.detail || "Too many questions. Please wait a moment.");
    }
    throw new Error("That question could not be sent. Please shorten or rephrase it.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffered = "";
  let finished = false;
  const emit = (line: string) => {
    if (!line.trim()) return;
    const event = JSON.parse(line) as StreamEvent;
    finished ||= event.type === "final" || event.type === "failed";
    onEvent(event);
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffered += decoder.decode(value, { stream: true });
    const lines = buffered.split("\n");
    buffered = lines.pop()!;
    lines.forEach(emit);
  }
  emit(buffered + decoder.decode());
  if (!finished) throw new Error(CUT_OFF);
}
