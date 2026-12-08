defmodule StabileoAuth.Autoresearch do
  @moduledoc """
  Admin configuration, encrypted provider API keys, one-time-display worker
  tokens, budget guardrails, and run queue for the Stabileo Autoresearch Lean 4
  prover loop (`lean/tools/autoresearch`).
  """

  import Ecto.Query

  alias StabileoAuth.{AdminAudit, SecretBox}
  alias StabileoAuth.Autoresearch.{Analytics, HttpClient, PublicSummary, Submissions, Workers}
  alias StabileoRepo.{Listing, Repo, SystemSettings}
  alias StabileoRepo.Schemas.{Account, AutoresearchRun, SystemSetting}

  @config_key "autoresearch_config"
  @secrets_key "autoresearch_secrets"
  @worker_key "autoresearch_worker"
  @max_key_bytes 512
  @min_worker_token_bytes 32
  @stale_lease_seconds 600

  @providers [
    %{
      id: "openrouter_api_key",
      env_var: "OPENROUTER_API_KEY",
      env_key: :openrouter_api_key,
      verifiable: true
    },
    %{
      id: "vast_api_key",
      env_var: "VAST_API_KEY",
      env_key: :vast_api_key,
      verifiable: true
    },
    %{
      id: "hf_token",
      env_var: "HF_TOKEN",
      env_key: :hf_token,
      verifiable: true
    },
    %{
      id: "openai_compat_api_key",
      env_var: "OPENAI_COMPAT_API_KEY",
      env_key: :openai_compat_api_key,
      verifiable: false
    }
  ]

  @provider_by_id Map.new(@providers, &{&1.id, &1})

  @presets [
    %{
      name: "openrouter-qwen-coder",
      provider: "openrouter",
      model: "qwen/qwen3-coder",
      base_url: "https://openrouter.ai/api/v1",
      cost_label: "$0.30 / $1.20 per 1M tok · zero idle GPU",
      required_key: "openrouter_api_key"
    },
    %{
      name: "openrouter-deepseek",
      provider: "openrouter",
      model: "deepseek/deepseek-chat-v3-0324",
      base_url: "https://openrouter.ai/api/v1",
      cost_label: "$0.27 / $1.10 per 1M tok · zero idle GPU",
      required_key: "openrouter_api_key"
    },
    %{
      name: "vast-goedel-v3-fp8",
      provider: "vast",
      model: "PrincetonPLI/Goedel-Prover-V3-FP8",
      base_url: "",
      cost_label: "<= $1.20/hr · 44+ GB VRAM (vLLM)",
      required_key: "vast_api_key"
    },
    %{
      name: "vast-goedel-v2-8b",
      provider: "vast",
      model: "Goedel-LM/Goedel-Prover-V2-8B",
      base_url: "",
      cost_label: "<= $0.50/hr · 24 GB VRAM (vLLM)",
      required_key: "vast_api_key"
    },
    %{
      name: "vast-loopedqwen",
      provider: "vast",
      model: "loopedqwen",
      base_url: "",
      cost_label: "<= $1.25/hr · 44+ GB VRAM (LoopedQwen)",
      required_key: "vast_api_key"
    },
    %{
      name: "local-openai",
      provider: "openai_compat",
      model: "PrincetonPLI/Goedel-Prover-V3-FP8",
      base_url: "http://127.0.0.1:8000/v1",
      cost_label: "$0/hr · self-hosted OpenAI-compatible vLLM/MLX",
      required_key: nil
    }
  ]

  @preset_by_name Map.new(@presets, &{&1.name, &1})
  @problems ~w(OP-01 OP-02 OP-03 OP-04 OP-05 OP-06 OP-07 OP-08 OP-09 OP-10 OP-11 OP-12 ALL)

  @default_config %{
    "enabled" => false,
    "default_preset" => "openrouter-qwen-coder",
    "default_problem" => "OP-07",
    "model_override" => "",
    "base_url_override" => "",
    "max_usd_per_run" => 2.0,
    "max_usd_per_day" => 5.0,
    "max_gpu_minutes_per_day" => 120,
    "max_attempts_per_problem" => 16,
    "rounds" => 3,
    "samples_per_round" => 2,
    "lean_timeout_s" => 120,
    "forward_hf_token" => false
  }

  @config_keys Map.keys(@default_config)
  @sortable_runs [
    :inserted_at,
    :started_at,
    :finished_at,
    :status,
    :usd_spent,
    :attempts,
    :priority
  ]
  @catalog_problems Enum.reject(@problems, &(&1 == "ALL"))

  def presets, do: @presets
  def problems, do: @problems
  def provider_ids, do: Enum.map(@providers, & &1.id)

  @doc "Full admin overview: config, masked key status, worker fleet, spend ledger, charts, presets."
  def overview do
    worker = worker_token_status()

    %{
      config: config(),
      keys: key_statuses(),
      worker: worker,
      worker_configured: worker.configured,
      summary: spend_summary(),
      daily_series: Analytics.daily_series(14),
      model_breakdown: Analytics.model_breakdown(),
      workers: Workers.list_recent(),
      presets: @presets,
      problems: @problems
    }
  end

  @doc "Live runtime config merged with safe defaults (`enabled` defaults to false)."
  def config do
    stored = SystemSettings.get(@config_key) || %{}
    Map.merge(@default_config, Map.take(stored, @config_keys))
  rescue
    _ -> @default_config
  end

  @doc "Whether the master kill switch is currently ON."
  def enabled?, do: config()["enabled"] == true

  @doc """
  Update live Autoresearch settings and budget caps under a row lock so concurrent
  saves cannot overwrite a kill-switch flip; turning OFF cancels queued runs atomically.
  """
  def update_config(%Account{} = admin, params) when is_map(params) do
    changes = Map.take(params, @config_keys)

    with :ok <- validate_config_changes(changes),
         normalized = normalize_config_changes(changes),
         {:ok, _} <-
           AdminAudit.run(admin, "autoresearch.config", fn ->
             locked_persist_config(normalized, changes)
           end) do
      PublicSummary.invalidate()
      {:ok, overview()}
    end
  end

  defp locked_persist_config(normalized, raw_changes) do
    current = read_locked_config()
    next = Map.merge(current, normalized)

    with :ok <- validate_cross_fields(next),
         {:ok, _} <-
           SystemSettings.set(
             @config_key,
             next,
             "Autoresearch prover loop kill switch, defaults and spend guardrails"
           ) do
      cancelled =
        if Map.get(raw_changes, "enabled") == false,
          do: cancel_all_queued("kill_switch_off"),
          else: 0

      details =
        if cancelled > 0,
          do: Map.put(raw_changes, "cancelled_queued_runs", cancelled),
          else: raw_changes

      {:ok, next, {"autoresearch", "config"}, details}
    end
  end

  defp read_locked_config do
    case Repo.one(from(s in SystemSetting, where: s.key == ^@config_key, lock: "FOR UPDATE")) do
      %SystemSetting{value: val} when is_map(val) ->
        Map.merge(@default_config, Map.take(val, @config_keys))

      _ ->
        @default_config
    end
  end

  @doc "Encrypt and store a provider API key in Postgres. Never logs or returns plaintext."
  def set_key(%Account{} = admin, provider, raw_value) do
    with {:ok, spec} <- fetch_provider(provider),
         {:ok, trimmed} <- validate_secret(raw_value),
         {:ok, ciphertext} <- SecretBox.encrypt(trimmed, aad_for(spec.id)),
         {:ok, _} <- persist_key(admin, spec, ciphertext, SecretBox.hint(trimmed)) do
      {:ok, key_status(spec)}
    end
  end

  defp persist_key(admin, spec, ciphertext, hint) do
    entry = %{
      "ciphertext" => ciphertext,
      "hint" => hint,
      "updated_at" => utc_now_iso(),
      "updated_by" => admin.email
    }

    AdminAudit.run(admin, "autoresearch.key_set", fn ->
      with {:ok, _} <-
             SystemSettings.merge(
               @secrets_key,
               %{spec.id => entry},
               "Encrypted Autoresearch provider API keys (AES-256-GCM)"
             ) do
        {:ok, entry, {"autoresearch_key", spec.id}, %{"provider" => spec.id, "hint" => hint}}
      end
    end)
  end

  @doc "Remove a DB-stored provider API key (deploy env fallback, if any, remains read-only)."
  def clear_key(%Account{} = admin, provider) do
    with {:ok, spec} <- fetch_provider(provider),
         {:ok, _} <- delete_key_entry(admin, spec) do
      {:ok, key_status(spec)}
    end
  end

  defp delete_key_entry(admin, spec) do
    AdminAudit.run(admin, "autoresearch.key_clear", fn ->
      now = utc_now()

      from(s in SystemSetting, where: s.key == ^@secrets_key)
      |> Repo.update_all(
        set: [value: dynamic([s], fragment("? - ?", s.value, ^spec.id)), updated_at: now]
      )

      {:ok, :cleared, {"autoresearch_key", spec.id}, %{"provider" => spec.id}}
    end)
  end

  @doc """
  Test connectivity and credit status of a configured provider key against its
  pinned HTTPS API without ever exposing the key or raw upstream errors.
  """
  def verify_key(provider) do
    with {:ok, spec} <- fetch_provider(provider),
         :ok <- ensure_verifiable(spec),
         {:ok, secret, source} <- resolve_secret(spec.id) do
      perform_verify(spec.id, secret, source)
    end
  end

  @doc """
  Generate or rotate the Lean worker bearer token. Only the SHA-256 hash and a
  safe hint are persisted; the raw token is returned ONCE in the response.
  """
  def generate_worker_token(%Account{} = admin) do
    raw_token = "stbl_ar_" <> Base.url_encode64(:crypto.strong_rand_bytes(32), padding: false)
    hint = SecretBox.hint(raw_token)

    entry = %{
      "token_hash" => sha256_hex(raw_token),
      "hint" => hint,
      "revoked" => false,
      "updated_at" => utc_now_iso(),
      "updated_by" => admin.email
    }

    with {:ok, _} <- persist_worker_token(admin, entry, hint) do
      {:ok, %{token: raw_token, status: worker_token_status()}}
    end
  end

  defp persist_worker_token(admin, entry, hint) do
    AdminAudit.run(admin, "autoresearch.worker_token_rotate", fn ->
      with {:ok, _} <-
             SystemSettings.set(
               @worker_key,
               entry,
               "SHA-256 hash of the Autoresearch Lean worker bearer token"
             ) do
        {:ok, entry, {"autoresearch", "worker_token"}, %{"hint" => hint}}
      end
    end)
  end

  @doc """
  Revoke the worker token explicitly (fail-closed: never silently falls back to an
  older deploy env token until rotated again).
  """
  def revoke_worker_token(%Account{} = admin) do
    entry = %{
      "revoked" => true,
      "updated_at" => utc_now_iso(),
      "updated_by" => admin.email
    }

    with {:ok, _} <- persist_worker_revocation(admin, entry) do
      {:ok, worker_token_status()}
    end
  end

  defp persist_worker_revocation(admin, entry) do
    AdminAudit.run(admin, "autoresearch.worker_token_revoke", fn ->
      with {:ok, _} <-
             SystemSettings.set(
               @worker_key,
               entry,
               "Explicitly revoked Autoresearch worker token"
             ) do
        {:ok, :revoked, {"autoresearch", "worker_token"}, %{}}
      end
    end)
  end

  @doc "Queue a prover run from the Admin UI, enforcing kill switch, key presence, and daily budgets."
  def enqueue_run(%Account{} = admin, params) when is_map(params) do
    dry_run = Map.get(params, "dry_run", false) == true

    result =
      AdminAudit.run(admin, "autoresearch.run_enqueue", fn ->
        enqueue_locked_run_in_tx(admin, params, dry_run)
      end)

    if match?({:ok, _}, result), do: PublicSummary.invalidate()
    result
  end

  @doc false
  def enqueue_locked_run_in_tx(admin, params, dry_run) do
    enqueue_locked_run(admin, params, dry_run)
  end

  defp enqueue_locked_run(admin, params, dry_run) do
    cfg = read_locked_config()
    preset_name = Map.get(params, "preset", cfg["default_preset"])

    with {:ok, preset} <- fetch_preset(preset_name),
         :ok <- ensure_run_allowed(cfg, preset, dry_run) do
      changeset =
        %AutoresearchRun{}
        |> AutoresearchRun.enqueue_changeset(build_run_attrs(params, cfg, preset, dry_run))
        |> Ecto.Changeset.put_change(:requested_by_id, admin.id)

      insert_audited_run(changeset)
    end
  end

  defp insert_audited_run(changeset) do
    case Repo.insert(changeset) do
      {:ok, run} ->
        run = Repo.preload(run, :requested_by)

        details = %{
          "preset" => run.preset,
          "problem" => run.problem,
          "dry_run" => run.dry_run,
          "max_usd_per_run" => Decimal.to_float(run.max_usd_per_run)
        }

        {:ok, run, {"autoresearch_run", run.id}, details}

      {:error, cs} ->
        {:error, cs}
    end
  end

  defp build_run_attrs(params, cfg, preset, dry_run) do
    base_url =
      if preset.provider == "openai_compat",
        do: Map.get(params, "base_url_override", cfg["base_url_override"]),
        else: Map.get(params, "base_url_override", "")

    max_day =
      clamp_cap(
        Map.get(params, "max_usd_per_day", cfg["max_usd_per_day"]),
        cfg["max_usd_per_day"]
      )

    max_run =
      params
      |> Map.get("max_usd_per_run", cfg["max_usd_per_run"])
      |> clamp_cap(cfg["max_usd_per_run"])
      |> clamp_cap(max_day)

    max_gpu =
      clamp_cap(
        Map.get(params, "max_gpu_minutes_per_day", cfg["max_gpu_minutes_per_day"]),
        cfg["max_gpu_minutes_per_day"]
      )

    forward_hf =
      cfg["forward_hf_token"] == true and
        Map.get(params, "forward_hf_token", cfg["forward_hf_token"]) == true

    %{
      preset: preset.name,
      provider: preset.provider,
      problem: Map.get(params, "problem", cfg["default_problem"]),
      model_override: Map.get(params, "model_override", cfg["model_override"]),
      base_url_override: base_url,
      dry_run: dry_run,
      rounds: Map.get(params, "rounds", cfg["rounds"]),
      samples_per_round: Map.get(params, "samples_per_round", cfg["samples_per_round"]),
      max_usd_per_run: max_run,
      max_usd_per_day: max_day,
      max_gpu_minutes_per_day: max_gpu,
      max_attempts_per_problem:
        Map.get(params, "max_attempts_per_problem", cfg["max_attempts_per_problem"]),
      lean_timeout_s: Map.get(params, "lean_timeout_s", cfg["lean_timeout_s"]),
      forward_hf_token: forward_hf,
      priority: Map.get(params, "priority", 0),
      max_retries: Map.get(params, "max_retries", 0),
      workers: Map.get(params, "workers", 1),
      notes: Map.get(params, "notes", "")
    }
  end

  defp clamp_cap(val, cap) when is_number(val) and is_number(cap), do: min(val, cap)
  defp clamp_cap(val, _cap), do: val

  @doc "Enqueue multiple open problems in one audited batch, optionally skipping active or already-proved problems."
  def enqueue_batch(%Account{} = admin, params) when is_map(params) do
    dry_run = Map.get(params, "dry_run", false) == true
    skip_existing = Map.get(params, "skip_active_or_proved", true) != false

    with {:ok, requested_problems} <- normalize_batch_problems(Map.get(params, "problems")) do
      result =
        AdminAudit.run(admin, "autoresearch.batch_enqueue", fn ->
          enqueue_locked_batch(admin, params, requested_problems, dry_run, skip_existing)
        end)

      if match?({:ok, _}, result), do: PublicSummary.invalidate()
      result
    end
  end

  defp enqueue_locked_batch(admin, params, requested_problems, dry_run, skip_existing) do
    cfg = read_locked_config()
    preset_name = Map.get(params, "preset", cfg["default_preset"])

    with {:ok, preset} <- fetch_preset(preset_name),
         :ok <- ensure_run_allowed(cfg, preset, dry_run) do
      skip_set = if skip_existing, do: active_or_proved_problems(), else: MapSet.new()

      {to_queue, skipped} =
        Enum.split_with(requested_problems, &(not MapSet.member?(skip_set, &1)))

      insert_batch_runs(admin, params, cfg, preset, dry_run, to_queue, skipped)
    end
  end

  defp insert_batch_runs(_admin, _params, _cfg, preset, _dry_run, [], skipped) do
    {:ok, %{enqueued: [], skipped: skipped}, {"autoresearch_batch", preset.name},
     %{"preset" => preset.name, "enqueued_count" => 0, "skipped_count" => length(skipped)}}
  end

  defp insert_batch_runs(admin, params, cfg, preset, dry_run, to_queue, skipped) do
    base_priority = parse_int(Map.get(params, "priority", 0), 0)

    result =
      Enum.with_index(to_queue)
      |> Enum.reduce_while({:ok, []}, fn {problem, idx}, {:ok, acc} ->
        item_params =
          params
          |> Map.put("problem", problem)
          |> Map.put("priority", max(-10, min(100, base_priority - idx)))

        changeset =
          %AutoresearchRun{}
          |> AutoresearchRun.enqueue_changeset(build_run_attrs(item_params, cfg, preset, dry_run))
          |> Ecto.Changeset.put_change(:requested_by_id, admin.id)

        case Repo.insert(changeset) do
          {:ok, run} -> {:cont, {:ok, [Repo.preload(run, :requested_by) | acc]}}
          {:error, cs} -> {:halt, {:error, cs}}
        end
      end)

    case result do
      {:ok, created_rev} ->
        created = Enum.reverse(created_rev)

        details = %{
          "preset" => preset.name,
          "dry_run" => dry_run,
          "enqueued_count" => length(created),
          "skipped_count" => length(skipped),
          "problems" => Enum.map(created, & &1.problem)
        }

        {:ok, %{enqueued: created, skipped: skipped}, {"autoresearch_batch", preset.name},
         details}

      {:error, cs} ->
        {:error, cs}
    end
  end

  defp normalize_batch_problems(nil), do: {:ok, @catalog_problems}
  defp normalize_batch_problems([]), do: {:ok, @catalog_problems}

  defp normalize_batch_problems(list) when is_list(list) do
    cleaned =
      list
      |> Enum.filter(&is_binary/1)
      |> Enum.map(&(&1 |> String.trim() |> String.upcase()))
      |> Enum.uniq()

    cond do
      cleaned == [] ->
        {:error, {:validation, %{"problems" => ["must contain at least one open problem"]}}}

      Enum.all?(cleaned, &(&1 in @catalog_problems)) ->
        {:ok, cleaned}

      true ->
        {:error, {:validation, %{"problems" => ["contains an unknown problem id"]}}}
    end
  end

  defp normalize_batch_problems(_),
    do: {:error, {:validation, %{"problems" => ["must be a list of problem ids"]}}}

  defp active_or_proved_problems do
    from(r in AutoresearchRun,
      where: r.status in ["queued", "running"] or r.proved == true,
      select: r.problem,
      distinct: true
    )
    |> Repo.all()
    |> MapSet.new()
  end

  defp parse_int(val, _fallback) when is_integer(val), do: val
  defp parse_int(_, fallback), do: fallback

  @doc "Adjust the priority (`-10..100`) of a queued run under a row lock."
  def update_run_priority(%Account{} = admin, id, priority) do
    with {:ok, uuid} <- cast_uuid(id) do
      result =
        AdminAudit.run(admin, "autoresearch.run_priority", fn ->
          update_locked_priority(uuid, priority)
        end)

      if match?({:ok, _}, result), do: PublicSummary.invalidate()
      result
    end
  end

  defp update_locked_priority(uuid, priority) do
    case Repo.one(from(r in AutoresearchRun, where: r.id == ^uuid, lock: "FOR UPDATE")) do
      nil ->
        {:error, :not_found}

      %AutoresearchRun{status: status} when status != "queued" ->
        {:error, {:conflict, "Only queued runs can change priority"}}

      run ->
        case run |> AutoresearchRun.priority_changeset(%{priority: priority}) |> Repo.update() do
          {:ok, updated} ->
            updated = Repo.preload(updated, :requested_by)

            {:ok, updated, {"autoresearch_run", updated.id},
             %{
               "problem" => updated.problem,
               "old_priority" => run.priority,
               "priority" => updated.priority
             }}

          {:error, cs} ->
            {:error, cs}
        end
    end
  end

  @doc "Clone a failed or cancelled run back into the queue with fresh attempts."
  def requeue_run(%Account{} = admin, id) do
    with {:ok, uuid} <- cast_uuid(id) do
      result =
        AdminAudit.run(admin, "autoresearch.run_requeue", fn ->
          requeue_locked_run(admin, uuid)
        end)

      if match?({:ok, _}, result), do: PublicSummary.invalidate()
      result
    end
  end

  defp requeue_locked_run(admin, uuid) do
    case Repo.one(from(r in AutoresearchRun, where: r.id == ^uuid, lock: "FOR UPDATE")) do
      nil ->
        {:error, :not_found}

      %AutoresearchRun{status: status} when status not in ["failed", "cancelled"] ->
        {:error, {:conflict, "Only failed or cancelled runs can be requeued"}}

      %AutoresearchRun{stop_reason: "requeued"} ->
        {:error, {:conflict, "Run has already been requeued"}}

      orig ->
        params = %{
          "preset" => orig.preset,
          "problem" => orig.problem,
          "model_override" => orig.model_override,
          "base_url_override" => orig.base_url_override,
          "dry_run" => orig.dry_run,
          "rounds" => orig.rounds,
          "samples_per_round" => orig.samples_per_round,
          "max_usd_per_run" => Decimal.to_float(orig.max_usd_per_run),
          "max_usd_per_day" => Decimal.to_float(orig.max_usd_per_day),
          "max_gpu_minutes_per_day" => orig.max_gpu_minutes_per_day,
          "max_attempts_per_problem" => orig.max_attempts_per_problem,
          "lean_timeout_s" => orig.lean_timeout_s,
          "forward_hf_token" => orig.forward_hf_token,
          "priority" => orig.priority,
          "max_retries" => orig.max_retries,
          "workers" => orig.workers,
          "notes" => orig.notes
        }

        case enqueue_locked_run(admin, params, orig.dry_run) do
          {:ok, _clone, _target, _details} = ok ->
            orig
            |> Ecto.Changeset.change(stop_reason: "requeued")
            |> Repo.update!()

            ok

          err ->
            err
        end
    end
  end

  @doc "Fetch stored proof artifact and axiom audit for a single run."
  def get_run_proof(id) do
    with {:ok, uuid} <- cast_uuid(id) do
      case Repo.get(AutoresearchRun, uuid) do
        nil ->
          {:error, :not_found}

        run ->
          {:ok,
           %{
             id: run.id,
             problem: run.problem,
             preset: run.preset,
             provider: run.provider,
             status: run.status,
             proved: run.proved,
             proof_code: run.proof_code,
             axioms: run.axioms || [],
             output_file: run.output_file,
             stop_reason: run.stop_reason,
             error_message: run.error_message,
             finished_at: run.finished_at
           }}
      end
    end
  end

  @doc "Paginated run ledger for the Admin UI."
  def list_runs(params \\ %{}) do
    base =
      from(r in AutoresearchRun,
        preload: [:requested_by],
        select_merge: %{
          proof_code:
            fragment(
              "CASE WHEN ? IS NOT NULL AND ? <> '' THEN '1' ELSE NULL END",
              r.proof_code,
              r.proof_code
            )
        }
      )
      |> filter_run(:status, params["status"])
      |> filter_run(:preset, params["preset"])
      |> filter_run(:problem, params["problem"])

    if params["status"] == "queued" and params["sort_by"] in [nil, ""] do
      list_queued_by_priority(base, params)
    else
      Listing.paginate(base, params, @sortable_runs, :inserted_at, default_dir: :desc)
    end
  end

  defp list_queued_by_priority(query, params) do
    limit = params["limit"] |> parse_limit(25)
    offset = params["offset"] |> parse_offset(0)
    total = Repo.aggregate(query, :count, :id)

    rows =
      query
      |> order_by([r], desc: r.priority, asc: r.inserted_at)
      |> limit(^limit)
      |> offset(^offset)
      |> Repo.all()

    {rows, %{total: total, limit: limit, offset: offset}}
  end

  defp parse_limit(val, default) when is_binary(val) do
    case Integer.parse(val) do
      {n, ""} when n > 0 -> min(n, 100)
      _ -> default
    end
  end

  defp parse_limit(val, _default) when is_integer(val) and val > 0, do: min(val, 100)
  defp parse_limit(_, default), do: default

  defp parse_offset(val, default) when is_binary(val) do
    case Integer.parse(val) do
      {n, ""} when n >= 0 -> n
      _ -> default
    end
  end

  defp parse_offset(val, _default) when is_integer(val) and val >= 0, do: val
  defp parse_offset(_, default), do: default

  @doc "Cancel a queued or running job under a row lock."
  def cancel_run(%Account{} = admin, id) do
    with {:ok, uuid} <- cast_uuid(id) do
      result = AdminAudit.run(admin, "autoresearch.run_cancel", fn -> cancel_locked_run(uuid) end)
      if match?({:ok, _}, result), do: PublicSummary.invalidate()
      result
    end
  end

  defp cancel_locked_run(uuid) do
    case Repo.one(from(r in AutoresearchRun, where: r.id == ^uuid, lock: "FOR UPDATE")) do
      nil ->
        {:error, :not_found}

      %AutoresearchRun{status: status} when status not in ["queued", "running"] ->
        {:error, {:conflict, "Run is already #{status}"}}

      run ->
        {:ok, updated} =
          run
          |> Ecto.Changeset.change(
            status: "cancelled",
            stop_reason: "admin_cancelled",
            finished_at: utc_now()
          )
          |> Repo.update()

        updated = Repo.preload(updated, :requested_by)

        if is_binary(updated.worker_id) and updated.worker_id != "" do
          Workers.touch(updated.worker_id, %{active_run_id: nil})
        end

        {:ok, updated, {"autoresearch_run", updated.id},
         %{"preset" => updated.preset, "problem" => updated.problem}}
    end
  end

  # --- Worker Protocol ---

  @doc "True when an active (non-revoked) worker token is configured."
  def worker_configured?, do: worker_token_hash() != nil

  @doc "Constant-time check of a presented worker bearer token against the active SHA-256 hash."
  def valid_worker_token?(presented)
      when is_binary(presented) and byte_size(presented) >= @min_worker_token_bytes do
    case worker_token_hash() do
      expected when is_binary(expected) ->
        Plug.Crypto.secure_compare(sha256_hex(presented), expected)

      nil ->
        false
    end
  end

  def valid_worker_token?(_), do: false

  @doc "Public masked metadata for the worker token."
  def worker_token_status do
    case SystemSettings.get(@worker_key) do
      %{"revoked" => true} ->
        empty_worker_status()

      %{"token_hash" => hash} = entry when is_binary(hash) and hash != "" ->
        %{
          configured: true,
          source: "db",
          hint: entry["hint"],
          updated_at: entry["updated_at"],
          updated_by: entry["updated_by"]
        }

      _ ->
        env_worker_status()
    end
  rescue
    _ -> empty_worker_status()
  end

  defp empty_worker_status do
    %{configured: false, source: "none", hint: nil, updated_at: nil, updated_by: nil}
  end

  defp env_worker_status do
    case env_worker_token() do
      nil ->
        empty_worker_status()

      tok ->
        %{
          configured: true,
          source: "env",
          hint: SecretBox.hint(tok),
          updated_at: nil,
          updated_by: nil
        }
    end
  end

  defp worker_token_hash do
    case SystemSettings.get(@worker_key) do
      %{"revoked" => true} ->
        nil

      %{"token_hash" => hash} when is_binary(hash) and byte_size(hash) == 64 ->
        hash

      _ ->
        case env_worker_token() do
          tok when is_binary(tok) -> sha256_hex(tok)
          nil -> nil
        end
    end
  rescue
    _ -> nil
  end

  defp env_worker_token do
    case Application.get_env(:stabileo_auth, :autoresearch_worker_token) do
      val when is_binary(val) ->
        trimmed = String.trim(val)
        if byte_size(trimmed) >= @min_worker_token_bytes, do: trimmed, else: nil

      _ ->
        nil
    end
  end

  @doc """
  Atomically claim the highest-priority oldest queued run using `FOR UPDATE SKIP LOCKED`
  while checking the kill switch, optional worker provider capabilities, and daily spend/GPU caps.
  Returns `{:ok, nil}` when no eligible run is queued, or
  `{:ok, %{run: run, lease_token: token, credentials: creds}}`.
  """
  def claim_next_run(worker_id, opts \\ %{}) when is_binary(worker_id) and is_map(opts) do
    worker = worker_id |> String.trim() |> String.slice(0, 120)
    worker = if worker == "", do: "worker", else: worker
    {provider_scope, provider_list} = normalize_worker_providers(Map.get(opts, :providers))
    gpu = Map.get(opts, :gpu)
    max_workers = Map.get(opts, :max_workers)

    Workers.touch(worker, %{providers: provider_list, gpu: gpu, max_workers: max_workers})

    case Repo.transaction(fn -> claim_locked_run(worker, provider_scope, max_workers) end) do
      {:ok, %{run: run} = claimed} ->
        Workers.touch(worker, %{
          providers: provider_list,
          gpu: gpu,
          max_workers: max_workers,
          active_run_id: run.id,
          claimed: true
        })

        PublicSummary.invalidate()
        {:ok, claimed}

      {:ok, nil} ->
        Workers.touch(worker, %{
          providers: provider_list,
          gpu: gpu,
          max_workers: max_workers,
          active_run_id: nil
        })

        {:ok, nil}

      other ->
        other
    end
  end

  defp normalize_worker_providers(nil), do: {:all, []}
  defp normalize_worker_providers([]), do: {:all, []}

  defp normalize_worker_providers(list) when is_list(list) do
    valid = AutoresearchRun.providers()

    filtered =
      list
      |> Enum.filter(&is_binary/1)
      |> Enum.map(&String.trim/1)
      |> Enum.filter(&(&1 in valid))
      |> Enum.uniq()

    {{:only, filtered}, filtered}
  end

  defp normalize_worker_providers(_), do: {{:only, []}, []}

  defp claim_locked_run(worker, provider_scope, max_workers) do
    cfg = read_locked_config()
    reap_stale_leases()
    summary = spend_summary()
    loop_on = cfg["enabled"] == true
    usd_ok = loop_on and summary.effective_usd_today < cfg["max_usd_per_day"]
    gpu_ok = summary.gpu_minutes_today < cfg["max_gpu_minutes_per_day"]

    query =
      from(r in AutoresearchRun,
        where: r.status == "queued",
        order_by: [desc: r.priority, asc: r.inserted_at],
        limit: 1,
        lock: "FOR UPDATE SKIP LOCKED"
      )
      |> scope_claim_by_providers(provider_scope)
      |> scope_claim_by_workers(max_workers)
      |> scope_claim_by_budget(usd_ok, gpu_ok)

    case Repo.one(query) do
      nil -> nil
      run -> finalize_claim(run, worker)
    end
  end

  defp scope_claim_by_providers(query, :all), do: query
  defp scope_claim_by_providers(query, {:only, []}), do: where(query, [r], false)

  defp scope_claim_by_providers(query, {:only, providers}),
    do: where(query, [r], r.provider in ^providers)

  defp scope_claim_by_workers(query, max_workers)
       when is_integer(max_workers) and max_workers >= 1,
       do: where(query, [r], r.workers <= ^max_workers)

  defp scope_claim_by_workers(query, _), do: query

  defp scope_claim_by_budget(query, false, _gpu_ok),
    do: where(query, [r], r.dry_run == true)

  defp scope_claim_by_budget(query, true, false),
    do: where(query, [r], r.dry_run == true or r.provider != "vast")

  defp scope_claim_by_budget(query, true, true), do: query

  defp reap_stale_leases do
    cutoff = DateTime.add(utc_now(), -@stale_lease_seconds, :second)
    now = utc_now()

    # Load stale runs with retries remaining so their prior spend/started_at stays intact in the
    # ledger while a fresh queued clone handles the retry attempt.
    retryable =
      from(r in AutoresearchRun,
        where:
          r.status == "running" and
            fragment("COALESCE(?, ?, ?)", r.last_heartbeat_at, r.started_at, r.updated_at) <
              ^cutoff and
            r.retry_count < r.max_retries,
        lock: "FOR UPDATE SKIP LOCKED"
      )
      |> Repo.all()

    for orig <- retryable do
      orig
      |> Ecto.Changeset.change(
        status: "failed",
        stop_reason: "lease_requeued",
        error_message: "Worker lease expired without heartbeat; cloned for automatic retry",
        finished_at: now
      )
      |> Repo.update!()

      %AutoresearchRun{
        status: "queued",
        preset: orig.preset,
        provider: orig.provider,
        problem: orig.problem,
        model_override: orig.model_override,
        base_url_override: orig.base_url_override,
        dry_run: orig.dry_run,
        rounds: orig.rounds,
        samples_per_round: orig.samples_per_round,
        max_usd_per_run: orig.max_usd_per_run,
        max_usd_per_day: orig.max_usd_per_day,
        max_gpu_minutes_per_day: orig.max_gpu_minutes_per_day,
        max_attempts_per_problem: orig.max_attempts_per_problem,
        lean_timeout_s: orig.lean_timeout_s,
        forward_hf_token: orig.forward_hf_token,
        priority: orig.priority,
        max_retries: orig.max_retries,
        retry_count: orig.retry_count + 1,
        workers: orig.workers,
        notes: orig.notes,
        requested_by_id: orig.requested_by_id
      }
      |> Repo.insert!()
    end

    # Mark stale runs with exhausted retries as failed under SKIP LOCKED.
    exhausted =
      from(r in AutoresearchRun,
        where:
          r.status == "running" and
            fragment("COALESCE(?, ?, ?)", r.last_heartbeat_at, r.started_at, r.updated_at) <
              ^cutoff and
            r.retry_count >= r.max_retries,
        lock: "FOR UPDATE SKIP LOCKED"
      )
      |> Repo.all()

    for stale <- exhausted do
      stale
      |> Ecto.Changeset.change(
        status: "failed",
        stop_reason: "lease_expired",
        error_message: "Worker lease expired without heartbeat",
        finished_at: now
      )
      |> Repo.update!()
    end
  end

  defp finalize_claim(run, worker) do
    case scoped_credentials(run) do
      {:ok, creds} ->
        lease = Base.url_encode64(:crypto.strong_rand_bytes(24), padding: false)
        now = utc_now()

        {:ok, claimed} =
          run
          |> Ecto.Changeset.change(
            status: "running",
            worker_id: worker,
            lease_token: lease,
            started_at: now,
            last_heartbeat_at: now
          )
          |> Repo.update()

        %{run: Repo.preload(claimed, :requested_by), lease_token: lease, credentials: creds}

      {:error, _reason} ->
        run
        |> Ecto.Changeset.change(
          status: "failed",
          stop_reason: "missing_credentials",
          error_message: "Required provider API key is missing or unreadable",
          finished_at: utc_now()
        )
        |> Repo.update!()

        nil
    end
  end

  @doc "Update live progress from the lease-holding worker and tell it whether to stop immediately."
  def heartbeat_run(id, attrs) when is_map(attrs) do
    with {:ok, uuid} <- cast_uuid(id) do
      Repo.transaction(fn -> apply_heartbeat(uuid, attrs) end)
    end
  end

  defp apply_heartbeat(uuid, attrs) do
    case Repo.one(from(r in AutoresearchRun, where: r.id == ^uuid, lock: "FOR UPDATE")) do
      nil ->
        Repo.rollback(:not_found)

      run ->
        case verify_lease(run, Map.get(attrs, "lease_token")) do
          :ok ->
            updated = update_running_progress(run, attrs)
            cfg = config()
            should_stop = updated.status != "running" or stop_for_guardrails?(updated, cfg)
            %{run: Repo.preload(updated, :requested_by), should_stop: should_stop}

          {:error, reason} ->
            Repo.rollback(reason)
        end
    end
  end

  defp update_running_progress(%AutoresearchRun{status: "running"} = run, attrs) do
    cs =
      run
      |> AutoresearchRun.heartbeat_changeset(attrs)
      |> Ecto.Changeset.put_change(:last_heartbeat_at, utc_now())

    case Repo.update(cs) do
      {:ok, saved} ->
        if is_binary(saved.worker_id) and saved.worker_id != "" do
          Workers.touch(saved.worker_id, %{active_run_id: saved.id})
        end

        saved

      {:error, bad} ->
        Repo.rollback(bad)
    end
  end

  defp update_running_progress(run, _attrs), do: run

  defp stop_for_guardrails?(%AutoresearchRun{dry_run: true}, _cfg), do: false

  defp stop_for_guardrails?(%AutoresearchRun{} = run, cfg) do
    if cfg["enabled"] != true or Decimal.compare(run.usd_spent, run.max_usd_per_run) != :lt do
      true
    else
      summary = spend_summary()

      summary.usd_today >= cfg["max_usd_per_day"] or
        (run.provider == "vast" and summary.gpu_minutes_today >= cfg["max_gpu_minutes_per_day"])
    end
  end

  @doc "Record final run outcome from the lease-holding worker (idempotent on terminal retry)."
  def complete_run(id, attrs) when is_map(attrs) do
    with {:ok, uuid} <- cast_uuid(id) do
      result = Repo.transaction(fn -> apply_completion(uuid, attrs) end)
      if match?({:ok, _}, result), do: PublicSummary.invalidate()
      result
    end
  end

  defp apply_completion(uuid, attrs) do
    case Repo.one(from(r in AutoresearchRun, where: r.id == ^uuid, lock: "FOR UPDATE")) do
      nil ->
        Repo.rollback(:not_found)

      %AutoresearchRun{status: "queued"} ->
        Repo.rollback({:conflict, "Run has not been claimed yet"})

      run ->
        case verify_lease(run, Map.get(attrs, "lease_token")) do
          :ok -> persist_completion(run, attrs)
          {:error, reason} -> Repo.rollback(reason)
        end
    end
  end

  defp persist_completion(%AutoresearchRun{status: status} = run, _attrs)
       when status in ["completed", "failed"] do
    Repo.preload(run, :requested_by)
  end

  defp persist_completion(run, attrs) do
    requested = Map.get(attrs, "status", "completed")
    final_status = if run.status == "cancelled", do: "cancelled", else: requested

    cs =
      run
      |> AutoresearchRun.report_changeset(Map.put(attrs, "status", final_status))
      |> Ecto.Changeset.put_change(:finished_at, run.finished_at || utc_now())

    case Repo.update(cs) do
      {:ok, saved} ->
        if is_binary(saved.worker_id) and saved.worker_id != "" do
          Workers.touch(saved.worker_id, %{active_run_id: nil})
        end

        Repo.preload(saved, :requested_by)

      {:error, bad} ->
        Repo.rollback(bad)
    end
  end

  defp verify_lease(%AutoresearchRun{lease_token: expected}, presented)
       when is_binary(expected) and expected != "" and is_binary(presented) and presented != "" do
    if Plug.Crypto.secure_compare(presented, expected), do: :ok, else: {:error, :forbidden}
  end

  defp verify_lease(_run, _presented), do: {:error, :forbidden}

  @doc "Serialize a run for JSON API responses (never includes `lease_token`)."
  def serialize_run(%AutoresearchRun{} = r) do
    %{
      id: r.id,
      status: r.status,
      preset: r.preset,
      provider: r.provider,
      problem: r.problem,
      model_override: r.model_override,
      base_url_override: r.base_url_override,
      dry_run: r.dry_run,
      rounds: r.rounds,
      samples_per_round: r.samples_per_round,
      max_usd_per_run: Decimal.to_float(r.max_usd_per_run),
      max_usd_per_day: Decimal.to_float(r.max_usd_per_day),
      max_gpu_minutes_per_day: r.max_gpu_minutes_per_day,
      max_attempts_per_problem: r.max_attempts_per_problem,
      lean_timeout_s: r.lean_timeout_s,
      forward_hf_token: r.forward_hf_token,
      priority: r.priority,
      max_retries: r.max_retries,
      retry_count: r.retry_count,
      workers: r.workers,
      notes: r.notes || "",
      usd_spent: Decimal.to_float(r.usd_spent),
      gpu_minutes: Float.round(r.gpu_minutes * 1.0, 2),
      prompt_tokens: r.prompt_tokens,
      completion_tokens: r.completion_tokens,
      attempts: r.attempts,
      proved: r.proved,
      stop_reason: r.stop_reason,
      output_file: r.output_file,
      has_proof: is_binary(r.proof_code) and r.proof_code != "",
      axioms: r.axioms || [],
      error_message: r.error_message,
      worker_id: r.worker_id,
      last_heartbeat_at: r.last_heartbeat_at,
      requested_by:
        case r.requested_by do
          %Account{id: id, email: email} -> %{id: id, email: email}
          _ -> nil
        end,
      started_at: r.started_at,
      finished_at: r.finished_at,
      inserted_at: r.inserted_at,
      updated_at: r.updated_at
    }
  end

  # --- Internal Helpers ---

  defp key_statuses do
    stored = SystemSettings.get(@secrets_key) || %{}
    Enum.map(@providers, &key_status(&1, stored))
  rescue
    _ -> Enum.map(@providers, &key_status(&1, %{}))
  end

  defp key_status(spec) do
    stored = SystemSettings.get(@secrets_key) || %{}
    key_status(spec, stored)
  end

  defp key_status(spec, stored) do
    case Map.get(stored, spec.id) do
      %{"ciphertext" => ct} = entry when is_binary(ct) and ct != "" ->
        %{
          provider: spec.id,
          env_var: spec.env_var,
          configured: true,
          source: "db",
          hint: entry["hint"],
          updated_at: entry["updated_at"],
          updated_by: entry["updated_by"],
          verifiable: spec.verifiable
        }

      _ ->
        env_val = env_secret(spec.env_key)

        %{
          provider: spec.id,
          env_var: spec.env_var,
          configured: env_val != nil,
          source: if(env_val != nil, do: "env", else: "none"),
          hint: if(env_val != nil, do: SecretBox.hint(env_val), else: nil),
          updated_at: nil,
          updated_by: nil,
          verifiable: spec.verifiable
        }
    end
  end

  defp resolve_secret(provider_id) do
    stored = SystemSettings.get(@secrets_key) || %{}

    case Map.get(stored, provider_id) do
      %{"ciphertext" => ct} when is_binary(ct) and ct != "" ->
        decrypt_stored(ct, provider_id)

      _ ->
        resolve_env_secret(provider_id)
    end
  end

  defp decrypt_stored(ct, provider_id) do
    case SecretBox.decrypt(ct, aad_for(provider_id)) do
      {:ok, secret} ->
        {:ok, secret, "db"}

      {:error, _reason} ->
        {:error, {:bad_request, "Stored key could not be decrypted; save it again"}}
    end
  end

  defp resolve_env_secret(provider_id) do
    spec = Map.fetch!(@provider_by_id, provider_id)

    case env_secret(spec.env_key) do
      nil -> {:error, {:bad_request, "#{spec.env_var} is not configured"}}
      val -> {:ok, val, "env"}
    end
  end

  defp env_secret(env_key) do
    env_map = Application.get_env(:stabileo_auth, :autoresearch_env_keys, %{})

    case Map.get(env_map, env_key) do
      val when is_binary(val) ->
        trimmed = String.trim(val)
        if trimmed == "", do: nil, else: trimmed

      _ ->
        nil
    end
  end

  defp aad_for(provider_id), do: "autoresearch:" <> provider_id
  defp sha256_hex(str), do: :crypto.hash(:sha256, str) |> Base.encode16(case: :lower)
  defp utc_now, do: DateTime.utc_now() |> DateTime.truncate(:second)
  defp utc_now_iso, do: utc_now() |> DateTime.to_iso8601()

  defp fetch_provider(provider) when is_binary(provider) do
    case Map.fetch(@provider_by_id, provider) do
      {:ok, spec} -> {:ok, spec}
      :error -> {:error, :not_found}
    end
  end

  defp fetch_provider(_), do: {:error, :not_found}

  defp fetch_preset(name) when is_binary(name) do
    case Map.fetch(@preset_by_name, name) do
      {:ok, preset} -> {:ok, preset}
      :error -> {:error, {:validation, %{"preset" => ["is invalid"]}}}
    end
  end

  defp fetch_preset(_), do: {:error, {:validation, %{"preset" => ["is invalid"]}}}

  defp ensure_verifiable(%{verifiable: true}), do: :ok

  defp ensure_verifiable(_),
    do: {:error, {:bad_request, "Connection verification is not supported for this key"}}

  defp validate_secret(val) when is_binary(val) do
    trimmed = String.trim(val)

    cond do
      trimmed == "" ->
        {:error, {:validation, %{"value" => ["can't be blank"]}}}

      byte_size(trimmed) > @max_key_bytes ->
        {:error, {:validation, %{"value" => ["must be at most #{@max_key_bytes} characters"]}}}

      String.match?(trimmed, ~r/\s/) ->
        {:error, {:validation, %{"value" => ["must not contain spaces or newlines"]}}}

      true ->
        {:ok, trimmed}
    end
  end

  defp validate_secret(_), do: {:error, {:validation, %{"value" => ["must be a string"]}}}

  defp perform_verify("openrouter_api_key", secret, source) do
    headers = [{"Authorization", "Bearer #{secret}"}, {"Accept", "application/json"}]

    case HttpClient.get_json("https://openrouter.ai/api/v1/auth/key", headers) do
      {:ok, 200, %{"data" => data}} when is_map(data) ->
        verify_ok(
          "openrouter_api_key",
          source,
          openrouter_detail(data),
          numeric_field(data["limit_remaining"])
        )

      {:ok, status, _body} ->
        verify_fail("openrouter_api_key", source, status, safe_status_detail(status))

      {:error, _} ->
        verify_fail("openrouter_api_key", source, nil, "Could not reach openrouter.ai")
    end
  end

  defp perform_verify("vast_api_key", secret, source) do
    headers = [{"Authorization", "Bearer #{secret}"}, {"Accept", "application/json"}]

    case HttpClient.get_json("https://console.vast.ai/api/v0/users/current/", headers) do
      {:ok, 200, %{} = data} ->
        credit = numeric_field(data["credit"])
        verify_ok("vast_api_key", source, vast_detail(data, credit), credit)

      {:ok, status, _body} ->
        verify_fail("vast_api_key", source, status, safe_status_detail(status))

      {:error, _} ->
        verify_fail("vast_api_key", source, nil, "Could not reach console.vast.ai")
    end
  end

  defp perform_verify("hf_token", secret, source) do
    headers = [{"Authorization", "Bearer #{secret}"}, {"Accept", "application/json"}]

    case HttpClient.get_json("https://huggingface.co/api/whoami-v2", headers) do
      {:ok, 200, %{} = data} ->
        name = if is_binary(data["name"]), do: data["name"], else: "HuggingFace token valid"
        verify_ok("hf_token", source, "Authenticated as #{name}", nil)

      {:ok, status, _body} ->
        verify_fail("hf_token", source, status, safe_status_detail(status))

      {:error, _} ->
        verify_fail("hf_token", source, nil, "Could not reach huggingface.co")
    end
  end

  defp verify_ok(provider, source, detail, balance) do
    {:ok,
     %{
       provider: provider,
       source: source,
       ok: true,
       status: 200,
       detail: detail,
       balance_usd: balance
     }}
  end

  defp verify_fail(provider, source, status, detail) do
    {:ok,
     %{
       provider: provider,
       source: source,
       ok: false,
       status: status,
       detail: detail,
       balance_usd: nil
     }}
  end

  defp safe_status_detail(401), do: "Invalid API key (HTTP 401)"
  defp safe_status_detail(403), do: "Access denied by provider (HTTP 403)"
  defp safe_status_detail(429), do: "Rate limited by provider (HTTP 429)"
  defp safe_status_detail(status), do: "Provider rejected key (HTTP #{status})"

  defp vast_detail(data, credit) do
    email = if is_binary(data["email"]), do: data["email"], else: "Vast.ai account"

    if credit != nil,
      do: "#{email} · $#{:erlang.float_to_binary(credit * 1.0, decimals: 2)} credit",
      else: email
  end

  defp openrouter_detail(data) do
    label =
      if is_binary(data["label"]) and data["label"] != "",
        do: data["label"],
        else: "OpenRouter key valid"

    rem = numeric_field(data["limit_remaining"])

    if rem != nil,
      do: "#{label} · $#{:erlang.float_to_binary(rem * 1.0, decimals: 2)} remaining",
      else: label
  end

  defp numeric_field(v) when is_float(v), do: v
  defp numeric_field(v) when is_integer(v), do: v * 1.0
  defp numeric_field(_), do: nil

  defp ensure_run_allowed(_cfg, _preset, true), do: :ok

  defp ensure_run_allowed(cfg, preset, false) do
    summary = spend_summary()

    cond do
      cfg["enabled"] != true ->
        {:error, :autoresearch_disabled}

      preset.required_key != nil and not key_configured?(preset.required_key) ->
        env_var = Map.fetch!(@provider_by_id, preset.required_key).env_var
        {:error, {:validation, %{"preset" => ["requires #{env_var} to be configured first"]}}}

      summary.effective_usd_today >= cfg["max_usd_per_day"] ->
        {:error, {:conflict, "Daily USD budget cap has been reached"}}

      preset.provider == "vast" and summary.gpu_minutes_today >= cfg["max_gpu_minutes_per_day"] ->
        {:error, {:conflict, "Daily GPU minutes cap has been reached"}}

      true ->
        :ok
    end
  end

  defp key_configured?(provider_id), do: match?({:ok, _, _}, resolve_secret(provider_id))

  defp scoped_credentials(%AutoresearchRun{dry_run: true}), do: {:ok, %{}}

  defp scoped_credentials(%AutoresearchRun{provider: "openrouter"}) do
    with {:ok, secret, _} <- resolve_secret("openrouter_api_key") do
      {:ok, %{"OPENROUTER_API_KEY" => secret}}
    end
  end

  defp scoped_credentials(%AutoresearchRun{provider: "vast", forward_hf_token: forward_hf}) do
    with {:ok, secret, _} <- resolve_secret("vast_api_key") do
      {:ok, maybe_add_hf_token(%{"VAST_API_KEY" => secret}, forward_hf)}
    end
  end

  defp scoped_credentials(%AutoresearchRun{provider: "openai_compat"}) do
    case resolve_secret("openai_compat_api_key") do
      {:ok, secret, _} -> {:ok, %{"OPENAI_COMPAT_API_KEY" => secret}}
      _ -> {:ok, %{}}
    end
  end

  defp maybe_add_hf_token(creds, false), do: creds

  defp maybe_add_hf_token(creds, true) do
    case resolve_secret("hf_token") do
      {:ok, hf, _} -> Map.put(creds, "HF_TOKEN", hf)
      _ -> creds
    end
  end

  defp spend_summary do
    today_start = Date.utc_today() |> DateTime.new!(~T[00:00:00], "Etc/UTC")

    totals =
      Repo.one(
        from(r in AutoresearchRun,
          select: %{
            usd_total: coalesce(sum(r.usd_spent), ^Decimal.new(0)),
            gpu_minutes_total: coalesce(sum(r.gpu_minutes), 0.0),
            prompt_tokens_total: coalesce(sum(r.prompt_tokens), 0),
            completion_tokens_total: coalesce(sum(r.completion_tokens), 0),
            attempts_total: coalesce(sum(r.attempts), 0),
            proved_count: count(fragment("CASE WHEN ? THEN 1 END", r.proved)),
            queued_count: count(fragment("CASE WHEN ? = 'queued' THEN 1 END", r.status)),
            running_count: count(fragment("CASE WHEN ? = 'running' THEN 1 END", r.status))
          }
        )
      )

    today =
      Repo.one(
        from(r in AutoresearchRun,
          where: coalesce(r.started_at, r.inserted_at) >= ^today_start,
          select: %{
            usd_today: coalesce(sum(r.usd_spent), ^Decimal.new(0)),
            gpu_minutes_today: coalesce(sum(r.gpu_minutes), 0.0)
          }
        )
      )

    inflight_reserved =
      Repo.one(
        from(r in AutoresearchRun,
          where: r.status == "running" and r.dry_run == false,
          select:
            coalesce(
              sum(fragment("GREATEST(? - ?, 0)", r.max_usd_per_run, r.usd_spent)),
              ^Decimal.new(0)
            )
        )
      )

    usd_today = Decimal.to_float(today.usd_today)
    reserved_usd = Decimal.to_float(inflight_reserved)

    %{
      usd_today: usd_today,
      reserved_usd_inflight: Float.round(reserved_usd * 1.0, 4),
      effective_usd_today: Float.round((usd_today + reserved_usd) * 1.0, 4),
      usd_total: Decimal.to_float(totals.usd_total),
      gpu_minutes_today: Float.round(today.gpu_minutes_today * 1.0, 2),
      gpu_minutes_total: Float.round(totals.gpu_minutes_total * 1.0, 2),
      prompt_tokens_total: totals.prompt_tokens_total,
      completion_tokens_total: totals.completion_tokens_total,
      attempts_total: totals.attempts_total,
      proved_count: totals.proved_count,
      queued_count: totals.queued_count,
      running_count: totals.running_count,
      pending_submissions_count: Submissions.pending_count()
    }
  end

  defp cancel_all_queued(reason) do
    now = utc_now()

    {count, _} =
      from(r in AutoresearchRun, where: r.status == "queued")
      |> Repo.update_all(
        set: [status: "cancelled", stop_reason: reason, finished_at: now, updated_at: now]
      )

    count
  end

  defp filter_run(query, _field, val) when val in [nil, ""], do: query
  defp filter_run(query, _field, val) when not is_binary(val), do: query
  defp filter_run(query, :status, val), do: where(query, [r], r.status == ^val)
  defp filter_run(query, :preset, val), do: where(query, [r], r.preset == ^val)
  defp filter_run(query, :problem, val), do: where(query, [r], r.problem == ^String.upcase(val))

  defp cast_uuid(id) when is_binary(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> {:ok, uuid}
      :error -> {:error, :not_found}
    end
  end

  defp cast_uuid(_), do: {:error, :not_found}

  defp validate_config_changes(changes) when map_size(changes) == 0 do
    {:error, {:validation, %{"config" => ["must include at least one known setting"]}}}
  end

  defp validate_config_changes(changes) do
    errors =
      for {key, value} <- changes, msg = invalid_config(key, value), into: %{}, do: {key, [msg]}

    if errors == %{}, do: :ok, else: {:error, {:validation, errors}}
  end

  defp normalize_config_changes(changes) do
    Map.new(changes, fn
      {"default_problem", v} when is_binary(v) ->
        {"default_problem", v |> String.trim() |> String.upcase()}

      {"model_override", v} when is_binary(v) ->
        {"model_override", String.trim(v)}

      {"base_url_override", v} when is_binary(v) ->
        {"base_url_override", String.trim(v)}

      {"max_usd_per_run", v} when is_number(v) ->
        {"max_usd_per_run", v * 1.0}

      {"max_usd_per_day", v} when is_number(v) ->
        {"max_usd_per_day", v * 1.0}

      pair ->
        pair
    end)
  end

  defp validate_cross_fields(next) do
    cond do
      next["max_usd_per_run"] > next["max_usd_per_day"] ->
        {:error, {:validation, %{"max_usd_per_run" => ["must not exceed max_usd_per_day"]}}}

      next["base_url_override"] != "" and next["default_preset"] != "local-openai" ->
        {:error,
         {:validation, %{"base_url_override" => ["is only allowed for local-openai presets"]}}}

      true ->
        :ok
    end
  end

  defp invalid_config(k, v) when k in ["enabled", "forward_hf_token"],
    do: unless(is_boolean(v), do: "must be true or false")

  defp invalid_config("default_preset", v),
    do: unless(is_binary(v) and Map.has_key?(@preset_by_name, v), do: "is not a valid preset")

  defp invalid_config("default_problem", v),
    do:
      unless(is_binary(v) and String.upcase(String.trim(v)) in @problems,
        do: "is not a valid problem"
      )

  defp invalid_config("model_override", v),
    do:
      unless(is_binary(v) and String.length(String.trim(v)) <= 200,
        do: "must be at most 200 characters"
      )

  defp invalid_config("base_url_override", v) when is_binary(v),
    do: validate_url_string(String.trim(v))

  defp invalid_config("base_url_override", _),
    do: "must be an https URL or http://127.0.0.1 / http://localhost"

  defp invalid_config("max_usd_per_run", v),
    do: unless(is_number(v) and v >= 0.05 and v <= 500, do: "must be between 0.05 and 500")

  defp invalid_config("max_usd_per_day", v),
    do: unless(is_number(v) and v >= 0.05 and v <= 2000, do: "must be between 0.05 and 2000")

  defp invalid_config("max_gpu_minutes_per_day", v),
    do: unless(is_integer(v) and v in 1..1440, do: "must be a whole number from 1 to 1440")

  defp invalid_config("max_attempts_per_problem", v),
    do: unless(is_integer(v) and v in 1..200, do: "must be a whole number from 1 to 200")

  defp invalid_config("rounds", v),
    do: unless(is_integer(v) and v in 1..20, do: "must be a whole number from 1 to 20")

  defp invalid_config("samples_per_round", v),
    do: unless(is_integer(v) and v in 1..16, do: "must be a whole number from 1 to 16")

  defp invalid_config("lean_timeout_s", v),
    do: unless(is_integer(v) and v in 15..600, do: "must be a whole number from 15 to 600")

  defp validate_url_string(""), do: nil
  defp validate_url_string(url) when byte_size(url) > 300, do: "must be at most 300 characters"

  defp validate_url_string(url) do
    case URI.parse(url) do
      %URI{scheme: "https", host: h} when is_binary(h) and h != "" -> nil
      %URI{scheme: "http", host: h} when h in ["127.0.0.1", "localhost"] -> nil
      _ -> "must be an https URL or http://127.0.0.1 / http://localhost"
    end
  end
end
