"""Worker client bridging the Stabileo Admin Autoresearch queue to `lean/tools/autoresearch`."""

from __future__ import annotations

from contextlib import contextmanager
import json
import os
from pathlib import Path
import socket
import tempfile
import threading
import time
from typing import Any, Iterator
import urllib.error
import urllib.parse
import urllib.request

from .config import PRESETS, BudgetPolicy, RunConfig
from .ledger import StateStore
from .providers import ProviderError
from .runner import RunOutcome, run_problems_loop
from .verifier import parse_open_problems


class WorkerError(RuntimeError):
    """Raised when the worker API returns an unexpected response."""

    def __init__(self, message: str, status: int | None = None) -> None:
        super().__init__(message)
        self.status = status


class _NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    """Refuse HTTP redirects so the worker bearer token can never cross origins."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):  # type: ignore[override]
        raise WorkerError(f"Refused redirect (HTTP {code}) from worker endpoint", status=code)


def _validate_api_url(api_url: str) -> str:
    parsed = urllib.parse.urlparse(api_url.strip())
    if parsed.scheme == "https" and parsed.netloc:
        return api_url.strip().rstrip("/")
    if parsed.scheme == "http" and parsed.hostname in ("127.0.0.1", "localhost"):
        return api_url.strip().rstrip("/")
    raise WorkerError("Worker --api-url must use https:// (or http://127.0.0.1 / http://localhost for local dev)")


class WorkerClient:
    """Thin HTTPS-only, no-redirect JSON client for `/api/v1/autoresearch/worker/*`."""

    def __init__(self, api_url: str, token: str, timeout_s: float = 30.0) -> None:
        self.base_url = _validate_api_url(api_url) + "/api/v1/autoresearch/worker"
        self.token = token
        self.timeout_s = timeout_s
        self._opener = urllib.request.build_opener(_NoRedirectHandler())

    def _post(self, path: str, payload: dict[str, Any]) -> dict[str, Any]:
        req = urllib.request.Request(
            f"{self.base_url}{path}",
            data=json.dumps(payload).encode("utf-8"),
            method="POST",
            headers={
                "Authorization": f"Bearer {self.token}",
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
        )
        try:
            with self._opener.open(req, timeout=self.timeout_s) as resp:
                raw = resp.read().decode("utf-8")
                return json.loads(raw) if raw else {}
        except urllib.error.HTTPError as exc:
            raise WorkerError(f"HTTP {exc.code} from {path}", status=exc.code) from exc
        except urllib.error.URLError as exc:
            raise WorkerError(f"Network error calling {path}: {exc.reason}") from exc

    def claim(
        self,
        worker_id: str,
        *,
        providers: list[str] | None = None,
        gpu: str = "",
        max_workers: int = 1,
    ) -> dict[str, Any] | None:
        payload: dict[str, Any] = {"worker_id": worker_id}
        if providers:
            payload["providers"] = providers
        if gpu:
            payload["gpu"] = gpu[:100]
        if max_workers and max_workers > 0:
            payload["max_workers"] = max_workers
        res = self._post("/claim", payload)
        return res.get("data")

    def heartbeat(self, run_id: str, metrics: dict[str, Any]) -> dict[str, Any]:
        res = self._post(f"/runs/{run_id}/heartbeat", metrics)
        return res.get("data") or {}

    def complete(self, run_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        res = self._post(f"/runs/{run_id}/complete", payload)
        return res.get("data") or {}


@contextmanager
def _scoped_env(credentials: dict[str, str]) -> Iterator[None]:
    """Temporarily inject scoped run credentials into process memory, restoring on exit."""
    previous: dict[str, str | None] = {k: os.environ.get(k) for k in credentials}
    try:
        for key, value in credentials.items():
            if isinstance(value, str) and value:
                os.environ[key] = value
        yield
    finally:
        for key, old_val in previous.items():
            if old_val is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = old_val


def _scrub_secrets(text: str, secrets: list[str]) -> str:
    cleaned = text
    for secret in secrets:
        if secret and len(secret) >= 6:
            cleaned = cleaned.replace(secret, "[REDACTED]")
    return cleaned[:900]


def _delta_metrics(before: dict[str, Any], after: dict[str, Any]) -> dict[str, Any]:
    return {
        "usd_spent": round(max(0.0, float(after["usd_total"]) - float(before["usd_total"])), 6),
        "gpu_minutes": round(max(0.0, float(after["gpu_minutes_total"]) - float(before["gpu_minutes_total"])), 3),
        "prompt_tokens": max(0, int(after["prompt_tokens_total"]) - int(before["prompt_tokens_total"])),
        "completion_tokens": max(
            0, int(after["completion_tokens_total"]) - int(before["completion_tokens_total"])
        ),
        "attempts": max(0, int(after["attempts_total"]) - int(before["attempts_total"])),
    }


def _complete_with_retry(client: WorkerClient, run_id: str, payload: dict[str, Any], attempts: int = 3) -> None:
    last_exc: Exception | None = None
    for idx in range(attempts):
        try:
            client.complete(run_id, payload)
            return
        except Exception as exc:
            last_exc = exc
            if idx + 1 < attempts:
                time.sleep(0.5 * (idx + 1))
    if last_exc is not None:
        raise last_exc


def execute_claimed_run(
    *,
    lean_root: Path,
    store: StateStore,
    client: WorkerClient,
    claimed: dict[str, Any],
    heartbeat_interval_s: float = 15.0,
    max_hb_failures: int = 3,
    max_workers: int = 8,
    run_fn=run_problems_loop,
) -> list[RunOutcome]:
    """Execute one claimed Admin run with scoped in-memory credentials, lease heartbeats, and scrubbed errors."""
    run = claimed["run"]
    lease_token = str(claimed.get("lease_token") or "")
    credentials: dict[str, str] = claimed.get("credentials") or {}
    run_id: str = run["id"]
    secret_values = [v for v in credentials.values() if isinstance(v, str) and v]

    preset_name = run["preset"]
    if preset_name not in PRESETS:
        _complete_with_retry(
            client,
            run_id,
            {
                "lease_token": lease_token,
                "status": "failed",
                "stop_reason": "unknown_preset",
                "error_message": f"Unknown preset: {preset_name}",
            },
        )
        return []

    preset = PRESETS[preset_name]
    problems = parse_open_problems(lean_root / "structlean" / "OPEN_PROBLEMS.md")
    by_id = {p.problem_id.upper(): p for p in problems}
    for extra_name in ("USEFUL_TARGETS.md", "PACK_V3_USEFUL.md"):
        extra_path = lean_root / "structlean" / extra_name
        if extra_path.is_file():
            for prob in parse_open_problems(extra_path):
                by_id.setdefault(prob.problem_id.upper(), prob)
    target_key = str(run["problem"]).upper()
    if target_key == "ALL":
        target_problems = problems
    elif "," in target_key:
        raw_parts = target_key.split(",")
        if any(not tok.strip() for tok in raw_parts):
            target_problems = []
        else:
            parts = [tok.strip() for tok in raw_parts]
            target_problems = [by_id[tok] for tok in dict.fromkeys(parts)] if all(
                tok in by_id for tok in parts
            ) else []
    else:
        target_problems = [by_id[target_key]] if target_key in by_id else []
    if not target_problems:
        _complete_with_retry(
            client,
            run_id,
            {
                "lease_token": lease_token,
                "status": "failed",
                "stop_reason": "unknown_problem",
                "error_message": f"Unknown problem: {target_key}",
            },
        )
        return []

    # Never allow base_url_override on credentialed third-party presets (openrouter / vast).
    base_url_override = str(run.get("base_url_override") or "") if preset.provider == "openai_compat" else ""

    requested_workers = int(run.get("workers", 1) or 1)
    effective_workers = max(1, min(8, requested_workers, max(1, int(max_workers))))

    cfg = RunConfig(
        preset=preset,
        budget=BudgetPolicy(
            max_usd_per_run=float(run.get("max_usd_per_run", 2.0)),
            max_usd_per_day=float(run.get("max_usd_per_day", 5.0)),
            max_gpu_minutes_per_day=float(run.get("max_gpu_minutes_per_day", 120.0)),
            max_gpu_minutes_per_run=float(run.get("max_gpu_minutes_per_run", 0.0) or 0.0),
            max_attempts_per_problem=int(run.get("max_attempts_per_problem", 16)),
        ),
        model_override=str(run.get("model_override") or ""),
        base_url_override=base_url_override,
        rounds=int(run.get("rounds", 3)),
        samples_per_round=int(run.get("samples_per_round", 2)),
        workers=effective_workers,
        lean_timeout_s=int(run.get("lean_timeout_s", 120)),
        forward_hf_token=bool(run.get("forward_hf_token", False)),
        dry_run=bool(run.get("dry_run", False)),
    )

    was_enabled = store.is_enabled()
    before = store.summary()
    stop_event = threading.Event()
    admin_stopped = threading.Event()
    heartbeat_lost = threading.Event()

    def _heartbeat_loop() -> None:
        consecutive_failures = 0
        while not stop_event.wait(heartbeat_interval_s):
            try:
                metrics = _delta_metrics(before, store.summary())
                metrics["lease_token"] = lease_token
                hb = client.heartbeat(run_id, metrics)
                if stop_event.is_set():
                    return
                consecutive_failures = 0
                if hb.get("should_stop"):
                    admin_stopped.set()
                    store.set_enabled(False, reason=f"admin_stop:{run_id}")
                    return
            except WorkerError as exc:
                if stop_event.is_set():
                    return
                consecutive_failures += 1
                if exc.status in (401, 403, 404) or consecutive_failures >= max_hb_failures:
                    heartbeat_lost.set()
                    store.set_enabled(False, reason=f"heartbeat_lost:{run_id}")
                    return
            except Exception:
                if stop_event.is_set():
                    return
                consecutive_failures += 1
                if consecutive_failures >= max_hb_failures:
                    heartbeat_lost.set()
                    store.set_enabled(False, reason=f"heartbeat_lost:{run_id}")
                    return

    hb_thread = threading.Thread(target=_heartbeat_loop, daemon=True)
    outcomes: list[RunOutcome] = []
    error_message: str | None = None
    try:
        store.set_enabled(True, reason=f"admin_run:{run_id}")
        hb_thread.start()
        with _scoped_env(credentials):
            outcomes = run_fn(lean_root=lean_root, store=store, problems=target_problems, cfg=cfg)
    except (ProviderError, Exception) as exc:
        error_message = _scrub_secrets(str(exc), secret_values)
    finally:
        stop_event.set()
        hb_thread.join(timeout=2.0)
        if not was_enabled or admin_stopped.is_set() or heartbeat_lost.is_set():
            store.set_enabled(False, reason=f"admin_run_done:{run_id}")

    metrics = _delta_metrics(before, store.summary())
    proved = any(o.proved for o in outcomes)
    output_file = next((str(o.output_file) for o in outcomes if o.output_file), None)
    stop_reason = outcomes[-1].stop_reason if outcomes else ("error" if error_message else "done")

    if admin_stopped.is_set():
        status = "cancelled"
        stop_reason = "admin_cancelled"
    elif heartbeat_lost.is_set():
        status = "failed"
        stop_reason = "heartbeat_lost"
    elif error_message is not None:
        status = "failed"
    elif not proved and stop_reason.startswith("provider_unreachable"):
        status = "failed"
    else:
        status = "completed"

    payload: dict[str, Any] = {
        **metrics,
        "lease_token": lease_token,
        "status": status,
        "proved": proved,
        "stop_reason": stop_reason[:120],
    }
    if output_file:
        payload["output_file"] = output_file[:300]
        if proved:
            try:
                proof_path = Path(output_file)
                if not proof_path.is_absolute():
                    proof_path = lean_root / proof_path
                raw_proof = proof_path.read_text(encoding="utf-8", errors="replace")
                if raw_proof.strip():
                    payload["proof_code"] = raw_proof[:65_536]
            except OSError:
                pass
    axioms: list[str] | None = None
    for out in outcomes:
        out_axioms = getattr(out, "axioms", None)
        if out.proved and isinstance(out_axioms, list):
            axioms = [str(a).strip() for a in out_axioms if str(a).strip()][:16]
            break
    if axioms is not None:
        payload["axioms"] = axioms
    if error_message:
        payload["error_message"] = error_message

    _complete_with_retry(client, run_id, payload)
    return outcomes


def run_worker_loop(
    *,
    lean_root: Path,
    store: StateStore,
    api_url: str,
    token: str,
    worker_id: str = "",
    poll_interval_s: float = 10.0,
    once: bool = False,
    providers: list[str] | None = None,
    gpu: str = "",
    max_workers: int = 1,
) -> int:
    """Poll the Stabileo backend for queued Autoresearch runs and execute them."""
    wid = worker_id.strip() or f"{socket.gethostname()}-{os.getpid()}"
    client = WorkerClient(api_url, token)

    while True:
        claimed = client.claim(wid, providers=providers, gpu=gpu, max_workers=max_workers)
        if claimed is None:
            if once:
                print("No queued Autoresearch runs.")
                return 0
            time.sleep(poll_interval_s)
            continue

        run = claimed["run"]
        print(f"Claimed run {run['id']} ({run['preset']} on {run['problem']}, dry_run={run['dry_run']})")
        # Isolate each claimed run in its own StateStore so local CLI `on`/`off` state is untouched.
        with tempfile.TemporaryDirectory(prefix=f"ar-run-{str(run['id'])[:8]}-") as run_dir:
            run_store = StateStore(Path(run_dir))
            outcomes = execute_claimed_run(
                lean_root=lean_root,
                store=run_store,
                client=client,
                claimed=claimed,
                max_workers=max_workers,
            )
        for out in outcomes:
            print(f"  [{out.problem_id}] proved={out.proved} attempts={out.attempts} reason={out.stop_reason}")
        if once:
            return 0
