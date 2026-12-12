"""Model presets and runtime configuration for the Stabileo Autoresearch loop."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path


@dataclass(frozen=True)
class ModelPreset:
    name: str
    provider: str  # "anthropic" | "openrouter" | "vast" | "openai_compat"
    model: str
    description: str
    base_url: str = ""
    # Fallback USD per 1M tokens when provider does not return usage.cost
    input_usd_per_mtok: float = 0.0
    output_usd_per_mtok: float = 0.0
    cache_write_usd_per_mtok: float = 0.0
    cache_read_usd_per_mtok: float = 0.0
    # Interactive compiler-tool turns per sample (used when provider == "anthropic")
    max_tool_turns: int = 12
    # Vast.ai GPU launch settings (used only when provider == "vast")
    vast_image: str = "vllm/vllm-openai:v0.19.0"
    vast_min_vram_mb: int = 0
    vast_min_compute_cap: int = 800
    vast_min_cuda: float = 12.9
    vast_cpu_arch: str = "amd64"
    vast_max_dph_usd: float = 1.20
    vast_disk_gb: int = 90
    vast_args: str = ""
    vast_onstart: str = ""
    # Recommended generation parameters
    temperature: float = 0.7
    top_p: float = 0.95
    max_tokens: int = 4096


PRESETS: dict[str, ModelPreset] = {
    "anthropic-sonnet-5-5": ModelPreset(
        name="anthropic-sonnet-5-5",
        provider="anthropic",
        model="claude-sonnet-5-5",
        base_url="https://api.anthropic.com/v1",
        description=(
            "Recommended default: Claude Sonnet 5.5 over minimal raw Anthropic Messages API with "
            "ephemeral prompt caching and live `check_lean` compiler tool loop (~$0.03-$0.06/proof, zero idle GPU)."
        ),
        input_usd_per_mtok=2.00,
        output_usd_per_mtok=10.00,
        cache_write_usd_per_mtok=2.50,
        cache_read_usd_per_mtok=0.10,
        max_tool_turns=12,
        temperature=1.0,
        top_p=1.0,
        max_tokens=16384,
    ),
    "anthropic-opus-5-5": ModelPreset(
        name="anthropic-opus-5-5",
        provider="anthropic",
        model="claude-opus-5-5",
        base_url="https://api.anthropic.com/v1",
        description=(
            "Escalation tier: Claude Opus 5.5 over minimal raw Anthropic Messages API with "
            "live `check_lean` compiler tool loop for grand-challenge proofs (~$0.10-$0.25/proof)."
        ),
        input_usd_per_mtok=4.00,
        output_usd_per_mtok=20.00,
        cache_write_usd_per_mtok=5.00,
        cache_read_usd_per_mtok=0.20,
        max_tool_turns=16,
        temperature=1.0,
        top_p=1.0,
        max_tokens=16384,
    ),
    "vast-goedel-v3-fp8": ModelPreset(
        name="vast-goedel-v3-fp8",
        provider="vast",
        model="PrincetonPLI/Goedel-Prover-V3-FP8",
        description=(
            "[Legacy / opt-in GPU] Princeton PLI Goedel-Prover-V3 (27B Lean 4 agent, ~28 GiB FP8) "
            "on an ephemeral amd64 Vast.ai GPU (48-96 GB) via vLLM 0.19.0."
        ),
        vast_image="vllm/vllm-openai:v0.19.0",
        vast_min_vram_mb=46000,
        vast_min_compute_cap=890,
        vast_min_cuda=12.9,
        vast_cpu_arch="amd64",
        vast_max_dph_usd=2.20,
        vast_disk_gb=120,
        vast_args=(
            "{model} "
            "--served-model-name {model} "
            "--host 0.0.0.0 --port 8000 "
            "--tensor-parallel-size 1 "
            "--max-model-len 32768 "
            "--max-num-seqs 8 "
            "--gpu-memory-utilization 0.90 "
            "--enable-prefix-caching "
            "--gdn-prefill-backend triton "
            "--reasoning-parser qwen3"
        ),
        temperature=0.7,
        top_p=0.95,
        max_tokens=8192,
    ),
    "vast-goedel-v2-8b": ModelPreset(
        name="vast-goedel-v2-8b",
        provider="vast",
        model="Goedel-LM/Goedel-Prover-V2-8B",
        description=(
            "Ultra-cheap Goedel-Prover-V2-8B Lean 4 prover on a single 24 GB amd64 Vast.ai GPU "
            "(RTX 3090/4090, ~$0.25-$0.50/hr) via vLLM."
        ),
        vast_image="vllm/vllm-openai:v0.19.0",
        vast_min_vram_mb=22000,
        vast_min_compute_cap=800,
        vast_min_cuda=12.9,
        vast_cpu_arch="amd64",
        vast_max_dph_usd=0.55,
        vast_disk_gb=70,
        vast_args=(
            "{model} "
            "--served-model-name {model} "
            "--host 0.0.0.0 --port 8000 "
            "--max-model-len 16384 "
            "--max-num-seqs 4"
        ),
        temperature=0.7,
        top_p=0.95,
        max_tokens=8192,
    ),
    "vast-loopedqwen": ModelPreset(
        name="vast-loopedqwen",
        provider="vast",
        model="loopedqwen",
        description=(
            "Recurrent-depth LoopedQwen (github.com/jasontitus/loopedqwen) served via vLLM "
            "on an ephemeral Vast.ai GPU for proof sketching and building-code spec drafting."
        ),
        vast_image="vllm/vllm-openai:v0.19.0",
        vast_min_vram_mb=46000,
        vast_min_compute_cap=800,
        vast_min_cuda=12.9,
        vast_cpu_arch="amd64",
        vast_max_dph_usd=1.50,
        vast_disk_gb=120,
        vast_onstart=(
            "nohup sh -c 'git clone --depth 1 https://github.com/jasontitus/loopedqwen /opt/loopedqwen && "
            "cd /opt/loopedqwen && pip install -q -e . && "
            "vllm serve \"${VAST_MODEL:-${LOOPEDQWEN_MODEL:-Qwen/Qwen3-32B}}\" "
            "--served-model-name \"${VAST_SERVED_MODEL:-loopedqwen}\" "
            "--host 0.0.0.0 --port 8000 --max-model-len 16384' "
            "> /var/log/vllm.log 2>&1 < /dev/null &"
        ),
        temperature=0.6,
        top_p=0.95,
        max_tokens=8192,
    ),
    "openrouter-qwen-coder": ModelPreset(
        name="openrouter-qwen-coder",
        provider="openrouter",
        model="qwen/qwen3-coder",
        base_url="https://openrouter.ai/api/v1",
        description="Low-cost Qwen coder model on OpenRouter (per-token billing, zero idle GPU cost).",
        input_usd_per_mtok=0.30,
        output_usd_per_mtok=1.20,
        temperature=0.6,
        top_p=0.95,
        max_tokens=4096,
    ),
    "openrouter-deepseek": ModelPreset(
        name="openrouter-deepseek",
        provider="openrouter",
        model="deepseek/deepseek-chat-v3-0324",
        base_url="https://openrouter.ai/api/v1",
        description="Low-cost DeepSeek V3 on OpenRouter for bulk lemma sketching and codecheck specs.",
        input_usd_per_mtok=0.27,
        output_usd_per_mtok=1.10,
        temperature=0.6,
        top_p=0.95,
        max_tokens=4096,
    ),
    "local-openai": ModelPreset(
        name="local-openai",
        provider="openai_compat",
        model="PrincetonPLI/Goedel-Prover-V3-FP8",
        base_url="http://127.0.0.1:8000/v1",
        description="Any already-running local/remote OpenAI-compatible vLLM or MLX endpoint ($0/hr).",
        temperature=0.7,
        top_p=0.95,
        max_tokens=8192,
    ),
}


@dataclass
class BudgetPolicy:
    max_usd_per_run: float = 2.00
    max_usd_per_day: float = 5.00
    max_gpu_minutes_per_day: float = 120.0
    max_gpu_minutes_per_run: float = 0.0
    max_attempts_per_problem: int = 16


@dataclass
class RunConfig:
    preset: ModelPreset
    budget: BudgetPolicy = field(default_factory=BudgetPolicy)
    model_override: str = ""
    base_url_override: str = ""
    rounds: int = 3
    samples_per_round: int = 2
    workers: int = 1
    loop_until_budget: bool = False
    output_dir: Path | None = None
    lean_timeout_s: int = 120
    vast_ready_timeout_s: int = 1200
    vast_max_dph_override: float | None = None
    vast_min_vram_override_mb: int | None = None
    forward_hf_token: bool = False
    dry_run: bool = False
    open_draft_pr: bool = False

    @property
    def effective_model(self) -> str:
        return self.model_override or self.preset.model

    @property
    def effective_base_url(self) -> str:
        return self.base_url_override or self.preset.base_url
