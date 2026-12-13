import { useEffect, useState } from "react";
import Icon from "./Icon";

export interface Table {
  name: string;
  columns: { name: string; type: string }[];
}

/** "orders(id INTEGER, status TEXT)" as sent by GET /schema. */
export function parseTable(line: string): Table {
  const open = line.indexOf("(");
  const columns = line
    .slice(open + 1, -1)
    .split(", ")
    .map((part) => {
      const [name, type = ""] = part.split(" ");
      return { name, type };
    });
  return { name: line.slice(0, open), columns };
}

export default function SchemaPanel({ onPick }: { onPick: (word: string) => void }) {
  const [tables, setTables] = useState<Table[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch("/schema")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((d: { tables: string[] }) => setTables(d.tables.map(parseTable)))
      .catch(() => setFailed(true));
  }, []);

  return (
    <section className="panel" aria-labelledby="schema-title">
      <h2 id="schema-title">
        <Icon name="database" />
        The database
      </h2>
      <p className="small">Made-up data for 2023 and 2024. Click a name to add it to your question.</p>
      {failed && <p className="small">The table list could not be loaded.</p>}
      {!failed && !tables && <p className="small">Loading tables…</p>}
      <ul className="tables">
        {tables?.map((t) => (
          <li key={t.name}>
            <button type="button" className="tablename" onClick={() => onPick(t.name)}>
              <Icon name="table" />
              {t.name}
            </button>
            <ul>
              {t.columns.map((c) => (
                <li key={c.name}>
                  <button type="button" onClick={() => onPick(`${t.name}.${c.name}`)} aria-label={`${c.name} ${c.type} in ${t.name}`}>
                    {c.name} <span className="type">{c.type}</span>
                  </button>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
