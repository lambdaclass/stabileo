"""Anthropic Messages API, OpenRouter, OpenAI-compatible vLLM, and legacy Vast.ai GPU provider clients."""

from __future__ import annotations

from contextlib import contextmanager
from dataclasses import dataclass, field
import json
import math
import os
import re
import secrets
import sys
import threading
import time
from typing import Any, Callable, Iterator
import urllib.error
import urllib.parse
import urllib.request

from .config import ModelPreset
from .ledger import ConsumptionEvent, StateStore, utc_now


class ProviderError(RuntimeError):
    """Raised when an upstream LLM or Vast.ai API call fails."""

    def __init__(self, message: str, *, status_code: int | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code


@dataclass(frozen=True)
class CompletionResult:
    content: str
    prompt_tokens: int
    completion_tokens: int
    api_usd: float
    reasoning_chars: int = 0


HttpFn = Callable[[str, str, dict[str, str], dict[str, Any] | None, float], dict[str, Any]]


def default_http_json(
    method: str,
    url: str,
    headers: dict[str, str],
    payload: dict[str, Any] | None = None,
    timeout_s: float = 120.0,
) -> dict[str, Any]:
    body = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    try:
        with _open_no_redirect(req, timeout=timeout_s) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return json.loads(raw) if raw.strip() else {}
    except urllib.error.HTTPError as exc:
        detail = _redact_secrets(exc.read().decode("utf-8", errors="replace")[:400])
        raise ProviderError(f"HTTP {exc.code} from {url}: {detail}", status_code=exc.code) from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        reason = _redact_secrets(str(getattr(exc, "reason", exc)))
        raise ProviderError(f"Network error talking to {url}: {reason}") from exc


FORCED_CLOSE_THINKING = (
    "\n\nConsidering the limited time by the user, I have to give the solution based on the "
    "thinking directly now."
)

_MAX_SSE_LINE_BYTES = 65536
_MAX_SSE_TOTAL_BYTES = 2 * 1024 * 1024
_MAX_LOG_BYTES = 65536
_ANSI_CTRL_RE = re.compile(r"\x1b\[[0-9;?]*[ -/]*[@-~]|[\x00-\x08\x0b-\x1f\x7f]")


def _sanitize_terminal_text(text: str) -> str:
    return _ANSI_CTRL_RE.sub("", text)


def _redact_secrets(text: str, extra_secrets: tuple[str, ...] = ()) -> str:
    redacted = _sanitize_terminal_text(text)
    candidates = [
        os.environ.get("ANTHROPIC_API_KEY", ""),
        os.environ.get("VAST_API_KEY", ""),
        os.environ.get("OPENROUTER_API_KEY", ""),
        os.environ.get("HF_TOKEN", ""),
        os.environ.get("OPENAI_API_KEY", ""),
        *extra_secrets,
    ]
    for secret in candidates:
        s = secret.strip()
        if len(s) >= 8 and s in redacted:
            redacted = redacted.replace(s, "[REDACTED]")
    return redacted


def _is_allowed_vast_log_url(url: str) -> bool:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "https" or not parsed.hostname:
        return False
    if parsed.username is not None or parsed.password is not None:
        return False
    if parsed.port not in (None, 443):
        return False
    host = parsed.hostname.lower().rstrip(".")
    if host == "vast.ai" or host.endswith(".vast.ai"):
        return True
    # Vast.ai stores requested container logs on signed S3 URLs (vast*-logs / vast-logs buckets).
    if re.fullmatch(r"vast[a-z0-9-]*\.s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com", host):
        return True
    if host in ("s3.amazonaws.com", "s3.us-west-2.amazonaws.com", "s3.us-east-1.amazonaws.com") and parsed.path.startswith("/vast"):
        return True
    return False


class _NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # type: ignore[override]
        return None


def _open_no_redirect(req: urllib.request.Request, *, timeout: float):
    opener = urllib.request.build_opener(_NoRedirectHandler)
    return opener.open(req, timeout=timeout)


def default_http_sse_chat(
    url: str,
    headers: dict[str, str],
    payload: dict[str, Any],
    timeout_s: float = 600.0,
    extra_secrets: tuple[str, ...] = (),
) -> dict[str, Any]:
    """Stream an OpenAI-compatible chat/completions SSE response into a standard completion dict."""
    stream_payload = {
        **payload,
        "stream": True,
        "stream_options": {"include_usage": True},
    }
    body = json.dumps(stream_payload).encode("utf-8")
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    content_parts: list[str] = []
    reasoning_parts: list[str] = []
    total_text_bytes = 0
    finish_reason: str | None = None
    saw_done = False
    usage: dict[str, Any] = {}
    chunks = 0
    started = time.monotonic()
    deadline = started + timeout_s
    last_log = started
    try:
        with _open_no_redirect(req, timeout=min(120.0, timeout_s)) as resp:
            while True:
                now = time.monotonic()
                if now > deadline:
                    raise ProviderError(f"Streaming response from {url} exceeded {timeout_s:.0f}s deadline")
                raw_line = resp.readline(_MAX_SSE_LINE_BYTES)
                if not raw_line:
                    break
                if len(raw_line) >= _MAX_SSE_LINE_BYTES and not raw_line.endswith(b"\n"):
                    raise ProviderError(f"SSE line exceeded {_MAX_SSE_LINE_BYTES} bytes from {url}")
                line = raw_line.decode("utf-8", errors="replace").strip()
                if not line or line.startswith(":"):
                    continue
                if not line.startswith("data:"):
                    continue
                data_str = line[5:].strip()
                if data_str == "[DONE]":
                    saw_done = True
                    break
                try:
                    event = json.loads(data_str)
                except json.JSONDecodeError:
                    continue
                if isinstance(event, dict) and event.get("error"):
                    err_detail = _redact_secrets(str(event["error"])[:300], extra_secrets=extra_secrets)
                    raise ProviderError(f"Streaming error event from {url}: {err_detail}")
                if isinstance(event.get("usage"), dict) and event["usage"]:
                    usage = event["usage"]
                choices = event.get("choices") or []
                if choices:
                    c0 = choices[0]
                    if c0.get("finish_reason"):
                        finish_reason = str(c0["finish_reason"])
                    delta = c0.get("delta") or {}
                    r_chunk = delta.get("reasoning") or delta.get("reasoning_content") or ""
                    c_chunk = delta.get("content") or ""
                    if r_chunk:
                        total_text_bytes += len(r_chunk.encode("utf-8", errors="replace"))
                        if total_text_bytes > _MAX_SSE_TOTAL_BYTES:
                            raise ProviderError(f"SSE stream exceeded {_MAX_SSE_TOTAL_BYTES} byte cap from {url}")
                        reasoning_parts.append(r_chunk)
                        chunks += 1
                    if c_chunk:
                        total_text_bytes += len(c_chunk.encode("utf-8", errors="replace"))
                        if total_text_bytes > _MAX_SSE_TOTAL_BYTES:
                            raise ProviderError(f"SSE stream exceeded {_MAX_SSE_TOTAL_BYTES} byte cap from {url}")
                        content_parts.append(c_chunk)
                        chunks += 1
                if now - last_log >= 30.0:
                    print(
                        f"  [stream] {chunks} chunks (~{sum(len(p) for p in reasoning_parts)}ch think, "
                        f"{sum(len(p) for p in content_parts)}ch answer, {now - started:.0f}s)",
                        flush=True,
                    )
                    last_log = now
    except urllib.error.HTTPError as exc:
        detail = _redact_secrets(exc.read().decode("utf-8", errors="replace")[:400], extra_secrets=extra_secrets)
        raise ProviderError(f"HTTP {exc.code} from {url}: {detail}", status_code=exc.code) from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        reason = _redact_secrets(str(getattr(exc, "reason", exc)), extra_secrets=extra_secrets)
        raise ProviderError(f"Streaming error talking to {url}: {reason}") from exc

    if not saw_done and finish_reason is None:
        raise ProviderError(f"Truncated SSE stream from {url} (closed before finish_reason or [DONE])")

    return {
        "choices": [
            {
                "finish_reason": finish_reason,
                "message": {
                    "role": "assistant",
                    "content": "".join(content_parts),
                    "reasoning": "".join(reasoning_parts),
                },
            }
        ],
        "usage": usage,
    }


class OpenAICompatClient:
    """Talks to OpenRouter or any OpenAI-compatible vLLM endpoint (Goedel-Prover-V3, LoopedQwen)."""

    def __init__(
        self,
        base_url: str,
        model: str,
        api_key: str = "",
        input_usd_per_mtok: float = 0.0,
        output_usd_per_mtok: float = 0.0,
        extra_headers: dict[str, str] | None = None,
        http_fn: HttpFn = default_http_json,
        use_streaming: bool | None = None,
        enable_forced_close: bool = False,
        should_continue: Callable[[], bool] | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.model = model
        self.api_key = api_key
        self.input_usd_per_mtok = input_usd_per_mtok
        self.output_usd_per_mtok = output_usd_per_mtok
        self.extra_headers = extra_headers or {}
        self._http = http_fn
        self._use_streaming = (http_fn is default_http_json) if use_streaming is None else use_streaming
        self._enable_forced_close = enable_forced_close
        self._should_continue = should_continue

    def _chat_raw(
        self,
        headers: dict[str, str],
        payload: dict[str, Any],
        timeout_s: float,
    ) -> dict[str, Any]:
        url = f"{self.base_url}/chat/completions"
        if self._use_streaming:
            extra = (self.api_key,) if self.api_key else ()
            return default_http_sse_chat(url, headers, payload, timeout_s=timeout_s, extra_secrets=extra)
        return self._http("POST", url, headers, payload, timeout_s)

    def chat(
        self,
        messages: list[dict[str, Any]],
        *,
        temperature: float = 0.7,
        top_p: float | None = 0.95,
        max_tokens: int = 4096,
        timeout_s: float = 600.0,
        forced_close_max_tokens: int = 4096,
    ) -> CompletionResult:
        headers = {"Content-Type": "application/json", **self.extra_headers}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        payload: dict[str, Any] = {
            "model": self.model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        if top_p is not None:
            payload["top_p"] = top_p
        data = self._chat_raw(headers, payload, timeout_s)
        choices = data.get("choices") or []
        if not choices:
            raise ProviderError(f"Empty choices returned by {self.base_url}: {data}")
        c0 = choices[0]
        msg = c0.get("message") or {}
        reasoning = msg.get("reasoning") or msg.get("reasoning_content") or ""
        content = msg.get("content") or ""
        usage = data.get("usage") or {}
        prompt_tokens = int(usage.get("prompt_tokens") or 0)
        completion_tokens = int(usage.get("completion_tokens") or 0)

        def _usage_usd(u: dict[str, Any], p_tok: int, c_tok: int) -> float:
            if u.get("cost") is not None:
                val = float(u["cost"])
                if not math.isfinite(val) or val < 0.0:
                    raise ProviderError(f"Invalid non-finite usage.cost from {self.base_url}: {val!r}")
                return val
            return (p_tok * self.input_usd_per_mtok + c_tok * self.output_usd_per_mtok) / 1_000_000.0

        api_usd = _usage_usd(usage, prompt_tokens, completion_tokens)

        # Official Goedel-Prover-V3 / Qwen3 forced-close continuation (vLLM / openai_compat only).
        can_continue = self._should_continue() if self._should_continue is not None else True
        if self._enable_forced_close and can_continue and c0.get("finish_reason") == "length" and reasoning and not content.strip():
            print(
                f"  [forced-close] cut inside thinking ({len(reasoning)}ch); closing think block ...",
                flush=True,
            )
            closed_reasoning = reasoning + FORCED_CLOSE_THINKING
            cont_payload: dict[str, Any] = {
                **payload,
                "messages": [*messages, {"role": "assistant", "content": "", "reasoning": closed_reasoning}],
                "max_tokens": forced_close_max_tokens,
                "add_generation_prompt": False,
                "continue_final_message": True,
            }
            try:
                cont_data = self._chat_raw(headers, cont_payload, timeout_s=min(300.0, timeout_s))
                cont_choices = cont_data.get("choices") or []
                if cont_choices:
                    cont_msg = cont_choices[0].get("message") or {}
                    # After forced </think>, vLLM's qwen3 reasoning parser puts text in reasoning or content.
                    cont_text = (cont_msg.get("reasoning") or cont_msg.get("reasoning_content") or "") + (
                        cont_msg.get("content") or ""
                    )
                    if cont_text.strip():
                        content = cont_text
                    cont_usage = cont_data.get("usage") or {}
                    cont_p = int(cont_usage.get("prompt_tokens") or 0)
                    cont_c = int(cont_usage.get("completion_tokens") or 0)
                    prompt_tokens += cont_p
                    completion_tokens += cont_c
                    api_usd += _usage_usd(cont_usage, cont_p, cont_c)
            except ProviderError:
                pass

        if not content.strip() and reasoning:
            content = reasoning
        return CompletionResult(
            content=content,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            api_usd=api_usd,
            reasoning_chars=len(reasoning),
        )


@dataclass(frozen=True)
class VastOffer:
    offer_id: int
    gpu_name: str
    gpu_ram_mb: int
    dph_total: float


@dataclass
class VastInstance:
    instance_id: int
    gpu_name: str
    dph_total: float
    base_url: str
    vllm_api_key: str
    started_monotonic: float
    billed_until: float
    _bill_lock: threading.Lock = field(default_factory=threading.Lock, repr=False, compare=False)

    def bill_elapsed(
        self,
        store: StateStore,
        *,
        run_id: str,
        problem_id: str,
        model: str,
        status: str,
        note: str = "",
        monotonic_fn: Callable[[], float] = time.monotonic,
    ) -> float:
        """Record any unbilled GPU seconds since `billed_until` into the consumption ledger."""
        with self._bill_lock:
            now_m = monotonic_fn()
            elapsed = max(0.0, now_m - self.billed_until)
            self.billed_until = now_m
            if elapsed <= 0.0:
                return 0.0
            gpu_usd = round(elapsed * self.dph_total / 3600.0, 6)
            store.append_event(
                ConsumptionEvent(
                    timestamp=utc_now(),
                    run_id=run_id,
                    problem_id=problem_id,
                    provider="vast",
                    model=model,
                    gpu_name=self.gpu_name,
                    gpu_seconds=round(elapsed, 2),
                    gpu_usd=gpu_usd,
                    status=status,
                    note=note,
                )
            )
            return gpu_usd


class VastGPUManager:
    """Manages ephemeral authenticated Vast.ai GPU instances with guaranteed teardown and full startup billing."""

    API_ROOT = "https://console.vast.ai/api/v0"

    def __init__(
        self,
        api_key: str,
        store: StateStore,
        http_fn: HttpFn = default_http_json,
        sleep_fn: Callable[[float], None] = time.sleep,
        monotonic_fn: Callable[[], float] = time.monotonic,
    ) -> None:
        if not api_key:
            raise ProviderError("VAST_API_KEY environment variable is required for Vast.ai presets")
        self.api_key = api_key
        self.store = store
        self._http = http_fn
        self._sleep = sleep_fn
        self._monotonic = monotonic_fn

    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        }

    def find_cheapest_offer(
        self,
        min_vram_mb: int,
        max_dph_usd: float,
        *,
        disk_gb: int = 90,
        min_compute_cap: int = 800,
        min_cuda: float = 12.9,
        cpu_arch: str = "amd64",
    ) -> VastOffer:
        base_query: dict[str, Any] = {
            "verified": {"eq": True},
            "rentable": {"eq": True},
            "num_gpus": {"eq": 1},
            "gpu_ram": {"gte": int(min_vram_mb)},
            "dph_total": {"lte": float(max_dph_usd)},
            "disk_space": {"gte": int(disk_gb)},
            "allocated_storage": int(disk_gb),
            "compute_cap": {"gte": int(min_compute_cap)},
            "cuda_max_good": {"gte": float(min_cuda)},
            "cpu_arch": {"eq": cpu_arch},
            "direct_port_count": {"gte": 1},
            "order": [["dph_total", "asc"]],
            "limit": 20,
            "type": "on-demand",
        }
        # Prefer high-bandwidth NVMe hosts so pulling vLLM + 28 GiB weights finishes in minutes.
        tiers = [
            {"inet_down": {"gte": 1500}, "disk_bw": {"gte": 1000}, "reliability": {"gte": 0.98}},
            {"inet_down": {"gte": 400}, "reliability": {"gte": 0.95}},
        ]
        offers: list[dict[str, Any]] = []
        for tier in tiers:
            data = self._http("POST", f"{self.API_ROOT}/bundles/", self._headers(), {**base_query, **tier}, 30.0)
            tier_offers = data.get("offers") or []
            if tier_offers:
                non_cn = [o for o in tier_offers if not str(o.get("geolocation") or "").endswith(", CN")]
                if non_cn:
                    offers = non_cn
                    break
                if not offers:
                    offers = tier_offers
        if not offers:
            raise ProviderError(
                f"No verified {cpu_arch} Vast.ai GPU offers found with VRAM >= {min_vram_mb} MB, "
                f"cc >= {min_compute_cap}, CUDA >= {min_cuda}, disk >= {disk_gb} GB, and <= ${max_dph_usd:.2f}/hr"
            )
        best = offers[0]
        return VastOffer(
            offer_id=int(best["id"]),
            gpu_name=str(best.get("gpu_name", "GPU")),
            gpu_ram_mb=int(best.get("gpu_ram", min_vram_mb)),
            dph_total=float(best["dph_total"]),
        )

    def launch_instance(
        self,
        offer: VastOffer,
        preset: ModelPreset,
        *,
        vllm_api_key: str,
        model_override: str = "",
        hf_token: str = "",
        label: str = "",
    ) -> int:
        effective_model = (model_override or preset.model).strip()
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._/@:-]*", effective_model):
            raise ProviderError(f"Invalid model identifier for Vast.ai launch: {effective_model!r}")
        env: dict[str, str] = {
            "-p 8000:8000": "1",
            "VLLM_API_KEY": vllm_api_key,
            "VLLM_ALLOW_LONG_MAX_MODEL_LEN": "1",
        }
        if hf_token:
            env["HF_TOKEN"] = hf_token
        payload: dict[str, Any] = {
            "client_id": "me",
            "image": preset.vast_image,
            "disk": preset.vast_disk_gb,
            "env": env,
        }
        if label:
            payload["label"] = label[:64]
        if preset.vast_args:
            payload["runtype"] = "args"
            payload["args_str"] = preset.vast_args.format(model=effective_model)
        else:
            if model_override:
                env["VAST_MODEL"] = effective_model
                env["VAST_SERVED_MODEL"] = effective_model
            payload["onstart"] = preset.vast_onstart
            payload["runtype"] = "ssh_direc ssh_proxy"
        data = self._http("PUT", f"{self.API_ROOT}/asks/{offer.offer_id}/", self._headers(), payload, 30.0)
        instance_id = data.get("new_contract")
        if not instance_id:
            raise ProviderError(f"Vast.ai failed to create instance from offer {offer.offer_id}: {data}")
        self.store.set_active_vast(int(instance_id), offer.dph_total)
        return int(instance_id)

    def fetch_logs_tail(self, instance_id: int, lines: int = 40, *, extra_secrets: tuple[str, ...] = ()) -> str:
        """Best-effort bounded fetch of recent Vast.ai container logs from approved HTTPS origins."""
        try:
            res = self._http(
                "PUT",
                f"{self.API_ROOT}/instances/request_logs/{instance_id}/",
                self._headers(),
                {"tail": str(lines)},
                15.0,
            )
            result_url = str(res.get("result_url") or "")
            if not result_url or not _is_allowed_vast_log_url(result_url):
                return ""
            self._sleep(2.0)
            req = urllib.request.Request(result_url, method="GET")
            opener = urllib.request.build_opener(_NoRedirectHandler)
            with opener.open(req, timeout=15.0) as resp:
                raw = resp.read(_MAX_LOG_BYTES).decode("utf-8", errors="replace")
            return _redact_secrets(raw[-2000:], extra_secrets=extra_secrets)
        except Exception:
            return ""

    def wait_for_vllm(
        self,
        instance_id: int,
        *,
        vllm_api_key: str,
        timeout_s: float = 1200.0,
        gpu: VastInstance | None = None,
        max_dph_usd: float | None = None,
    ) -> str:
        started = self._monotonic()
        deadline = started + timeout_s
        auth_headers = {"Authorization": f"Bearer {vllm_api_key}"} if vllm_api_key else {}
        last_status_log = -999.0
        while self._monotonic() < deadline:
            if not self.store.is_enabled():
                raise ProviderError("Loop was turned OFF while waiting for Vast.ai GPU startup")
            info = self._http("GET", f"{self.API_ROOT}/instances/{instance_id}/", self._headers(), None, 30.0)
            inst = info.get("instances") or info
            if isinstance(inst, list) and inst:
                inst = inst[0]
            if gpu is not None and inst.get("dph_total"):
                try:
                    live_dph = float(inst["dph_total"])
                    if math.isfinite(live_dph) and live_dph > 0:
                        gpu.dph_total = live_dph
                        if max_dph_usd is not None and live_dph > max_dph_usd * 1.05:
                            raise ProviderError(
                                f"Vast instance {instance_id} billed rate ${live_dph:.3f}/hr exceeds ceiling ${max_dph_usd:.2f}/hr"
                            )
                except (TypeError, ValueError):
                    pass
            actual_status = str(inst.get("actual_status") or "")
            status_msg = _redact_secrets(str(inst.get("status_msg") or "").strip(), (vllm_api_key,))
            if actual_status == "exited" and self._monotonic() - started > 45.0:
                log_tail = self.fetch_logs_tail(instance_id, extra_secrets=(vllm_api_key,))
                if log_tail:
                    print(f"[vast] instance {instance_id} logs:\n{log_tail}", file=sys.stderr, flush=True)
                raise ProviderError(
                    f"Vast instance {instance_id} entered status={actual_status!r}: {status_msg[:200]}"
                )
            ip = inst.get("public_ipaddr")
            ports = inst.get("ports") or {}
            mapped = ports.get("8000/tcp") or []
            host_port = mapped[0].get("HostPort") if mapped and isinstance(mapped[0], dict) else None
            elapsed = self._monotonic() - started
            if elapsed - last_status_log >= 20.0:
                short_msg = ""
                if status_msg:
                    lines = [ln.strip() for ln in status_msg.splitlines() if ln.strip()]
                    if lines:
                        short_msg = f" msg={lines[-1][:80]!r}"
                print(
                    f"[vast] instance {instance_id}: status={actual_status or 'starting'} "
                    f"endpoint={f'{ip}:{host_port}' if ip and host_port else 'pending'}"
                    f"{short_msg} ({elapsed:.0f}s elapsed)",
                    flush=True,
                )
                last_status_log = elapsed
            if ip and host_port:
                base_url = f"http://{ip}:{host_port}/v1"
                try:
                    models = self._http("GET", f"{base_url}/models", auth_headers, None, 10.0)
                    if models.get("data"):
                        print(f"[vast] vLLM ready at {base_url} in {elapsed:.0f}s", flush=True)
                        return base_url
                except ProviderError:
                    pass
            self._sleep(10.0)
        log_tail = self.fetch_logs_tail(instance_id, extra_secrets=(vllm_api_key,))
        if log_tail:
            print(f"[vast] instance {instance_id} timeout logs:\n{log_tail}", file=sys.stderr, flush=True)
        raise ProviderError(f"Timed out after {timeout_s:.0f}s waiting for vLLM on Vast instance {instance_id}")

    def destroy_instance(self, instance_id: int) -> None:
        """Destroy the Vast.ai instance; clear state ONLY after confirmed destruction (2xx or 404)."""
        try:
            self._http("DELETE", f"{self.API_ROOT}/instances/{instance_id}/", self._headers(), None, 30.0)
        except ProviderError as exc:
            if exc.status_code == 404:
                self.store.clear_active_vast_if_matches(instance_id)
                return
            # Keep active_vast_instance_id recorded so `autoresearch off` can retry teardown.
            raise
        self.store.clear_active_vast_if_matches(instance_id)

    @contextmanager
    def ephemeral_gpu(
        self,
        preset: ModelPreset,
        *,
        run_id: str = "",
        problem_id: str = "ALL",
        model_override: str = "",
        max_dph_override: float | None = None,
        min_vram_override_mb: int | None = None,
        ready_timeout_s: float = 900.0,
        forward_hf_token: bool = False,
    ) -> Iterator[VastInstance]:
        max_dph = max_dph_override if max_dph_override is not None else preset.vast_max_dph_usd
        min_vram = min_vram_override_mb if min_vram_override_mb is not None else preset.vast_min_vram_mb
        offer = self.find_cheapest_offer(
            min_vram,
            max_dph,
            disk_gb=preset.vast_disk_gb,
            min_compute_cap=preset.vast_min_compute_cap,
            min_cuda=preset.vast_min_cuda,
            cpu_arch=preset.vast_cpu_arch,
        )
        vllm_api_key = secrets.token_urlsafe(24)
        hf_token = ""
        if forward_hf_token:
            hf_token = os.environ.get("HF_TOKEN", "").strip()
            if hf_token:
                print(
                    "Warning: forwarding HF_TOKEN to third-party Vast.ai host (explicit opt-in).",
                    file=sys.stderr,
                )

        started = self._monotonic()
        instance_id = self.launch_instance(
            offer,
            preset,
            vllm_api_key=vllm_api_key,
            model_override=model_override,
            hf_token=hf_token,
            label=f"stabileo-{run_id}" if run_id else "stabileo-autoresearch",
        )
        gpu = VastInstance(
            instance_id=instance_id,
            gpu_name=offer.gpu_name,
            dph_total=offer.dph_total,
            base_url="",
            vllm_api_key=vllm_api_key,
            started_monotonic=started,
            billed_until=started,
        )
        effective_model = model_override or preset.model
        in_error = False
        try:
            print(
                f"[vast] launched instance {instance_id}: {offer.gpu_name} "
                f"({offer.gpu_ram_mb // 1000} GB VRAM, ${offer.dph_total:.3f}/hr, image={preset.vast_image})",
                flush=True,
            )
            gpu.base_url = self.wait_for_vllm(
                instance_id,
                vllm_api_key=vllm_api_key,
                timeout_s=ready_timeout_s,
                gpu=gpu,
                max_dph_usd=max_dph,
            )
            yield gpu
        except BaseException:
            in_error = True
            raise
        finally:
            destroy_err: ProviderError | None = None
            try:
                self.destroy_instance(instance_id)
                print(f"[vast] destroyed instance {instance_id}", flush=True)
            except ProviderError as destroy_exc:
                destroy_err = destroy_exc
                print(
                    f"ERROR: failed to destroy Vast.ai GPU instance {instance_id} (kept in state.json): "
                    f"{_redact_secrets(str(destroy_exc), (vllm_api_key,))}",
                    file=sys.stderr,
                )
            # Record GPU wall time through teardown (including startup errors and deletion latency).
            try:
                gpu.bill_elapsed(
                    self.store,
                    run_id=run_id or "vast-ephemeral",
                    problem_id=problem_id,
                    model=effective_model,
                    status="gpu_teardown",
                    note="instance shutdown" if destroy_err is None else "shutdown delete failed",
                    monotonic_fn=self._monotonic,
                )
            except Exception as bill_exc:
                print(f"Warning: failed to write final GPU billing event: {bill_exc}", file=sys.stderr)
            if destroy_err is not None and not in_error:
                raise destroy_err


ANTHROPIC_API_VERSION = "2023-06-01"

ANTHROPIC_CHECK_LEAN_TOOL: dict[str, Any] = {
    "name": "check_lean",
    "description": (
        "Compile and kernel-verify a self-contained Lean 4.34.1 + Mathlib proof candidate. "
        "Checks forbidden tokens, exact preservation of helper definitions and theorem signature, "
        "`lake env lean` compilation, and `#print axioms` ⊆ [propext, Classical.choice, Quot.sound]. "
        "Returns PASS when verified or exact compiler/hygiene diagnostics to fix."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "code": {
                "type": "string",
                "description": "Complete self-contained Lean 4 proof source (no markdown fences).",
            }
        },
        "required": ["code"],
    },
}


