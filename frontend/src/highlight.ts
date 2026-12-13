export interface Token {
  kind: "keyword" | "function" | "string" | "number" | "plain";
  text: string;
}

const KEYWORDS = new Set(
  ("select from where join left right inner outer on group by order having limit offset as and or not in is null like between " +
    "case when then else end with recursive union all distinct asc desc exists delete update insert into drop table").split(" "),
);
const PARTS = /('(?:[^']|'')*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)(?=(\s*\()?)|([\s\S])/g;

/** Split SQL into coloured parts. Joined back together they are exactly the input. */
export function highlight(sql: string): Token[] {
  const tokens: Token[] = [];
  const add = (kind: Token["kind"], text: string) => {
    const last = tokens[tokens.length - 1];
    if (kind === "plain" && last?.kind === "plain") last.text += text;
    else tokens.push({ kind, text });
  };
  for (const [whole, string, number, word, call] of sql.matchAll(PARTS)) {
    if (string) add("string", whole);
    else if (number) add("number", whole);
    else if (word && KEYWORDS.has(word.toLowerCase())) add("keyword", whole);
    else if (word && call) add("function", whole);
    else add("plain", whole);
  }
  return tokens;
}
