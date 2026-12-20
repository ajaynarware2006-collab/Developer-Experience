"""LLM client with automatic failover.

Order tried for every request:
  1. NVIDIA_MODEL, then NVIDIA_FALLBACK_MODELS (comma separated)
  2. models discovered live from NVIDIA's /v1/models (chat models only, at most 5)
  3. an optional second provider (any OpenAI-compatible API): LLM_FALLBACK_BASE_URL / _API_KEY / _MODEL
Free hosted models get retired or marked DEGRADED often, so one dead model never takes DevXP down.
Function names are unchanged from v1 so no other backend file needs to change."""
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
NVIDIA_BASE = os.getenv("NVIDIA_BASE_URL", "https://integrate.api.nvidia.com/v1").rstrip("/")
DEFAULT_MODEL = "nvidia/nemotron-3-ultra-550b-a55b"
DEFAULT_FALLBACKS = ("nvidia/nemotron-3-super-120b-a12b,nvidia/nemotron-3-nano-30b-a3b,"
                     "nvidia/llama-3.3-nemotron-super-49b-v1,meta/llama-3.1-8b-instruct")
CHAT_FAMILIES = ("nemotron", "llama", "gpt-oss", "qwen", "deepseek", "mistral", "mixtral", "gemma", "glm", "minimax")
NOT_CHAT = ("embed", "rerank", "guard", "safety", "reward", "decision", "parse", "retriev", "clip", "vision", "-vl", "tts", "asr", "speech",
            "audio", "image", "diffusion", "riva", "translate", "nv-", "content-safety", "topic-control", "jailbreak")


class ClaudeError(RuntimeError):
    pass


def _nvidia_key() -> str:
    return (os.getenv("NVIDIA_API_KEY") or "").strip().strip("\"'")


def _extra_key() -> str:
    return (os.getenv("LLM_FALLBACK_API_KEY") or "").strip().strip("\"'")


def is_configured() -> bool:
    return bool(_nvidia_key() or (_extra_key() and os.getenv("LLM_FALLBACK_BASE_URL") and os.getenv("LLM_FALLBACK_MODEL")))


def model_name() -> str:
    return os.getenv("NVIDIA_MODEL", DEFAULT_MODEL)


def _thinking_enabled() -> bool:
    return os.getenv("NVIDIA_ENABLE_THINKING", "0") == "1"


_last_good: tuple[str, str] | None = None  # (provider, model) that worked most recently → tried first next time
_discovered: dict = {"at": 0.0, "ids": []}


def _discover() -> list[str]:
    """Chat-capable model ids currently listed by NVIDIA (cached for an hour). Best effort: [] on any problem."""
    if time.time() - _discovered["at"] < 3600 and _discovered["ids"]:
        return _discovered["ids"]
    try:
        r = requests.get(f"{NVIDIA_BASE}/models", headers={"Authorization": f"Bearer {_nvidia_key()}"}, timeout=15)
        ids = [m["id"] for m in r.json().get("data", [])] if r.status_code == 200 else []
    except Exception:
        ids = []
    ids = [i for i in ids if any(f in i.lower() for f in CHAT_FAMILIES) and not any(n in i.lower() for n in NOT_CHAT)]
    ids.sort(key=lambda i: (0 if "nemotron-3" in i.lower() else 1 if "nemotron" in i.lower() else 2, i))
    _discovered.update(at=time.time(), ids=ids)
    return ids


def _unavailable(status: int, body: str) -> bool:
    b = body.lower()
    return status in (404, 410) or (status in (400, 422, 503) and any(k in b for k in (
        "degraded", "cannot be invoked", "not found", "does not exist", "end of life", "deprecated", "not supported", "unknown model")))


class _AuthError(Exception):
    pass


