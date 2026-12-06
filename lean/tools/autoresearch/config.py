"""Model presets and runtime configuration for the Stabileo Autoresearch loop."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class ModelPreset:
    name: str
    provider: str  # "openrouter" | "vast" | "openai_compat"
    model: str
    description: str
    base_url: str = ""
    # Fallback USD per 1M tokens when provider does not return usage.cost
    input_usd_per_mtok: float = 0.0
    output_usd_per_mtok: float = 0.0
    # Vast.ai GPU launch settings (used only when provider == "vast")
    vast_image: str = "vllm/vllm-openai:latest"
    vast_min_vram_mb: int = 0
    vast_max_dph_usd: float = 1.20
    vast_disk_gb: int = 90
    vast_onstart: str = ""
    # Recommended generation parameters
    temperature: float = 0.7
    max_tokens: int = 4096


PRESETS: dict[str, ModelPreset] = {
    "vast-goedel-v3-fp8": ModelPreset(
        name="vast-goedel-v3-fp8",
        provider="vast",
        model="PrincetonPLI/Goedel-Prover-V3-FP8",
        description=(
            "Princeton PLI Goedel-Prover-V3 (27B Lean 4 agent fine-tuned from Qwen3.8-27B, "
            "~28 GiB FP8) on a single 48-80 GB Vast.ai GPU via vLLM."
        ),
        vast_image="vllm/vllm-openai:latest",
        vast_min_vram_mb=44000,
        vast_max_dph_usd=1.20,
        vast_disk_gb=100,
        vast_onstart=(
            "python3 -m vllm.entrypoints.openai.api_server "
            "--model ${VAST_MODEL:-PrincetonPLI/Goedel-Prover-V3-FP8} "
            "--served-model-name ${VAST_SERVED_MODEL:-PrincetonPLI/Goedel-Prover-V3-FP8} "
            "--api-key \"${VLLM_API_KEY}\" "
            "--host 0.0.0.0 --port 8000 --max-model-len 16384"
        ),
        temperature=0.6,
        max_tokens=4096,
    ),
    "vast-goedel-v2-8b": ModelPreset(
        name="vast-goedel-v2-8b",
        provider="vast",
        model="Goedel-LM/Goedel-Prover-V2-8B",
        description=(
            "Ultra-cheap Goedel-Prover-V2-8B Lean 4 prover on a single 24 GB Vast.ai GPU "
            "(RTX 3090/4090, ~$0.25-$0.45/hr) via vLLM."
        ),
        vast_image="vllm/vllm-openai:latest",
        vast_min_vram_mb=22000,
        vast_max_dph_usd=0.50,
        vast_disk_gb=60,
        vast_onstart=(
            "python3 -m vllm.entrypoints.openai.api_server "
            "--model ${VAST_MODEL:-Goedel-LM/Goedel-Prover-V2-8B} "
            "--served-model-name ${VAST_SERVED_MODEL:-Goedel-LM/Goedel-Prover-V2-8B} "
            "--api-key \"${VLLM_API_KEY}\" "
            "--host 0.0.0.0 --port 8000 --max-model-len 16384"
        ),
        temperature=0.7,
        max_tokens=4096,
    ),
    "vast-loopedqwen": ModelPreset(
        name="vast-loopedqwen",
        provider="vast",
        model="loopedqwen",
        description=(
            "Recurrent-depth LoopedQwen (github.com/jasontitus/loopedqwen) served via vLLM "
            "on an ephemeral Vast.ai GPU for proof sketching and building-code spec drafting."
        ),
        vast_image="vllm/vllm-openai:latest",
        vast_min_vram_mb=44000,
        vast_max_dph_usd=1.25,
        vast_disk_gb=120,
        vast_onstart=(
            "git clone --depth 1 https://github.com/jasontitus/loopedqwen /opt/loopedqwen && "
            "cd /opt/loopedqwen && pip install -q -e . && "
            "python3 -m vllm.entrypoints.openai.api_server "
            "--model ${VAST_MODEL:-${LOOPEDQWEN_MODEL:-Qwen/Qwen3-32B}} "
            "--served-model-name ${VAST_SERVED_MODEL:-loopedqwen} "
            "--api-key \"${VLLM_API_KEY}\" "
            "--host 0.0.0.0 --port 8000 --max-model-len 16384"
        ),
        temperature=0.6,
        max_tokens=4096,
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
        max_tokens=4096,
    ),
    "local-openai": ModelPreset(
        name="local-openai",
        provider="openai_compat",
        model="PrincetonPLI/Goedel-Prover-V3-FP8",
        base_url="http://127.0.0.1:8000/v1",
        description="Any already-running local/remote OpenAI-compatible vLLM or MLX endpoint ($0/hr).",
        temperature=0.6,
        max_tokens=4096,
    ),
}


@dataclass
class BudgetPolicy:
    max_usd_per_run: float = 2.00
    max_usd_per_day: float = 5.00
    max_gpu_minutes_per_day: float = 120.0
    max_attempts_per_problem: int = 16


@dataclass
class RunConfig:
    preset: ModelPreset
    budget: BudgetPolicy = field(default_factory=BudgetPolicy)
    model_override: str = ""
    base_url_override: str = ""
    rounds: int = 3
    samples_per_round: int = 2
    lean_timeout_s: int = 120
    vast_ready_timeout_s: int = 600
    forward_hf_token: bool = False
    dry_run: bool = False
    open_draft_pr: bool = False

    @property
    def effective_model(self) -> str:
        return self.model_override or self.preset.model

    @property
    def effective_base_url(self) -> str:
        return self.base_url_override or self.preset.base_url
