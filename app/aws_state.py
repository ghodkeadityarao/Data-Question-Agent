"""The same limits and chat memory as limits.py and SessionStore, kept in one DynamoDB table.

Lambda runs many short-lived copies of the service, so anything held in memory would be reset or split between them.
The table has a string key `pk` and expires items on the `expires` attribute (see infra/).
"""
import hashlib
import json
import logging
import time
from datetime import datetime, timezone


def _count(table, key, limit, expires):
    """Add one to the counter at `key` unless it has reached `limit`. The check and the add are one atomic write."""
    try:
        table.update_item(
            Key={"pk": key},
            UpdateExpression="ADD hits :one SET expires = :expires",
            ConditionExpression="attribute_not_exists(hits) OR hits < :limit",
            ExpressionAttributeValues={":one": 1, ":limit": limit, ":expires": int(expires)})
        return True
    except Exception as e:
        if type(e).__name__ != "ConditionalCheckFailedException":
            logging.exception("could not read the counter")     # refuse, so a fault cannot spend without a limit
        return False


class DynamoRateLimiter:
    """At most `per_minute` requests per address in each clock minute."""

    def __init__(self, table, per_minute=15):
        self.table, self.per_minute = table, per_minute

    def allow(self, key, now=None):
        now = time.time() if now is None else now
        who = hashlib.sha256(key.encode()).hexdigest()[:24]      # the address itself is not stored
        return _count(self.table, f"rate#{who}#{int(now // 60)}", self.per_minute, now + 120)


class DynamoDailyBudget:
    """At most `limit` questions per UTC day across all visitors."""

    def __init__(self, table, limit=1000):
        self.table, self.limit = table, limit

    def take(self, today=None):
        today = today or datetime.now(timezone.utc).date()
        return _count(self.table, f"budget#{today.isoformat()}", self.limit, time.time() + 2 * 86400)


class DynamoSessions:
    """The last few turns of each chat, forgotten an hour after the last question."""

    def __init__(self, table, max_turns=6, ttl=3600):
        self.table, self.max_turns, self.ttl = table, max_turns, ttl

    def history(self, sid):
        try:
            item = self.table.get_item(Key={"pk": f"session#{sid}"}).get("Item")
            if not item or item["expires"] < time.time():        # DynamoDB removes expired items late
                return []
            return [tuple(turn) for turn in json.loads(item["turns"])]
        except Exception:
            logging.exception("could not read the chat memory")
            return []

    def add(self, sid, q, a):
        turns = (self.history(sid) + [(q, a)])[-self.max_turns:]
        try:
            self.table.put_item(Item={"pk": f"session#{sid}", "turns": json.dumps(turns),
                                      "expires": int(time.time() + self.ttl)})
        except Exception:
            logging.exception("could not save the chat memory")
