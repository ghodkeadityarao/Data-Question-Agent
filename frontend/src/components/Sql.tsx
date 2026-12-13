import { useState } from "react";
import { highlight } from "../highlight";

export default function Sql({ query, label }: { query: string; label: string }) {
  const [copied, setCopied] = useState(false);

  function copy() {
    navigator.clipboard
      ?.writeText(query)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => {});
  }

  return (
    <div className="sql">
      <div className="sqlbar">
        <span>{label}</span>
        <button type="button" onClick={copy}>
          {copied ? "Copied" : "Copy SQL"}
        </button>
      </div>
      <pre>
        {highlight(query).map((t, i) => (
          <span key={i} className={t.kind}>
            {t.text}
          </span>
        ))}
      </pre>
    </div>
  );
}
