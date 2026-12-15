"""Persistent on/off kill switch, consumption ledger, file locking, and hard spend circuit breakers."""

from __future__ import annotations

from contextlib import contextmanager
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
import json
import math
import os
from pathlib import Path
import threading
from typing import Any, Iterator

try:
    import fcntl
except ImportError:  # pragma: no cover - non-POSIX fallback
    fcntl = None  # type: ignore[assignment]

from .config import BudgetPolicy


def utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def utc_day(ts: str | None = None) -> str:
    if ts and len(ts) >= 10:
        return ts[:10]
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


@dataclass
class ConsumptionEvent:
    timestamp: str
    run_id: str
    problem_id: str
    provider: str
    model: str
    prompt_tokens: int = 0
    completion_tokens: int = 0
    api_usd: float = 0.0
    gpu_name: str = ""
    gpu_seconds: float = 0.0
    gpu_usd: float = 0.0
    status: str = ""
    note: str = ""

    @property
    def total_usd(self) -> float:
        return float(self.api_usd) + float(self.gpu_usd)


class StateLockError(RuntimeError):
    """Raised when a concurrent autoresearch run already holds the run lock."""


class StateStore:
    """Manages `.autoresearch/state.json` (on/off switch + active Vast GPU) and `consumption.jsonl`."""

    def __init__(self, state_dir: Path) -> None:
        self.state_dir = state_dir
        self.state_path = state_dir / "state.json"
        self.ledger_path = state_dir / "consumption.jsonl"
        self._lock_path = state_dir / "state.lock"
        self._run_lock_path = state_dir / "run.lock"
        self._thread_lock = threading.Lock()

    def _ensure_dir(self) -> None:
        self.state_dir.mkdir(parents=True, exist_ok=True)

    @contextmanager
    def _state_lock(self) -> Iterator[None]:
        with self._thread_lock:
            self._ensure_dir()
            with self._lock_path.open("a+", encoding="utf-8") as lock_fh:
                if fcntl is not None:
                    fcntl.flock(lock_fh.fileno(), fcntl.LOCK_EX)
                try:
                    yield
                finally:
                    if fcntl is not None:
                        fcntl.flock(lock_fh.fileno(), fcntl.LOCK_UN)

    @contextmanager
    def acquire_run_lock(self) -> Iterator[None]:
        """Prevent two concurrent `autoresearch run` processes from clobbering budgets or GPUs."""
        self._ensure_dir()
        with self._run_lock_path.open("a+", encoding="utf-8") as lock_fh:
            if fcntl is not None:
                try:
                    fcntl.flock(lock_fh.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
                except BlockingIOError as exc:
                    raise StateLockError(
                        f"Another autoresearch run is already active in {self.state_dir}"
                    ) from exc
            try:
                lock_fh.seek(0)
                lock_fh.truncate()
                lock_fh.write(f"pid={os.getpid()} started={utc_now()}\n")
                lock_fh.flush()
                yield
            finally:
                if fcntl is not None:
                    fcntl.flock(lock_fh.fileno(), fcntl.LOCK_UN)

    def _default_state(self) -> dict[str, Any]:
        return {
            "enabled": False,
            "updated_at": None,
            "reason": "default_off",
            "active_vast_instance_id": None,
            "active_vast_dph_usd": 0.0,
        }

    def _read_state_unlocked(self) -> dict[str, Any]:
        if not self.state_path.is_file():
            return self._default_state()
        return json.loads(self.state_path.read_text(encoding="utf-8"))

    def _write_state_unlocked(self, data: dict[str, Any]) -> None:
        self._ensure_dir()
        tmp = self.state_path.with_suffix(f".json.tmp.{os.getpid()}")
        tmp.write_text(json.dumps(data, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        tmp.replace(self.state_path)

    def read_state(self) -> dict[str, Any]:
        with self._state_lock():
            return self._read_state_unlocked()

    def write_state(self, data: dict[str, Any]) -> None:
        with self._state_lock():
            self._write_state_unlocked(data)

    def set_enabled(self, enabled: bool, reason: str = "") -> dict[str, Any]:
        with self._state_lock():
            state = self._read_state_unlocked()
            state["enabled"] = bool(enabled)
            state["updated_at"] = utc_now()
            state["reason"] = reason or ("manual_on" if enabled else "manual_off")
            self._write_state_unlocked(state)
            return state

    def is_enabled(self) -> bool:
        return bool(self.read_state().get("enabled", False))

    def set_active_vast(self, instance_id: int | None, dph_usd: float = 0.0) -> None:
        with self._state_lock():
            state = self._read_state_unlocked()
            state["active_vast_instance_id"] = instance_id
            state["active_vast_dph_usd"] = float(dph_usd) if instance_id is not None else 0.0
            state["updated_at"] = utc_now()
            self._write_state_unlocked(state)

    def clear_active_vast_if_matches(self, instance_id: int) -> None:
        with self._state_lock():
            state = self._read_state_unlocked()
            if state.get("active_vast_instance_id") == instance_id:
                state["active_vast_instance_id"] = None
                state["active_vast_dph_usd"] = 0.0
                state["updated_at"] = utc_now()
                self._write_state_unlocked(state)

    def append_event(self, event: ConsumptionEvent) -> None:
        with self._state_lock():
            self._ensure_dir()
            with self.ledger_path.open("a", encoding="utf-8") as fh:
                fh.write(json.dumps(asdict(event), sort_keys=True) + "\n")
                fh.flush()

    def read_events(self) -> list[ConsumptionEvent]:
        with self._state_lock():
            if not self.ledger_path.is_file():
                return []
            events: list[ConsumptionEvent] = []
            for raw in self.ledger_path.read_text(encoding="utf-8").splitlines():
                line = raw.strip()
                if not line:
                    continue
                data = json.loads(line)
                events.append(ConsumptionEvent(**data))
            return events

    def summary(self, run_id: str | None = None, today: str | None = None) -> dict[str, Any]:
        day = today or utc_day()
        events = self.read_events()
        usd_today = 0.0
        usd_run = 0.0
        usd_total = 0.0
        gpu_sec_today = 0.0
        gpu_sec_run = 0.0
        gpu_sec_total = 0.0
        prompt_tokens_total = 0
        completion_tokens_total = 0
        attempts_total = 0
        proved_ids: set[str] = set()
        by_provider: dict[str, float] = {}

        for ev in events:
            cost = ev.total_usd
            usd_total += cost
            gpu_sec_total += ev.gpu_seconds
            prompt_tokens_total += ev.prompt_tokens
            completion_tokens_total += ev.completion_tokens
            by_provider[ev.provider] = by_provider.get(ev.provider, 0.0) + cost
            if utc_day(ev.timestamp) == day:
                usd_today += cost
                gpu_sec_today += ev.gpu_seconds
            if run_id and ev.run_id == run_id:
                usd_run += cost
                gpu_sec_run += ev.gpu_seconds
            if ev.status in ("proved", "lean_error", "sorry_rejected", "axiom_rejected", "signature_rejected"):
                attempts_total += 1
            if ev.status == "proved":
                proved_ids.add(ev.problem_id)

        state = self.read_state()
        return {
            "enabled": bool(state.get("enabled", False)),
            "state_reason": state.get("reason", ""),
            "updated_at": state.get("updated_at"),
            "active_vast_instance_id": state.get("active_vast_instance_id"),
            "day": day,
            "usd_today": round(usd_today, 6),
            "usd_run": round(usd_run, 6),
            "usd_total": round(usd_total, 6),
            "gpu_minutes_today": round(gpu_sec_today / 60.0, 2),
            "gpu_minutes_run": round(gpu_sec_run / 60.0, 2),
            "gpu_minutes_total": round(gpu_sec_total / 60.0, 2),
            "prompt_tokens_total": prompt_tokens_total,
            "completion_tokens_total": completion_tokens_total,
            "attempts_total": attempts_total,
            "proved_problems": sorted(proved_ids),
            "usd_by_provider": {k: round(v, 6) for k, v in sorted(by_provider.items())},
        }

    def check_budget(self, policy: BudgetPolicy, run_id: str, today: str | None = None) -> tuple[bool, str]:
        if not self.is_enabled():
            return False, "loop is turned OFF (run `autoresearch on` to enable)"
        for name, val in (
            ("max_usd_per_run", policy.max_usd_per_run),
            ("max_usd_per_day", policy.max_usd_per_day),
            ("max_gpu_minutes_per_day", policy.max_gpu_minutes_per_day),
            ("max_gpu_minutes_per_run", policy.max_gpu_minutes_per_run),
        ):
            if not math.isfinite(val) or val < 0.0:
                return False, f"invalid budget policy: {name}={val!r}"
        stats = self.summary(run_id=run_id, today=today)
        if stats["usd_run"] >= policy.max_usd_per_run:
            return False, f"per-run budget reached (${stats['usd_run']:.4f} >= ${policy.max_usd_per_run:.2f})"
        if policy.max_gpu_minutes_per_run > 0 and stats["gpu_minutes_run"] >= policy.max_gpu_minutes_per_run:
            return False, (
                f"per-run GPU time cap reached ({stats['gpu_minutes_run']:.1f}m >= "
                f"{policy.max_gpu_minutes_per_run:.1f}m)"
            )
        if stats["usd_today"] >= policy.max_usd_per_day:
            return False, f"daily budget reached (${stats['usd_today']:.4f} >= ${policy.max_usd_per_day:.2f})"
        if stats["gpu_minutes_today"] >= policy.max_gpu_minutes_per_day:
            return False, (
                f"daily GPU time cap reached ({stats['gpu_minutes_today']:.1f}m >= "
                f"{policy.max_gpu_minutes_per_day:.1f}m)"
            )
        return True, "ok"
