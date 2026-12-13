import type { Answer } from "../types";
import Icon from "./Icon";

const KINDS: Record<string, [string, string]> = {
  injection: ["Blocked by the input check", "The question never reached the model."],
  empty: ["Blocked by the input check", "The question never reached the model."],
  too_long: ["Blocked by the input check", "The question never reached the model."],
  declined: ["The model declined", "The agent only reads data about this store."],
  limit: ["Step limit reached", "The loop is capped so it cannot run forever."],
  ungrounded: ["Answer withheld", "No query had run successfully to back it up."],
  secret: ["Answer withheld", "It looked like it contained a key or password."],
  private_data: ["Answer withheld", "It contained private data."],
  model_error: ["Model unavailable", "The language model did not give a usable reply."],
};

export default function Refusal({ answer }: { answer: Answer }) {
  const [title, why] = KINDS[answer.category] ?? ["Refused", ""];
  return (
    <div className="refusal" role="status">
      <strong>
        <Icon name="alert" />
        {title}
      </strong>
      <p>{answer.answer}</p>
      <p className="small">
        {why}
        {answer.queries_blocked > 0 && ` Queries blocked by the guardrails: ${answer.queries_blocked}.`}
      </p>
    </div>
  );
}
