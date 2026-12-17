"""LLM client (NVIDIA NIM, OpenAI-compatible API) running Nemotron 3 Ultra.
File name / function names are kept from v1 so other modules need no change."""
import json
import logging
import os
import re
import time
from pathlib import Path

import requests
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env", override=True)  # backend/.env wins over stale system vars

log = logging.getLogger("devxp.llm")
BASE_URL = os.getenv("NVIDIA_BASE_URL", "https://integrate.api.nvidia.com/v1").rstrip("/")
DEFAULT_MODEL = "nvidia/nemotron-3-ultra-550b-a55b"


def _key() -> str:
    return (os.getenv("NVIDIA_API_KEY") or "").strip().strip("\"'")


def is_configured() -> bool:
    return bool(_key())


def model_name() -> str:
    return os.getenv("NVIDIA_MODEL", DEFAULT_MODEL)


class ClaudeError(RuntimeError):
    pass


def _thinking_enabled() -> bool:
    return os.getenv("NVIDIA_ENABLE_THINKING", "0") == "1"


def call_messages(messages: list[dict], max_tokens: int = 4000, temperature: float = 0.6, retries: int = 3) -> str:
    """messages = [{"role": "system"|"user"|"assistant", "content": "..."}]"""
    key = _key()
    if not key:
        raise ClaudeError("NVIDIA_API_KEY is not set.")
    if not key.startswith("nvapi-"):
        raise ClaudeError("NVIDIA_API_KEY looks wrong: it must start with 'nvapi-'. Copy a fresh key from build.nvidia.com.")
    payload = {
        "model": model_name(), "messages": messages, "stream": False, "temperature": temperature,
        "max_tokens": max_tokens + (6000 if _thinking_enabled() else 0),
        "chat_template_kwargs": {"enable_thinking": _thinking_enabled()},
    }
    headers = {"Authorization": f"Bearer {key}", "Accept": "application/json", "Content-Type": "application/json"}
    last_error = "unknown error"
    for attempt in range(retries):
        t0 = time.time()
        try:
            resp = requests.post(f"{BASE_URL}/chat/completions", headers=headers, json=payload, timeout=180)
            if resp.status_code == 400 and "chat_template" in resp.text and "chat_template_kwargs" in payload:
                payload.pop("chat_template_kwargs")
                continue
            if resp.status_code in (429, 500, 502, 503, 504):
                last_error = f"HTTP {resp.status_code}"
                time.sleep(3 * (attempt + 1))
                continue
            if resp.status_code != 200:
                raise ClaudeError(f"NVIDIA API error {resp.status_code}: {resp.text[:300]}")
            data = resp.json()
            log.info("[LLM] %.1fs usage=%s", time.time() - t0, data.get("usage"))
            content = data["choices"][0]["message"].get("content") or ""
            return re.sub(r"<think>.*?</think>", "", content, flags=re.DOTALL).strip()
        except requests.RequestException as error:
            last_error = str(error)
            time.sleep(3 * (attempt + 1))
        except (KeyError, IndexError, ValueError) as error:
            raise ClaudeError(f"Unexpected response from NVIDIA API: {error}")
    raise ClaudeError(f"NVIDIA API unavailable: {last_error}")


def call_claude(system: str, user: str, max_tokens: int = 4000, temperature: float = 0.6, retries: int = 3) -> str:
    return call_messages([{"role": "system", "content": system}, {"role": "user", "content": user}],
                         max_tokens=max_tokens, temperature=temperature, retries=retries)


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