def _attempt(provider: str, base: str, key: str, model: str, messages: list[dict], max_tokens: int, temperature: float, retries: int) -> tuple[str | None, str]:
    """-> (text, '') on success, (None, reason) to move on to the next model. Raises _AuthError if the key is rejected."""
    nvidia = provider == "nvidia"
    payload = {"model": model, "messages": messages, "stream": False, "temperature": temperature,
               "max_tokens": max_tokens + (6000 if nvidia and _thinking_enabled() else 0)}
    if nvidia:
        payload["chat_template_kwargs"] = {"enable_thinking": _thinking_enabled()}
    headers = {"Authorization": f"Bearer {key}", "Accept": "application/json", "Content-Type": "application/json"}
    reason = "unknown error"
    for attempt in range(retries):
        t0 = time.time()
        try:
            resp = requests.post(f"{base}/chat/completions", headers=headers, json=payload, timeout=180)
        except requests.RequestException as error:
            reason = str(error)
            time.sleep(3 * (attempt + 1))
            continue
        if resp.status_code == 400 and "chat_template" in resp.text and "chat_template_kwargs" in payload:
            payload.pop("chat_template_kwargs")  # this model does not accept the flag; retry without it
            continue
        if resp.status_code in (401, 403):
            raise _AuthError(resp.text[:160])
        if _unavailable(resp.status_code, resp.text):
            return None, resp.text[:140]
        if resp.status_code in (429, 500, 502, 504):
            reason = f"HTTP {resp.status_code}"
            time.sleep(3 * (attempt + 1))
            continue
        if resp.status_code != 200:
            return None, f"HTTP {resp.status_code}: {resp.text[:140]}"
        try:
            data = resp.json()
            text = data["choices"][0]["message"].get("content") or ""
        except (KeyError, IndexError, ValueError):
            return None, "unexpected response format"
        log.info("[LLM] %s/%s %.1fs usage=%s", provider, model, time.time() - t0, data.get("usage"))
        return re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL).strip(), ""
    return None, reason


_dead: dict[tuple[str, str], float] = {}  # (provider, model) -> time until which we skip it (it was retired / DEGRADED)
DEAD_SECONDS = 600


def call_messages(messages: list[dict], max_tokens: int = 4000, temperature: float = 0.6, retries: int = 3) -> str:
    """messages = [{"role": "system"|"user"|"assistant", "content": "..."}]"""
    global _last_good
    nkey = _nvidia_key()
    if nkey and not nkey.startswith("nvapi-"):
        raise ClaudeError("NVIDIA_API_KEY looks wrong: it must start with 'nvapi-'. Copy a fresh key from build.nvidia.com.")
    if not nkey and not _extra_key():
        raise ClaudeError("NVIDIA_API_KEY is not set.")
    extra = [("fallback", os.environ["LLM_FALLBACK_BASE_URL"].rstrip("/"), _extra_key(), m.strip())
             for m in os.getenv("LLM_FALLBACK_MODEL", "").split(",") if m.strip()] if (_extra_key() and os.getenv("LLM_FALLBACK_BASE_URL")) else []

    def plan():
        lg = _last_good
        if lg and lg[0] == "fallback":  # the second provider was the one that worked last time
            yield from [c for c in extra if c[3] == lg[1]]
        if nkey:
            explicit = list(dict.fromkeys([model_name()] + [m.strip() for m in os.getenv("NVIDIA_FALLBACK_MODELS", DEFAULT_FALLBACKS).split(",") if m.strip()]))
            if lg and lg[0] == "nvidia" and lg[1] in explicit:
                explicit.remove(lg[1])
                explicit.insert(0, lg[1])
            for m in explicit:
                yield "nvidia", NVIDIA_BASE, nkey, m
            for m in [i for i in _discover() if i not in explicit][:5]:  # lazy: only reached if every explicit model failed
                yield "nvidia", NVIDIA_BASE, nkey, m
        yield from extra

    tried: list[str] = []
    dead_providers: set[str] = set()

    def run(ignore_dead: bool):
        for provider, base, key, model in plan():
            if provider in dead_providers or (not ignore_dead and _dead.get((provider, model), 0) > time.time()):
                continue
            try:
                text, why = _attempt(provider, base, key, model, messages, max_tokens, temperature, retries)
            except _AuthError as error:
                dead_providers.add(provider)
                tried.append(f"{provider}: key rejected ({error})")
                continue
            if text is not None:
                _dead.pop((provider, model), None)
                globals()["_last_good"] = (provider, model)
                return text
            _dead[(provider, model)] = time.time() + DEAD_SECONDS
            tried.append(f"{provider}/{model} ({why})")
            log.warning("[LLM] %s/%s unavailable, skipping it for %d min: %s", provider, model, DEAD_SECONDS // 60, why)
        return None

    out = run(False)
    if out is None and not tried:  # everything was on the skip list: give all of them another chance
        out = run(True)
    if out is not None:
        return out
    raise ClaudeError("No AI model could answer. Tried: " + "; ".join(tried[:8]) +
                      ". Set NVIDIA_MODEL to a model that is live on build.nvidia.com (or add LLM_FALLBACK_* for a second provider).")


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