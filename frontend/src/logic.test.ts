import { streamAsk } from "./api";
import { chartFor } from "./chart";
import { highlight } from "./highlight";
import { loadHistory, MAX_SAVED, remember, saveHistory } from "./history";
import { applyEvent } from "./turn";
import type { StreamEvent, Turn } from "./types";

const answer = {
  answer: "200 customers",
  refused: false,
  category: "",
  sql: "SELECT 1",
  columns: ["n"],
  rows: [[200]],
  truncated: false,
  steps: 2,
  queries_run: 1,
  queries_blocked: 0,
};
const turn: Turn = { id: 1, question: "q", steps: [] };

describe("applyEvent", () => {
  const apply = (events: StreamEvent[]) => events.reduce(applyEvent, turn);

  it("builds up one step at a time", () => {
    const t = apply([
      { type: "thinking", step: 1 },
      { type: "sql", step: 1, query: "SELECT 1" },
    ]);
    expect(t.steps).toEqual([{ step: 1, query: "SELECT 1" }]);
  });

  it("drops the answering step, which has no query", () => {
    const t = apply([
      { type: "thinking", step: 1 },
      { type: "sql", step: 1, query: "SELECT 1" },
      { type: "checked", step: 1, status: "passed", error: "", rows: 1 },
      { type: "thinking", step: 2 },
      { type: "final", ...answer },
    ]);
    expect(t.steps).toHaveLength(1);
    expect(t.answer?.answer).toBe("200 customers");
  });

  it("records a failure from the server", () => {
    expect(apply([{ type: "failed", detail: "broke" }]).failure).toBe("broke");
  });
});

describe("streamAsk", () => {
  const reply = (chunks: string[], status = 200) => {
    const body = new ReadableStream({
      start(c) {
        chunks.forEach((x) => c.enqueue(new TextEncoder().encode(x)));
        c.close();
      },
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body, { status })));
  };
  const collect = async () => {
    const seen: StreamEvent[] = [];
    await streamAsk("q", "s", (e) => seen.push(e));
    return seen;
  };
  afterEach(() => vi.unstubAllGlobals());

  it("joins lines that arrive split across chunks", async () => {
    reply(['{"type":"think', 'ing","step":1}\n{"type":"fail', 'ed","detail":"x"}\n']);
    expect((await collect()).map((e) => e.type)).toEqual(["thinking", "failed"]);
  });

  it("rejects a stream that ends without a result", async () => {
    reply(['{"type":"thinking","step":1}\n']);
    await expect(collect()).rejects.toThrow("ended before the answer");
  });

  it("passes on the server's rate limit message", async () => {
    reply(['{"detail":"Please wait a minute."}'], 429);
    await expect(collect()).rejects.toThrow("Please wait a minute.");
  });
});

describe("chartFor", () => {
  it("draws bars for names and numbers", () => {
    const s = chartFor(["product", "units"], [["Lamp", 5], ["Mug", 9]]);
    expect(s).toMatchObject({ kind: "bar", labelName: "product", valueName: "units" });
  });

  it("draws a line in date order for months", () => {
    const s = chartFor(["month", "revenue"], [["2024-02", 8], ["2024-01", 3]]);
    expect(s?.kind).toBe("line");
    expect(s?.points.map((p) => p.label)).toEqual(["2024-01", "2024-02"]);
  });

  it("treats a numeric year column as the label, not an id", () => {
    expect(chartFor(["year", "orders"], [[2023, 700], [2024, 800]])?.valueName).toBe("orders");
    expect(chartFor(["name", "customer_id"], [["a", 1], ["b", 2]])).toBeNull();
  });

  it("keeps a table when a chart would mislead or add nothing", () => {
    expect(chartFor(["n"], [[200]])).toBeNull();
    expect(chartFor(["name", "city"], [["a", "x"], ["b", "y"]])).toBeNull();
    expect(chartFor(["name", "change"], [["a", -1], ["b", 2]])).toBeNull();
    expect(chartFor(["name", "n"], [["a", 1], ["a", 2]])).toBeNull();
  });
});

describe("history", () => {
  it("keeps the newest first, without repeats, up to the limit", () => {
    expect(remember(["a", "b"], "b")).toEqual(["b", "a"]);
    const full = Array.from({ length: MAX_SAVED }, (_, i) => `q${i}`);
    expect(remember(full, "new")).toHaveLength(MAX_SAVED);
  });

  it("survives a reload and ignores broken storage", () => {
    saveHistory(["a"]);
    expect(loadHistory()).toEqual(["a"]);
    localStorage.setItem("dqa.history", "{not json");
    expect(loadHistory()).toEqual([]);
  });
});

describe("highlight", () => {
  const sql = "SELECT COUNT(*) AS n FROM orders WHERE status = 'returned' LIMIT 5";

  it("colours keywords, functions, strings and numbers", () => {
    const tokens = highlight(sql);
    const of = (kind: string) => tokens.filter((t) => t.kind === kind).map((t) => t.text);
    expect(of("keyword")).toEqual(["SELECT", "AS", "FROM", "WHERE", "LIMIT"]);
    expect(of("function")).toEqual(["COUNT"]);
    expect(of("string")).toEqual(["'returned'"]);
    expect(of("number")).toEqual(["5"]);
  });

  it("never changes the text", () => {
    for (const q of [sql, "select 'it''s', t1.x\nfrom t1", "-- <b>x</b> ; é"]) {
      expect(highlight(q).map((t) => t.text).join("")).toBe(q);
    }
  });
});
