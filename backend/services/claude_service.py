"""Thin client for the Anthropic Messages API (plain `requests`, no SDK needed)."""
import json
import os
import re
import time

import requests
from dotenv import load_dotenv

load_dotenv()

API_URL = "https://api.anthropic.com/v1/messages"


def is_configured() -> bool:
    return bool(os.getenv("ANTHROPIC_API_KEY"))


def model_name() -> str:
    return os.getenv("ANTHROPIC_MODEL", "claude-sonnet-5-5")


class ClaudeError(RuntimeError):
    pass


def call_claude(system: str, user: str, max_tokens: int = 4000, temperature: float = 0.6, retries: int = 3) -> str:
    key = os.getenv("ANTHROPIC_API_KEY")
    if not key:
        raise ClaudeError("ANTHROPIC_API_KEY is not set.")
    last_error = "unknown error"
    for attempt in range(retries):
        try:
            resp = requests.post(
                API_URL,
                headers={"x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json"},
                json={
                    "model": model_name(),
                    "max_tokens": max_tokens,
                    "temperature": temperature,
                    "system": system,
                    "messages": [{"role": "user", "content": user}],
                },
                timeout=120,
            )
            if resp.status_code in (429, 500, 502, 503, 529):
                last_error = f"HTTP {resp.status_code}"
                time.sleep(2 * (attempt + 1))
                continue
            if resp.status_code != 200:
                raise ClaudeError(f"Anthropic API error {resp.status_code}: {resp.text[:300]}")
            blocks = resp.json().get("content", [])
            return "".join(b.get("text", "") for b in blocks if b.get("type") == "text")
        except requests.RequestException as error:
            last_error = str(error)
            time.sleep(2 * (attempt + 1))
    raise ClaudeError(f"Anthropic API unavailable: {last_error}")


def extract_json(text: str):
    text = text.strip()
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text, flags=re.IGNORECASE)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass
    starts = [i for i in (text.find("{"), text.find("[")) if i != -1]
    if not starts:
        raise ClaudeError("Model did not return JSON.")
    start = min(starts)
    end = max(text.rfind("}"), text.rfind("]"))
    try:
        return json.loads(text[start:end + 1])
    except json.JSONDecodeError as error:
        raise ClaudeError(f"Model returned invalid JSON: {error}")


def call_claude_json(system: str, user: str, max_tokens: int = 4000, temperature: float = 0.6):
    last = None
    for _ in range(2):
        try:
            return extract_json(call_claude(system, user, max_tokens=max_tokens, temperature=temperature))
        except ClaudeError as error:
            last = error
    raise last  # type: ignore[misc]
