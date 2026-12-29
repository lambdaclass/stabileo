defmodule StabileoRepo.Schemas.AutoresearchSubmission do
  @moduledoc """
  Publicly submitted building-code clause report, solver disagreement, committee
  reply, or open-problem proposal queued for admin triage before promoting into
  an `AutoresearchRun` or code audit.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, AutoresearchRun}

  @categories ~w(code_clause solver_disagreement open_problem committee_reply)
  @statuses ~w(pending triaged queued resolved dismissed)
  @manual_triage_statuses ~w(pending triaged resolved dismissed)
  @locales ~w(en es pt)

  @type t :: %__MODULE__{}

  schema "autoresearch_submissions" do
    field(:category, :string, default: "code_clause")
    field(:target, :string)
    field(:inputs, :string, default: "")
    field(:expected_vs_actual, :string, default: "")
    field(:contact_email, :string, default: "")
    field(:locale, :string, default: "en")
    field(:status, :string, default: "pending")
    field(:admin_notes, :string, default: "")
    field(:client_ip_hash, :string, default: "")
    field(:reviewed_at, :utc_datetime)

    belongs_to(:linked_run, AutoresearchRun)
    belongs_to(:reviewed_by, Account)

    timestamps()
  end

  def categories, do: @categories
  def statuses, do: @statuses
  def locales, do: @locales

  @doc "Changeset for untrusted public submissions. Privileged fields (`status`, `admin_notes`, `linked_run_id`, `reviewed_by_id`, `client_ip_hash`) are never cast."
  def public_changeset(submission, attrs) do
    submission
    |> cast(
      attrs,
      [:category, :target, :inputs, :expected_vs_actual, :contact_email, :locale],
      empty_values: []
    )
    |> coalesce_nil_strings([:inputs, :expected_vs_actual, :contact_email])
    |> trim_fields([:category, :target, :inputs, :expected_vs_actual, :contact_email, :locale])
    |> normalize_defaults()
    |> validate_required([:category, :target, :locale])
    |> validate_inclusion(:category, @categories)
    |> validate_inclusion(:locale, @locales)
    |> validate_length(:target, min: 3, max: 240)
    |> validate_length(:inputs, max: 4000)
    |> validate_length(:expected_vs_actual, max: 4000)
    |> validate_length(:contact_email, max: 254)
    |> validate_optional_email()
    |> validate_has_detail()
  end

  @doc "Changeset for admin triage status and internal notes (`queued` is reserved for run promotion)."
  def triage_changeset(submission, attrs) do
    submission
    |> cast(attrs, [:status, :admin_notes], empty_values: [])
    |> coalesce_nil_strings([:admin_notes])
    |> trim_fields([:status, :admin_notes])
    |> validate_required([:status])
    |> validate_inclusion(:status, @manual_triage_statuses)
    |> validate_length(:admin_notes, max: 1000)
  end

  defp coalesce_nil_strings(changeset, fields) do
    Enum.reduce(fields, changeset, fn field, cs ->
      case fetch_change(cs, field) do
        {:ok, nil} -> put_change(cs, field, "")
        _ -> cs
      end
    end)
  end

  defp trim_fields(changeset, fields) do
    Enum.reduce(fields, changeset, fn field, cs ->
      case get_change(cs, field) do
        val when is_binary(val) -> put_change(cs, field, String.trim(val))
        _ -> cs
      end
    end)
  end

  defp normalize_defaults(changeset) do
    changeset
    |> default_if_blank(:category, "code_clause")
    |> default_if_blank(:locale, "en")
    |> normalize_locale()
    |> normalize_email()
  end

  defp default_if_blank(changeset, field, default) do
    case get_field(changeset, field) do
      val when val in [nil, ""] -> put_change(changeset, field, default)
      _ -> changeset
    end
  end

  defp normalize_locale(changeset) do
    case get_change(changeset, :locale) do
      val when is_binary(val) ->
        base = val |> String.downcase() |> String.split("-") |> hd()
        put_change(changeset, :locale, if(base in @locales, do: base, else: "en"))

      _ ->
        changeset
    end
  end

  defp normalize_email(changeset) do
    case get_change(changeset, :contact_email) do
      val when is_binary(val) -> put_change(changeset, :contact_email, String.downcase(val))
      _ -> changeset
    end
  end

  defp validate_optional_email(changeset) do
    case get_field(changeset, :contact_email) do
      val when val in [nil, ""] ->
        changeset

      _ ->
        validate_format(changeset, :contact_email, ~r/^[^\s@]+@[^\s@]+\.[^\s@]+$/,
          message: "must be a valid email address"
        )
    end
  end

  defp validate_has_detail(changeset) do
    inputs = (get_field(changeset, :inputs) || "") |> String.trim()
    expected = (get_field(changeset, :expected_vs_actual) || "") |> String.trim()

    if inputs == "" and expected == "" do
      add_error(
        changeset,
        :inputs,
        "include either worked inputs or expected vs. observed output"
      )
    else
      changeset
    end
  end
end
