"""OpenRouter, OpenAI-compatible vLLM, and ephemeral Vast.ai GPU provider clients."""

from __future__ import annotations

from contextlib import contextmanager
from dataclasses import dataclass
import json
import os
import secrets
import sys
import time
from typing import Any, Callable, Iterator
import urllib.error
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
        with urllib.request.urlopen(req, timeout=timeout_s) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return json.loads(raw) if raw.strip() else {}
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:400]
        raise ProviderError(f"HTTP {exc.code} from {url}: {detail}", status_code=exc.code) from exc
    except urllib.error.URLError as exc:
        raise ProviderError(f"Network error talking to {url}: {exc.reason}") from exc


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
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.model = model
        self.api_key = api_key
        self.input_usd_per_mtok = input_usd_per_mtok
        self.output_usd_per_mtok = output_usd_per_mtok
        self.extra_headers = extra_headers or {}
        self._http = http_fn

    def chat(
        self,
        messages: list[dict[str, str]],
        *,
        temperature: float = 0.6,
        max_tokens: int = 4096,
        timeout_s: float = 180.0,
    ) -> CompletionResult:
        headers = {"Content-Type": "application/json", **self.extra_headers}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        payload = {
            "model": self.model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        data = self._http("POST", f"{self.base_url}/chat/completions", headers, payload, timeout_s)
        choices = data.get("choices") or []
        if not choices:
            raise ProviderError(f"Empty choices returned by {self.base_url}: {data}")
        msg = choices[0].get("message") or {}
        content = msg.get("content") or ""
        usage = data.get("usage") or {}
        prompt_tokens = int(usage.get("prompt_tokens") or 0)
        completion_tokens = int(usage.get("completion_tokens") or 0)
        if usage.get("cost") is not None:
            api_usd = float(usage["cost"])
        else:
            api_usd = (
                prompt_tokens * self.input_usd_per_mtok
                + completion_tokens * self.output_usd_per_mtok
            ) / 1_000_000.0
        return CompletionResult(
            content=content,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            api_usd=api_usd,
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

    def find_cheapest_offer(self, min_vram_mb: int, max_dph_usd: float) -> VastOffer:
        query = {
            "verified": {"eq": True},
            "rentable": {"eq": True},
            "num_gpus": {"eq": 1},
            "gpu_ram": {"gte": int(min_vram_mb)},
            "dph_total": {"lte": float(max_dph_usd)},
            "inet_down": {"gte": 200},
            "order": [["dph_total", "asc"]],
            "limit": 10,
            "type": "on-demand",
        }
        data = self._http("POST", f"{self.API_ROOT}/bundles/", self._headers(), query, 30.0)
        offers = data.get("offers") or []
        if not offers:
            raise ProviderError(
                f"No Vast.ai GPU offers found with VRAM >= {min_vram_mb} MB and <= ${max_dph_usd:.2f}/hr"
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
    ) -> int:
        env: dict[str, str] = {
            "-p 8000:8000": "1",
            "VLLM_API_KEY": vllm_api_key,
        }
        if model_override:
            env["VAST_MODEL"] = model_override
            env["VAST_SERVED_MODEL"] = model_override
        if hf_token:
            env["HF_TOKEN"] = hf_token
        payload = {
            "client_id": "me",
            "image": preset.vast_image,
            "disk": preset.vast_disk_gb,
            "env": env,
            "onstart": preset.vast_onstart,
            "runtype": "ssh_direc ssh_proxy",
        }
        data = self._http("PUT", f"{self.API_ROOT}/asks/{offer.offer_id}/", self._headers(), payload, 30.0)
        instance_id = data.get("new_contract")
        if not instance_id:
            raise ProviderError(f"Vast.ai failed to create instance from offer {offer.offer_id}: {data}")
        self.store.set_active_vast(int(instance_id), offer.dph_total)
        return int(instance_id)

    def wait_for_vllm(
        self,
        instance_id: int,
        *,
        vllm_api_key: str,
        timeout_s: float = 600.0,
    ) -> str:
        deadline = self._monotonic() + timeout_s
        auth_headers = {"Authorization": f"Bearer {vllm_api_key}"} if vllm_api_key else {}
        while self._monotonic() < deadline:
            if not self.store.is_enabled():
                raise ProviderError("Loop was turned OFF while waiting for Vast.ai GPU startup")
            info = self._http("GET", f"{self.API_ROOT}/instances/{instance_id}/", self._headers(), None, 30.0)
            inst = info.get("instances") or info
            if isinstance(inst, list) and inst:
                inst = inst[0]
            ip = inst.get("public_ipaddr")
            ports = inst.get("ports") or {}
            mapped = ports.get("8000/tcp") or []
            host_port = mapped[0].get("HostPort") if mapped and isinstance(mapped[0], dict) else None
            if ip and host_port:
                base_url = f"http://{ip}:{host_port}/v1"
                try:
                    models = self._http("GET", f"{base_url}/models", auth_headers, None, 10.0)
                    if models.get("data"):
                        return base_url
                except ProviderError:
                    pass
            self._sleep(10.0)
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
        ready_timeout_s: float = 600.0,
        forward_hf_token: bool = False,
    ) -> Iterator[VastInstance]:
        max_dph = max_dph_override if max_dph_override is not None else preset.vast_max_dph_usd
        offer = self.find_cheapest_offer(preset.vast_min_vram_mb, max_dph)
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
            gpu.base_url = self.wait_for_vllm(
                instance_id,
                vllm_api_key=vllm_api_key,
                timeout_s=ready_timeout_s,
            )
            yield gpu
        except BaseException:
            in_error = True
            raise
        finally:
            # Always record any remaining GPU wall time (including startup timeouts/errors).
            try:
                gpu.bill_elapsed(
                    self.store,
                    run_id=run_id or "vast-ephemeral",
                    problem_id=problem_id,
                    model=effective_model,
                    status="gpu_teardown",
                    note="instance shutdown",
                    monotonic_fn=self._monotonic,
                )
            except Exception as bill_exc:
                print(f"Warning: failed to write final GPU billing event: {bill_exc}", file=sys.stderr)
            try:
                self.destroy_instance(instance_id)
            except ProviderError as destroy_exc:
                print(
                    f"ERROR: failed to destroy Vast.ai GPU instance {instance_id} (kept in state.json): "
                    f"{destroy_exc}",
                    file=sys.stderr,
                )
                if not in_error:
                    raise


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
