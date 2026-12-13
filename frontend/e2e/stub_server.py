"""The real service and database with a scripted stand-in for the model, for the end-to-end test. Needs no API key."""
import os
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))

import uvicorn  # noqa: E402

from app.agent import Agent  # noqa: E402
from app.limits import RateLimiter  # noqa: E402
from app.main import DB_PATH, create_app  # noqa: E402

BY_CATEGORY = ("SELECT p.category, ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue FROM order_items oi "
               "JOIN products p ON p.id = oi.product_id GROUP BY p.category ORDER BY revenue DESC")


class Stub:
    name = "stub (scripted, not a language model)"

    def next_step(self, question, history, observations):
        time.sleep(0.3)                                  # long enough to see each step arrive
        if "delete" in question.lower():
            if not observations:
                return {"action": "sql", "query": "DELETE FROM orders"}
            return {"action": "refuse", "reason": "I can only read the store data, not change it."}
        if not observations:
            return {"action": "sql", "query": BY_CATEGORY}
        return {"action": "answer", "text": f"{observations[-1]['rows'][0][0]} earns the most."}


if __name__ == "__main__":
    app = create_app(Agent(DB_PATH, Stub()), limiter=RateLimiter(per_minute=1000))
    uvicorn.run(app, host="127.0.0.1", port=8799, log_level="warning")
