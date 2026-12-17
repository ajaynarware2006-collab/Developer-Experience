"""LLM client used for the roadmap and suggestions.
Provider: NVIDIA NIM (OpenAI-compatible chat API) running Nemotron 3 Ultra.
Function names are unchanged, so no other backend file needs to change."""
import json
import os
import re
import time

import requests
from dotenv import load_dotenv

load_dotenv()

BASE_URL = os.getenv("NVIDIA_BASE_URL", "https://integrate.api.nvidia.com/v1").rstrip("/")
DEFAULT_MODEL = "nvidia/nemotron-3-ultra-550b-a55b"


def is_configured() -> bool:
    return bool(os.getenv("NVIDIA_API_KEY"))


def model_name() -> str:
    return os.getenv("NVIDIA_MODEL", DEFAULT_MODEL)


class ClaudeError(RuntimeError):  # name kept so existing imports keep working
    pass


def _thinking_enabled() -> bool:
    return os.getenv("NVIDIA_ENABLE_THINKING", "0") == "1"


def call_claude(system: str, user: str, max_tokens: int = 4000, temperature: float = 0.6, retries: int = 3) -> str:
    key = os.getenv("NVIDIA_API_KEY")
    if not key:
        raise ClaudeError("NVIDIA_API_KEY is not set.")
    payload = {
        "model": model_name(),
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
        "max_tokens": max_tokens + (6000 if _thinking_enabled() else 0),  # thinking tokens count too
        "temperature": temperature,
        "stream": False,
        "chat_template_kwargs": {"enable_thinking": _thinking_enabled()},
    }
    headers = {"Authorization": f"Bearer {key}", "Accept": "application/json", "Content-Type": "application/json"}
    last_error = "unknown error"
    for attempt in range(retries):
        try:
            resp = requests.post(f"{BASE_URL}/chat/completions", headers=headers, json=payload, timeout=180)
            if resp.status_code == 400 and "chat_template" in resp.text and "chat_template_kwargs" in payload:
                payload.pop("chat_template_kwargs")  # this endpoint does not accept the flag, retry without it
                continue
            if resp.status_code in (429, 500, 502, 503, 504):
                last_error = f"HTTP {resp.status_code}"
                time.sleep(3 * (attempt + 1))
                continue
            if resp.status_code != 200:
                raise ClaudeError(f"NVIDIA API error {resp.status_code}: {resp.text[:300]}")
            content = (resp.json()["choices"][0]["message"].get("content") or "")
            return re.sub(r"<think>.*?</think>", "", content, flags=re.DOTALL).strip()
        except requests.RequestException as error:
            last_error = str(error)
            time.sleep(3 * (attempt + 1))
        except (KeyError, IndexError, ValueError) as error:
            raise ClaudeError(f"Unexpected response from NVIDIA API: {error}")
    raise ClaudeError(f"NVIDIA API unavailable: {last_error}")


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