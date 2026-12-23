"""FastAPI service: the built React page, POST /ask, POST /ask/stream, GET /schema, GET /health."""
import json
import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, PlainTextResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .agent import Agent
from .aws_state import DynamoDailyBudget, DynamoRateLimiter, DynamoSessions
from .limits import DailyBudget, RateLimiter
from .llm import BedrockLLM, GeminiLLM, NoModel
from .sqlguard import schema_text

HERE = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.environ.get("DB_PATH", os.path.join(HERE, "..", "data", "store.db"))
STATIC = os.path.join(HERE, "..", "frontend", "dist")          # made by `npm run build` in frontend/
CSP = ("default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; "
       "base-uri 'none'; form-action 'none'; frame-ancestors 'none'")


class AskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000, description="A question about the store data.")
    session_id: str | None = Field(default=None, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")


class AskResponse(BaseModel):
    answer: str
    refused: bool
    category: str = ""
    sql: str = ""
    columns: list[str] = []
    rows: list[list] = []
    truncated: bool = False
    steps: int = 0
    queries_run: int = 0
    queries_blocked: int = 0


def response_for(r):
    return AskResponse(answer=r.answer, refused=r.refused, category=r.category, sql=r.sql, columns=r.columns,
                       rows=r.rows, truncated=r.truncated, steps=r.steps, queries_run=r.queries_run,
                       queries_blocked=r.queries_blocked)


def build_llm():
    """LLM_PROVIDER=bedrock uses Amazon Bedrock. Otherwise Gemini if there is a key, else no model."""
    if os.environ.get("LLM_PROVIDER") == "bedrock":
        return BedrockLLM(schema_text(DB_PATH))
    return GeminiLLM(schema_text(DB_PATH)) if os.environ.get("GEMINI_API_KEY") else NoModel()


def build_state():
    """Limits and chat memory in DynamoDB when LIMITS_TABLE is set, otherwise (None, None, None) for in-memory ones."""
    name = os.environ.get("LIMITS_TABLE")
    if not name:
        return None, None, None
    import boto3
    table = boto3.resource("dynamodb").Table(name)
    return (DynamoRateLimiter(table, int(os.environ.get("REQUESTS_PER_MINUTE", 15))),
            DynamoDailyBudget(table, int(os.environ.get("QUESTIONS_PER_DAY", 1000))),
            DynamoSessions(table))


def build_agent(sessions=None):
    agent = Agent(DB_PATH, build_llm())
    if sessions:
        agent.sessions = sessions
    return agent


def client_key(request, trust_proxy, on_lambda=False):
    """The visitor's address. Behind one trusted proxy, the last X-Forwarded-For entry is the one the proxy added.
    On Lambda the web adapter passes AWS's own record of the request, which the visitor cannot set."""
    if on_lambda:
        try:
            return json.loads(request.headers["x-amzn-request-context"])["http"]["sourceIp"]
        except (KeyError, ValueError, TypeError):
            pass
    if trust_proxy:
        forwarded = request.headers.get("x-forwarded-for", "")
        if forwarded:
            return forwarded.split(",")[-1].strip()
    return request.client.host if request.client else "unknown"


def create_app(agent=None, limiter=None, budget=None, trust_proxy=None):
    trust_proxy = os.environ.get("TRUST_PROXY") == "1" if trust_proxy is None else trust_proxy
    on_lambda = "AWS_LAMBDA_FUNCTION_NAME" in os.environ
    shared_limiter, shared_budget, sessions = build_state()
    limiter = limiter or shared_limiter or RateLimiter(int(os.environ.get("REQUESTS_PER_MINUTE", 15)))
    budget = budget or shared_budget or DailyBudget(int(os.environ.get("QUESTIONS_PER_DAY", 1000)))

    @asynccontextmanager
    async def lifespan(app):
        app.state.agent = agent or build_agent(sessions)
        yield

    app = FastAPI(title="Data question agent", version="0.2.0", lifespan=lifespan)

    @app.middleware("http")
    async def security_headers(request, call_next):
        response = await call_next(request)
        response.headers["Content-Security-Policy"] = CSP
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        return response

    @app.get("/", include_in_schema=False)
    def page():
        index = os.path.join(STATIC, "index.html")
        if not os.path.exists(index):
            return PlainTextResponse("The front end is not built. Run `npm ci && npm run build` in frontend/.", 503)
        return FileResponse(index)

    @app.get("/health")
    def health():
        return {"status": "ok", "backend": app.state.agent.llm.name}

    @app.get("/schema")
    def schema():
        return {"tables": [line for line in schema_text(DB_PATH).splitlines()]}

    def take_quota(request):
        if not limiter.allow(client_key(request, trust_proxy, on_lambda)):
            raise HTTPException(429, "Too many questions from your address. Please wait a minute.")
        if not budget.take():
            raise HTTPException(429, "Today's question budget has been used up. Please try again tomorrow.")

    @app.post("/ask", response_model=AskResponse)
    def ask(req: AskRequest, request: Request):
        take_quota(request)
        return response_for(app.state.agent.ask(req.question, req.session_id))

    @app.post("/ask/stream")
    def ask_stream(req: AskRequest, request: Request):
        """The same loop as /ask, sent as one JSON object per line while it runs."""
        take_quota(request)

        def lines():
            try:
                for event, data in app.state.agent.run(req.question, req.session_id):
                    body = response_for(data).model_dump() if event == "final" else data
                    yield json.dumps({"type": event, **body}) + "\n"
            except Exception:                        # the status line is already sent, so report it in the stream
                logging.exception("stream failed")
                yield json.dumps({"type": "failed", "detail": "Something went wrong. Please try again."}) + "\n"

        return StreamingResponse(lines(), media_type="application/x-ndjson",
                                 headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

    app.mount("/assets", StaticFiles(directory=os.path.join(STATIC, "assets"), check_dir=False), name="assets")
    return app


app = create_app()