@dataclass(frozen=True)
class ToolLoopTurn:
    turn_index: int
    prompt_tokens: int
    completion_tokens: int
    api_usd: float
    candidate: str
    verify_status: str
    verify_ok: bool
    verify_diagnostics: str
    axioms: tuple[str, ...] | None = None


class AnthropicClient:
    """Minimal raw Anthropic Messages API client with ephemeral prompt caching and `check_lean` tool loop."""

    def __init__(
        self,
        *,
        model: str,
        api_key: str,
        base_url: str = "https://api.anthropic.com/v1",
        input_usd_per_mtok: float = 2.0,
        output_usd_per_mtok: float = 10.0,
        cache_write_usd_per_mtok: float = 2.5,
        cache_read_usd_per_mtok: float = 0.10,
        http_fn: HttpFn = default_http_json,
        should_continue: Callable[[], bool] | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.model = model
        self.api_key = api_key
        self.input_usd_per_mtok = input_usd_per_mtok
        self.output_usd_per_mtok = output_usd_per_mtok
        self.cache_write_usd_per_mtok = cache_write_usd_per_mtok
        self.cache_read_usd_per_mtok = cache_read_usd_per_mtok
        self._http = http_fn
        self._should_continue = should_continue

    def _headers(self) -> dict[str, str]:
        return {
            "Content-Type": "application/json",
            "x-api-key": self.api_key,
            "anthropic-version": ANTHROPIC_API_VERSION,
        }

    def _usage_metrics(self, usage: dict[str, Any]) -> tuple[int, int, float]:
        in_tok = int(usage.get("input_tokens") or 0)
        cw_tok = int(usage.get("cache_creation_input_tokens") or 0)
        cr_tok = int(usage.get("cache_read_input_tokens") or 0)
        out_tok = int(usage.get("output_tokens") or 0)
        usd = (
            in_tok * self.input_usd_per_mtok
            + cw_tok * self.cache_write_usd_per_mtok
            + cr_tok * self.cache_read_usd_per_mtok
            + out_tok * self.output_usd_per_mtok
        ) / 1_000_000.0
        return in_tok + cw_tok + cr_tok, out_tok, usd

    def _post_messages(self, payload: dict[str, Any], timeout_s: float) -> dict[str, Any]:
        url = f"{self.base_url}/messages"
        try:
            return self._http("POST", url, self._headers(), payload, timeout_s)
        except ProviderError as exc:
            raise ProviderError(_redact_secrets(str(exc), (self.api_key,)), status_code=exc.status_code) from exc

    def chat(
        self,
        messages: list[dict[str, Any]],
        *,
        temperature: float = 1.0,
        top_p: float | None = None,
        max_tokens: int = 16384,
        timeout_s: float = 300.0,
    ) -> CompletionResult:
        system_parts: list[str] = []
        anth_messages: list[dict[str, Any]] = []
        for msg in messages:
            role = str(msg.get("role") or "user")
            content = msg.get("content", "")
            if role == "system":
                if isinstance(content, str) and content.strip():
                    system_parts.append(content)
            else:
                anth_messages.append({"role": role, "content": content})
        payload: dict[str, Any] = {
            "model": self.model,
            "max_tokens": max_tokens,
            "messages": anth_messages,
        }
        if system_parts:
            payload["system"] = [
                {
                    "type": "text",
                    "text": "\n\n".join(system_parts),
                    "cache_control": {"type": "ephemeral"},
                }
            ]
        if temperature is not None:
            payload["temperature"] = temperature
        if top_p is not None and top_p < 1.0:
            payload["top_p"] = top_p

        data = self._post_messages(payload, timeout_s)
        blocks = data.get("content") or []
        text_parts: list[str] = []
        thinking_chars = 0
        for blk in blocks:
            if not isinstance(blk, dict):
                continue
            btype = blk.get("type")
            if btype == "text":
                text_parts.append(str(blk.get("text") or ""))
            elif btype == "thinking":
                thinking_chars += len(str(blk.get("thinking") or ""))
        prompt_tokens, completion_tokens, api_usd = self._usage_metrics(data.get("usage") or {})
        return CompletionResult(
            content="\n".join(p for p in text_parts if p),
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            api_usd=api_usd,
            reasoning_chars=thinking_chars,
        )

    def prove_with_tool_loop(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        verify_candidate_fn: Callable[[str], Any],
        extract_candidate_fn: Callable[[str], str],
        on_turn_fn: Callable[[ToolLoopTurn], bool] | None = None,
        max_turns: int = 12,
        max_tokens: int = 16384,
        timeout_s: float = 300.0,
    ) -> list[ToolLoopTurn]:
        """Run a multi-turn raw Messages API loop with a single `check_lean` tool."""
        turns: list[ToolLoopTurn] = []
        messages: list[dict[str, Any]] = [{"role": "user", "content": user_prompt}]
        system_blocks = [
            {
                "type": "text",
                "text": system_prompt,
                "cache_control": {"type": "ephemeral"},
            }
        ]
        tools = [{**ANTHROPIC_CHECK_LEAN_TOOL, "cache_control": {"type": "ephemeral"}}]

        for turn_idx in range(1, max(1, max_turns) + 1):
            if self._should_continue is not None and not self._should_continue():
                break
            payload: dict[str, Any] = {
                "model": self.model,
                "max_tokens": max_tokens,
                "system": system_blocks,
                "tools": tools,
                "messages": list(messages),
            }
            data = self._post_messages(payload, timeout_s)
            blocks = [b for b in (data.get("content") or []) if isinstance(b, dict)]
            prompt_tokens, completion_tokens, api_usd = self._usage_metrics(data.get("usage") or {})

            tool_uses = [b for b in blocks if b.get("type") == "tool_use" and b.get("name") == "check_lean"]
            if tool_uses:
                messages.append({"role": "assistant", "content": blocks})
                tool_results: list[dict[str, Any]] = []
                stop_now = False
                for idx, tu in enumerate(tool_uses):
                    tu_in = tu.get("input") or {}
                    raw_code = str(tu_in.get("code") or "") if isinstance(tu_in, dict) else ""
                    candidate = extract_candidate_fn(raw_code) if "```" in raw_code else raw_code.strip()
                    vr = verify_candidate_fn(candidate)
                    turn = ToolLoopTurn(
                        turn_index=turn_idx,
                        prompt_tokens=prompt_tokens if idx == 0 else 0,
                        completion_tokens=completion_tokens if idx == 0 else 0,
                        api_usd=api_usd if idx == 0 else 0.0,
                        candidate=candidate,
                        verify_status=vr.status,
                        verify_ok=bool(vr.ok),
                        verify_diagnostics=str(vr.diagnostics or ""),
                        axioms=vr.axioms,
                    )
                    turns.append(turn)
                    keep_going = True if on_turn_fn is None else bool(on_turn_fn(turn))
                    if vr.ok:
                        return turns
                    if not keep_going:
                        stop_now = True
                    diag = (vr.diagnostics or vr.status)[:4000]
                    tool_results.append(
                        {
                            "type": "tool_result",
                            "tool_use_id": str(tu.get("id") or f"call_{turn_idx}_{idx}"),
                            "content": f"FAIL ({vr.status}):\n{diag}",
                            "is_error": True,
                        }
                    )
                if stop_now:
                    break
                messages.append({"role": "user", "content": tool_results})
                continue

            # No `check_lean` tool call: inspect any plain-text ```lean``` candidate.
            text_out = "\n".join(str(b.get("text") or "") for b in blocks if b.get("type") == "text")
            candidate = extract_candidate_fn(text_out)
            if candidate.strip():
                vr = verify_candidate_fn(candidate)
                turn = ToolLoopTurn(
                    turn_index=turn_idx,
                    prompt_tokens=prompt_tokens,
                    completion_tokens=completion_tokens,
                    api_usd=api_usd,
                    candidate=candidate,
                    verify_status=vr.status,
                    verify_ok=bool(vr.ok),
                    verify_diagnostics=str(vr.diagnostics or ""),
                    axioms=vr.axioms,
                )
                turns.append(turn)
                keep_going = True if on_turn_fn is None else bool(on_turn_fn(turn))
                if vr.ok or not keep_going:
                    break
                messages.append({"role": "assistant", "content": blocks})
                messages.append(
                    {
                        "role": "user",
                        "content": (
                            f"Verification failed ({vr.status}):\n{(vr.diagnostics or '')[:4000]}\n\n"
                            "Fix every error and verify by calling the `check_lean` tool."
                        ),
                    }
                )
            else:
                turn = ToolLoopTurn(
                    turn_index=turn_idx,
                    prompt_tokens=prompt_tokens,
                    completion_tokens=completion_tokens,
                    api_usd=api_usd,
                    candidate="",
                    verify_status="lean_error",
                    verify_ok=False,
                    verify_diagnostics="Model returned neither a `check_lean` tool call nor a Lean proof block.",
                )
                turns.append(turn)
                if on_turn_fn is not None and not on_turn_fn(turn):
                    break
                messages.append({"role": "assistant", "content": blocks or [{"type": "text", "text": text_out}]})
                messages.append(
                    {
                        "role": "user",
                        "content": "Call the `check_lean` tool with the complete Lean 4 proof source (zero `sorry`).",
                    }
                )
        return turns


def make_anthropic_client(
    preset: ModelPreset,
    model: str,
    http_fn: HttpFn = default_http_json,
    should_continue: Callable[[], bool] | None = None,
) -> AnthropicClient:
    api_key = os.environ.get("ANTHROPIC_API_KEY", "").strip()
    if not api_key:
        raise ProviderError("ANTHROPIC_API_KEY environment variable is required for Anthropic presets")
    return AnthropicClient(
        base_url=preset.base_url or "https://api.anthropic.com/v1",
        model=model,
        api_key=api_key,
        input_usd_per_mtok=preset.input_usd_per_mtok,
        output_usd_per_mtok=preset.output_usd_per_mtok,
        cache_write_usd_per_mtok=preset.cache_write_usd_per_mtok,
        cache_read_usd_per_mtok=preset.cache_read_usd_per_mtok,
        http_fn=http_fn,
        should_continue=should_continue,
    )


def make_openrouter_client(preset: ModelPreset, model: str, http_fn: HttpFn = default_http_json) -> OpenAICompatClient:
    api_key = os.environ.get("OPENROUTER_API_KEY", "").strip()
    if not api_key:
        raise ProviderError("OPENROUTER_API_KEY environment variable is required for OpenRouter presets")
    return OpenAICompatClient(
        base_url=preset.base_url or "https://openrouter.ai/api/v1",
        model=model,
        api_key=api_key,
        input_usd_per_mtok=preset.input_usd_per_mtok,
        output_usd_per_mtok=preset.output_usd_per_mtok,
        extra_headers={
            "HTTP-Referer": "https://stabileo.com/en/autoresearch/",
            "X-Title": "Stabileo Autoresearch",
        },
        http_fn=http_fn,
    )
