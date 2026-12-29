defmodule StabileoRepo.Schemas.AutoresearchRun do
  @moduledoc """
  A queued, active, or finished Autoresearch prover run requested by an admin.
  Spend and token totals are updated by the claiming Lean worker as attempts complete.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.Account

  @statuses ~w(queued running completed failed cancelled)
  @providers ~w(openrouter vast openai_compat)
  @presets ~w(
    openrouter-qwen-coder
    openrouter-deepseek
    vast-goedel-v3-fp8
    vast-goedel-v2-8b
    vast-loopedqwen
    local-openai
  )
  @problems ~w(OP-01 OP-02 OP-03 OP-04 OP-05 OP-06 OP-07 OP-08 OP-09 OP-10 OP-11 OP-12 ALL)

  @type t :: %__MODULE__{}

  schema "autoresearch_runs" do
    field(:status, :string, default: "queued")
    field(:preset, :string)
    field(:provider, :string)
    field(:problem, :string)
    field(:model_override, :string, default: "")
    field(:base_url_override, :string, default: "")
    field(:dry_run, :boolean, default: false)
    field(:rounds, :integer, default: 3)
    field(:samples_per_round, :integer, default: 2)
    field(:max_usd_per_run, :decimal, default: Decimal.new("2.0000"))
    field(:max_usd_per_day, :decimal, default: Decimal.new("5.0000"))
    field(:max_gpu_minutes_per_day, :integer, default: 120)
    field(:max_attempts_per_problem, :integer, default: 16)
    field(:lean_timeout_s, :integer, default: 120)
    field(:forward_hf_token, :boolean, default: false)
    field(:priority, :integer, default: 0)
    field(:max_retries, :integer, default: 0)
    field(:retry_count, :integer, default: 0)
    field(:workers, :integer, default: 1)
    field(:notes, :string, default: "")
    field(:usd_spent, :decimal, default: Decimal.new("0"))
    field(:gpu_minutes, :float, default: 0.0)
    field(:prompt_tokens, :integer, default: 0)
    field(:completion_tokens, :integer, default: 0)
    field(:attempts, :integer, default: 0)
    field(:proved, :boolean, default: false)
    field(:stop_reason, :string)
    field(:output_file, :string)
    field(:proof_code, :string)
    field(:axioms, {:array, :string}, default: [])
    field(:error_message, :string)
    field(:worker_id, :string)
    field(:lease_token, :string)
    field(:last_heartbeat_at, :utc_datetime)
    field(:started_at, :utc_datetime)
    field(:finished_at, :utc_datetime)

    belongs_to(:requested_by, Account)

    timestamps()
  end

  def statuses, do: @statuses
  def providers, do: @providers
  def presets, do: @presets
  def problems, do: @problems

  @doc "Changeset for enqueueing a new run. Programmatic fields (`status`, `requested_by_id`, `lease_token`) are never cast."
  def enqueue_changeset(run, attrs) do
    run
    |> cast(attrs, [
      :preset,
      :provider,
      :problem,
      :model_override,
      :base_url_override,
      :dry_run,
      :rounds,
      :samples_per_round,
      :max_usd_per_run,
      :max_usd_per_day,
      :max_gpu_minutes_per_day,
      :max_attempts_per_problem,
      :lean_timeout_s,
      :forward_hf_token,
      :priority,
      :max_retries,
      :workers,
      :notes
    ])
    |> normalize_strings([:model_override, :base_url_override, :notes])
    |> normalize_problem()
    |> validate_required([
      :preset,
      :provider,
      :problem,
      :dry_run,
      :rounds,
      :samples_per_round,
      :max_usd_per_run,
      :max_usd_per_day,
      :max_gpu_minutes_per_day,
      :max_attempts_per_problem,
      :lean_timeout_s,
      :forward_hf_token,
      :priority,
      :max_retries,
      :workers
    ])
    |> validate_inclusion(:preset, @presets)
    |> validate_inclusion(:provider, @providers)
    |> validate_inclusion(:problem, @problems)
    |> validate_length(:model_override, max: 200)
    |> validate_length(:base_url_override, max: 300)
    |> validate_base_url_for_provider()
    |> validate_number(:rounds, greater_than_or_equal_to: 1, less_than_or_equal_to: 20)
    |> validate_number(:samples_per_round, greater_than_or_equal_to: 1, less_than_or_equal_to: 16)
    |> validate_number(:max_usd_per_run,
      greater_than_or_equal_to: 0.05,
      less_than_or_equal_to: 500
    )
    |> validate_number(:max_usd_per_day,
      greater_than_or_equal_to: 0.05,
      less_than_or_equal_to: 2000
    )
    |> validate_number(:max_gpu_minutes_per_day,
      greater_than_or_equal_to: 1,
      less_than_or_equal_to: 1440
    )
    |> validate_number(:max_attempts_per_problem,
      greater_than_or_equal_to: 1,
      less_than_or_equal_to: 200
    )
    |> validate_number(:lean_timeout_s, greater_than_or_equal_to: 15, less_than_or_equal_to: 600)
    |> validate_number(:priority, greater_than_or_equal_to: -10, less_than_or_equal_to: 100)
    |> validate_number(:max_retries, greater_than_or_equal_to: 0, less_than_or_equal_to: 5)
    |> validate_number(:workers, greater_than_or_equal_to: 1, less_than_or_equal_to: 8)
    |> validate_length(:notes, max: 500)
    |> validate_run_cap_within_daily_cap()
  end

  @doc "Changeset for adjusting priority on a queued run."
  def priority_changeset(run, attrs) do
    run
    |> cast(attrs, [:priority])
    |> validate_required([:priority])
    |> validate_number(:priority, greater_than_or_equal_to: -10, less_than_or_equal_to: 100)
  end

  @doc "Changeset for worker heartbeat updates (never transitions status)."
  def heartbeat_changeset(run, attrs) do
    run
    |> cast(attrs, [:usd_spent, :gpu_minutes, :prompt_tokens, :completion_tokens, :attempts])
    |> validate_required([
      :usd_spent,
      :gpu_minutes,
      :prompt_tokens,
      :completion_tokens,
      :attempts
    ])
    |> validate_number(:usd_spent, greater_than_or_equal_to: 0)
    |> validate_number(:gpu_minutes, greater_than_or_equal_to: 0)
    |> validate_number(:prompt_tokens, greater_than_or_equal_to: 0)
    |> validate_number(:completion_tokens, greater_than_or_equal_to: 0)
    |> validate_number(:attempts, greater_than_or_equal_to: 0)
  end

  @doc "Changeset for worker terminal completion updates (`completed | failed | cancelled` only)."
  def report_changeset(run, attrs) do
    run
    |> cast(attrs, [
      :status,
      :usd_spent,
      :gpu_minutes,
      :prompt_tokens,
      :completion_tokens,
      :attempts,
      :proved,
      :stop_reason,
      :output_file,
      :proof_code,
      :axioms,
      :error_message
    ])
    |> sanitize_axioms()
    |> validate_required([
      :status,
      :usd_spent,
      :gpu_minutes,
      :prompt_tokens,
      :completion_tokens,
      :attempts,
      :proved
    ])
    |> validate_terminal_status()
    |> validate_number(:usd_spent, greater_than_or_equal_to: 0)
    |> validate_number(:gpu_minutes, greater_than_or_equal_to: 0)
    |> validate_number(:prompt_tokens, greater_than_or_equal_to: 0)
    |> validate_number(:completion_tokens, greater_than_or_equal_to: 0)
    |> validate_number(:attempts, greater_than_or_equal_to: 0)
    |> validate_length(:stop_reason, max: 120)
    |> validate_length(:output_file, max: 300)
    |> validate_length(:proof_code, max: 65_536)
    |> validate_length(:error_message, max: 1000)
  end

  defp sanitize_axioms(changeset) do
    case fetch_change(changeset, :axioms) do
      {:ok, list} when is_list(list) ->
        cleaned =
          list
          |> Enum.filter(&is_binary/1)
          |> Enum.map(&(String.trim(&1) |> String.slice(0, 80)))
          |> Enum.reject(&(&1 == ""))
          |> Enum.uniq()
          |> Enum.take(16)

        put_change(changeset, :axioms, cleaned)

      {:ok, _} ->
        put_change(changeset, :axioms, [])

      :error ->
        changeset
    end
  end

  defp validate_terminal_status(changeset) do
    if get_field(changeset, :status) in ~w(completed failed cancelled) do
      changeset
    else
      add_error(changeset, :status, "is invalid")
    end
  end

  defp normalize_strings(changeset, fields) do
    Enum.reduce(fields, changeset, fn field, cs ->
      case fetch_change(cs, field) do
        {:ok, nil} -> put_change(cs, field, "")
        {:ok, val} when is_binary(val) -> put_change(cs, field, String.trim(val))
        _ -> cs
      end
    end)
  end

  defp normalize_problem(changeset) do
    case get_change(changeset, :problem) do
      val when is_binary(val) ->
        put_change(changeset, :problem, val |> String.trim() |> String.upcase())

      _ ->
        changeset
    end
  end

  defp validate_base_url_for_provider(changeset) do
    url = get_field(changeset, :base_url_override)
    provider = get_field(changeset, :provider)

    cond do
      url in [nil, ""] ->
        changeset

      provider != "openai_compat" ->
        add_error(changeset, :base_url_override, "is only allowed for local-openai presets")

      valid_compat_url?(url) ->
        changeset

      true ->
        add_error(
          changeset,
          :base_url_override,
          "must be an https URL or http://127.0.0.1 / http://localhost"
        )
    end
  end

  defp valid_compat_url?(url) do
    case URI.parse(url) do
      %URI{scheme: "https", host: host} when is_binary(host) and host != "" -> true
      %URI{scheme: "http", host: host} when host in ["127.0.0.1", "localhost"] -> true
      _ -> false
    end
  end

  defp validate_run_cap_within_daily_cap(changeset) do
    per_run = get_field(changeset, :max_usd_per_run)
    per_day = get_field(changeset, :max_usd_per_day)

    if per_run && per_day && Decimal.compare(per_run, per_day) == :gt do
      add_error(changeset, :max_usd_per_run, "must not exceed max_usd_per_day")
    else
      changeset
    end
  end
end
