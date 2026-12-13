"""LLM provider switch (CLAUDE.md §6.6): LLM_PROVIDER=sarvam | anthropic.

Each provider keeps the conversation in its own native, append-only format
(stored in agent_sessions.state), so nothing is ever rewritten between turns.
"""

import json
import logging
from dataclasses import dataclass, field
from typing import Any, Protocol

import httpx

from app.core.config import get_settings
from app.core.errors import AppError

log = logging.getLogger(__name__)


@dataclass(frozen=True)
class ToolSpec:
    name: str
    description: str
    parameters: dict[str, Any]


@dataclass
class ToolCall:
    id: str
    name: str
    arguments: dict[str, Any]


@dataclass
class LLMReply:
    text: str | None
    tool_calls: list[ToolCall] = field(default_factory=list)
    native: Any = None  # provider-native assistant message to append to history
    refused: bool = False


class Provider(Protocol):
    name: str

    def user_message(self, text: str) -> list[dict[str, Any]]: ...
    def tool_results(
        self, results: list[tuple[ToolCall, dict[str, Any]]]
    ) -> list[dict[str, Any]]: ...
    async def complete(
        self,
        system: str,
        history: list[dict[str, Any]],
        tools: list[ToolSpec],
        max_tokens: int = 800,
    ) -> LLMReply: ...


def _loads(s: str | None) -> dict[str, Any]:
    try:
        v = json.loads(s or "{}")
        return v if isinstance(v, dict) else {}
    except json.JSONDecodeError:
        return {}


class SarvamProvider:
    """Sarvam chat completions v2 (OpenAI-compatible tool calling)."""

    name = "sarvam"
    url = "https://api.sarvam.ai/v2/chat/completions"

    def user_message(self, text: str) -> list[dict[str, Any]]:
        return [{"role": "user", "content": text}]

    def tool_results(self, results: list[tuple[ToolCall, dict[str, Any]]]) -> list[dict[str, Any]]:
        return [
            {
                "role": "tool",
                "tool_call_id": c.id,
                "content": json.dumps(r, ensure_ascii=False, default=str),
            }
            for c, r in results
        ]

    async def complete(
        self,
        system: str,
        history: list[dict[str, Any]],
        tools: list[ToolSpec],
        max_tokens: int = 800,
    ) -> LLMReply:
        s = get_settings()
        body: dict[str, Any] = {
            "messages": [{"role": "system", "content": system}, *history],
            "max_tokens": max_tokens,
        }
        if tools:
            body["tools"] = [
                {
                    "type": "function",
                    "function": {
                        "name": t.name,
                        "description": t.description,
                        "parameters": t.parameters,
                    },
                }
                for t in tools
            ]
            body["tool_choice"] = "auto"
        last_err = ""
        for model in [s.sarvam_chat_model, s.sarvam_fallback_model]:
            try:
                async with httpx.AsyncClient(timeout=45) as c:
                    r = await c.post(
                        self.url,
                        headers={"api-subscription-key": s.sarvam_api_key},
                        json={**body, "model": model},
                    )
                if r.status_code != 200:
                    last_err = f"{model}: HTTP {r.status_code} {r.text[:200]}"
                    log.warning("sarvam chat failed, trying fallback: %s", last_err)
                    continue
                msg = r.json()["choices"][0]["message"]
                calls = [
                    ToolCall(
                        tc["id"], tc["function"]["name"], _loads(tc["function"].get("arguments"))
                    )
                    for tc in (msg.get("tool_calls") or [])
                ]
                text = (msg.get("content") or "").strip() or None
                native: dict[str, Any] = {"role": "assistant", "content": text or ""}
                if msg.get("tool_calls"):
                    native["tool_calls"] = msg["tool_calls"]
                return LLMReply(text=text, tool_calls=calls, native=native)
            except (httpx.HTTPError, KeyError, IndexError, ValueError) as e:
                last_err = f"{model}: {e}"
                log.warning("sarvam chat error, trying fallback: %s", last_err)
        raise AppError(
            502, "agent_unavailable", "The assistant is not available right now.", detail=last_err
        )


class AnthropicProvider:
    """Claude via the official SDK (manual tool loop; content appended unchanged).

    Untested until ANTHROPIC_API_KEY is set. Uses low effort for voice latency and
    server-side refusal fallbacks (fallbacks="default").
    """

    name = "anthropic"

    def __init__(self) -> None:
        import anthropic

        self._client = anthropic.AsyncAnthropic(api_key=get_settings().anthropic_api_key)

    def user_message(self, text: str) -> list[dict[str, Any]]:
        return [{"role": "user", "content": text}]

    def tool_results(self, results: list[tuple[ToolCall, dict[str, Any]]]) -> list[dict[str, Any]]:
        # All results for one assistant turn go back in a single user message.
        return [
            {
                "role": "user",
                "content": [
                    {
                        "type": "tool_result",
                        "tool_use_id": c.id,
                        "content": json.dumps(r, ensure_ascii=False, default=str),
                        **({"is_error": True} if "error" in r else {}),
                    }
                    for c, r in results
                ],
            }
        ]

    async def complete(
        self,
        system: str,
        history: list[dict[str, Any]],
        tools: list[ToolSpec],
        max_tokens: int = 800,
    ) -> LLMReply:
        import anthropic

        try:
            resp = await self._client.beta.messages.create(
                model=get_settings().anthropic_model,
                max_tokens=max(max_tokens, 4000),
                system=system,
                messages=history,
                tools=[
                    {"name": t.name, "description": t.description, "input_schema": t.parameters}
                    for t in tools
                ],
                output_config={"effort": "low"},
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
            )
        except anthropic.APIConnectionError as e:
            raise AppError(
                502, "agent_unavailable", "The assistant is not available right now."
            ) from e
        except anthropic.APIStatusError as e:
            raise AppError(
                502, "agent_unavailable", "The assistant is not available right now.", detail=str(e)
            ) from e
        content = [b.model_dump(mode="json", exclude_none=True) for b in resp.content]
        native = {"role": "assistant", "content": content}
        if resp.stop_reason == "refusal":
            return LLMReply(text=None, native=native, refused=True)
        text = " ".join(b.text for b in resp.content if b.type == "text").strip() or None
        calls = [
            ToolCall(b.id, b.name, dict(b.input)) for b in resp.content if b.type == "tool_use"
        ]
        return LLMReply(text=text, tool_calls=calls, native=native)


def get_provider() -> Provider:
    s = get_settings()
    if s.llm_provider == "anthropic":
        if s.anthropic_api_key:
            return AnthropicProvider()
        log.warning("LLM_PROVIDER=anthropic but ANTHROPIC_API_KEY is empty; using Sarvam")
    return SarvamProvider()
