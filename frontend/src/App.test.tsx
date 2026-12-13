import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import type { StreamEvent } from "./types";

const final: StreamEvent = {
  type: "final",
  answer: "The lamp sold most.",
  refused: false,
  category: "",
  sql: "SELECT name, units FROM t",
  columns: ["name", "units"],
  rows: [["Lamp", 9], ["Mug", 5]],
  truncated: false,
  steps: 2,
  queries_run: 1,
  queries_blocked: 0,
};

/** A fake server whose /ask/stream reply is written line by line from the test. */
function server() {
  let stream!: ReadableStreamDefaultController<Uint8Array>;
  const bodies: { question: string; session_id: string }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/schema") return Response.json({ tables: ["orders(id INTEGER, status TEXT)"] });
      bodies.push(JSON.parse(String(init?.body)));
      return new Response(new ReadableStream({ start: (c) => void (stream = c) }));
    }),
  );
  return {
    bodies,
    send: (event: StreamEvent) => act(async () => stream.enqueue(new TextEncoder().encode(JSON.stringify(event) + "\n"))),
    close: () => act(async () => stream.close()),
  };
}

afterEach(() => vi.unstubAllGlobals());

const ask = async (question: string) => {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Your question"), question);
  await user.click(screen.getByRole("button", { name: "Ask" }));
  return user;
};

it("shows the query, then the check, then the answer as they arrive", async () => {
  const api = server();
  render(<App />);
  await ask("Which sold most?");
  expect(screen.getByText("Sending your question…")).toBeInTheDocument();

  await api.send({ type: "thinking", step: 1 });
  await api.send({ type: "sql", step: 1, query: "SELECT name, units FROM t" });
  expect(screen.getByText("Running the safety check…")).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Result" })).not.toBeInTheDocument();

  await api.send({ type: "checked", step: 1, status: "passed", error: "", rows: 2 });
  expect(screen.getByText("Passed the safety check, 2 rows")).toBeInTheDocument();

  await api.send(final);
  await api.close();
  expect(screen.getByText("The lamp sold most.")).toBeInTheDocument();
  expect(screen.getByRole("img", { name: "bar chart of units by name" })).toBeInTheDocument();
});

it("switches to a table that sorts by a column", async () => {
  const api = server();
  render(<App />);
  const user = await ask("Which sold most?");
  await api.send(final);
  await api.close();

  await user.click(screen.getByRole("button", { name: "Table" }));
  const first = () => within(screen.getAllByRole("row")[1]).getAllByRole("cell")[0].textContent;
  expect(first()).toBe("Lamp");
  await user.click(screen.getByRole("button", { name: "units" }));
  expect(first()).toBe("Mug");
  await user.click(screen.getByRole("button", { name: /units/ }));
  expect(first()).toBe("Lamp");
});

it("explains why a query was blocked and why a request was refused", async () => {
  const api = server();
  render(<App />);
  await ask("Delete the orders");
  await api.send({ type: "thinking", step: 1 });
  await api.send({ type: "sql", step: 1, query: "DELETE FROM orders" });
  await api.send({ type: "checked", step: 1, status: "blocked", error: "Only SELECT queries are allowed.", rows: 0 });
  await api.send({ ...final, answer: "I only read data.", refused: true, category: "declined", queries_blocked: 1 });
  await api.close();

  expect(screen.getByText("Blocked: Only SELECT queries are allowed.")).toBeInTheDocument();
  const refusal = screen.getByRole("status");
  expect(refusal).toHaveTextContent("The model declined");
  expect(refusal).toHaveTextContent("Queries blocked by the guardrails: 1.");
});

it("says when the rows were cut at the limit", async () => {
  const api = server();
  render(<App />);
  await ask("All items");
  await api.send({ ...final, truncated: true });
  await api.close();
  expect(screen.getByRole("region", { name: "Result" })).toHaveTextContent("only the first 2 are shown (row limit)");
});

it("shows an error when the stream is cut off", async () => {
  const api = server();
  render(<App />);
  await ask("Anything");
  await api.close();
  expect(await screen.findByRole("alert")).toHaveTextContent("ended before the answer");
});

it("adds a clicked table or column to the question", async () => {
  server();
  const user = userEvent.setup();
  render(<App />);
  await user.click(await screen.findByRole("button", { name: "orders" }));
  await user.click(screen.getByRole("button", { name: "status TEXT in orders" }));
  expect(screen.getByLabelText("Your question")).toHaveValue("orders orders.status ");
});

it("saves questions and asks one again in a new session", async () => {
  const api = server();
  const user = userEvent.setup();
  render(<App />);
  await ask("How many orders?");
  await api.send(final);
  await api.close();

  await user.click(screen.getByRole("button", { name: "New chat" }));
  const history = screen.getByRole("region", { name: "History" });
  await user.click(within(history).getByRole("button", { name: "How many orders?" }));
  expect(api.bodies.map((b) => b.question)).toEqual(["How many orders?", "How many orders?"]);
  expect(api.bodies[0].session_id).not.toBe(api.bodies[1].session_id);
});

it("survives a browser whose scrollIntoView returns a promise", async () => {
  Element.prototype.scrollIntoView = vi.fn(() => Promise.resolve()) as unknown as Element["scrollIntoView"];
  const api = server();
  render(<App />);
  await ask("Anything");
  await api.send(final);
  await api.close();
  expect(screen.getByText("The lamp sold most.")).toBeInTheDocument();
  delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
});

it("does not scroll the page before a question is asked", () => {
  const scroll = vi.fn();
  Element.prototype.scrollIntoView = scroll;
  server();
  render(<App />);
  expect(scroll).not.toHaveBeenCalled();
  delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
});
