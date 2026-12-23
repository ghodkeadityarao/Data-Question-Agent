"""The AWS pieces with stand-ins for Bedrock and DynamoDB: no account, network or boto3 needed."""
import json
import time
from datetime import date

from fastapi.testclient import TestClient

from app.agent import Agent
from app.aws_state import DynamoDailyBudget, DynamoRateLimiter, DynamoSessions
from app.llm import BedrockLLM, NoModel, parse_move
from app.main import DB_PATH as DB, client_key, create_app


class ConditionalCheckFailedException(Exception):
    pass


class FakeTable:
    """The three DynamoDB calls used, with the counter's condition."""

    def __init__(self, broken=False):
        self.items, self.broken = {}, broken

    def update_item(self, Key, ExpressionAttributeValues, **_):
        if self.broken:
            raise ConnectionError("down")
        item = self.items.setdefault(Key["pk"], {"hits": 0})
        if item["hits"] >= ExpressionAttributeValues[":limit"]:
            raise ConditionalCheckFailedException()
        item["hits"] += 1

    def get_item(self, Key):
        return {"Item": self.items[Key["pk"]]} if Key["pk"] in self.items else {}

    def put_item(self, Item):
        self.items[Item["pk"]] = Item


class FakeBedrock:
    def __init__(self, *replies):
        self.replies, self.calls = list(replies), []

    def converse(self, **kw):
        self.calls.append(kw)
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return {"output": {"message": {"content": [{"text": reply}]}}}


def bedrock(*replies):
    client = FakeBedrock(*replies)
    return BedrockLLM("orders(id INTEGER)", client=client), client


def test_bedrock_sends_the_schema_as_the_system_prompt_and_reads_the_move():
    llm, client = bedrock('```json\n{"action": "sql", "query": "SELECT 1"}\n```')
    assert llm.next_step("How many?", [], []) == {"action": "sql", "query": "SELECT 1"}
    call = client.calls[0]
    assert "orders(id INTEGER)" in call["system"][0]["text"]
    assert "Question: How many?" in call["messages"][0]["content"][0]["text"]
    assert call["inferenceConfig"]["temperature"] == 0
    assert call["additionalModelRequestFields"]["reasoningConfig"] == {"type": "enabled", "maxReasoningEffort": "low"}
    assert "unless the question says to leave some out" in call["system"][0]["text"]
    assert "still exist in the table" not in call["system"][0]["text"]


def test_bedrock_failure_is_an_error_move_with_a_reason():
    llm, _ = bedrock(PermissionError("no access to model"), PermissionError("no access to model"))
    assert llm.next_step("q", [], []) == {"action": "error"}
    assert "PermissionError" in llm.last_error and "no access" in llm.last_error


def test_bedrock_retries_one_unreadable_reply():
    llm, client = bedrock("I think so", '{"action": "refuse", "reason": "no"}')
    assert llm.next_step("q", [], [])["action"] == "refuse" and len(client.calls) == 2


def test_parse_move_rejects_text_without_an_object():
    try:
        parse_move("no json here")
    except ValueError:
        return
    raise AssertionError("expected a ValueError")


def test_rate_limit_is_shared_by_every_copy_of_the_service():
    table = FakeTable()
    one, two = DynamoRateLimiter(table, per_minute=2), DynamoRateLimiter(table, per_minute=2)
    assert one.allow("1.1.1.1", now=60) and two.allow("1.1.1.1", now=61)
    assert not one.allow("1.1.1.1", now=62) and not two.allow("1.1.1.1", now=63)
    assert two.allow("2.2.2.2", now=63) and one.allow("1.1.1.1", now=120)
    assert not any("1.1.1.1" in key for key in table.items)


def test_daily_budget_counts_per_day():
    budget = DynamoDailyBudget(FakeTable(), limit=1)
    assert budget.take(date(2026, 1, 1)) and not budget.take(date(2026, 1, 1)) and budget.take(date(2026, 1, 2))


def test_limits_refuse_when_the_table_cannot_be_reached():
    assert not DynamoRateLimiter(FakeTable(broken=True)).allow("x")
    assert not DynamoDailyBudget(FakeTable(broken=True)).take()


def test_sessions_keep_the_last_turns_and_forget_old_chats():
    table = FakeTable()
    sessions = DynamoSessions(table, max_turns=2)
    for i in range(4):
        sessions.add("s", f"q{i}", f"a{i}")
    assert sessions.history("s") == [("q2", "a2"), ("q3", "a3")] and sessions.history("other") == []
    table.items["session#s"]["expires"] = int(time.time()) - 1
    assert sessions.history("s") == []


class Request:
    client = None

    def __init__(self, headers):
        self.headers = headers


def test_on_lambda_the_address_comes_from_aws_not_from_the_visitor():
    headers = {"x-forwarded-for": "9.9.9.9", "x-amzn-request-context": json.dumps({"http": {"sourceIp": "3.3.3.3"}})}
    assert client_key(Request(headers), True, on_lambda=True) == "3.3.3.3"
    assert client_key(Request(headers), True) == "9.9.9.9"


def test_the_service_runs_with_shared_limits():
    table = FakeTable()
    app = create_app(Agent(DB, NoModel()), limiter=DynamoRateLimiter(table, per_minute=1),
                     budget=DynamoDailyBudget(table))
    with TestClient(app) as c:
        assert [c.post("/ask", json={"question": "hi"}).status_code for _ in range(2)] == [200, 429]
