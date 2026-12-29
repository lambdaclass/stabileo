defmodule StabileoAuth.Autoresearch.Submissions do
  @moduledoc """
  Public intake and admin triage workflow for community structural-engineering
  reports (building-code clause checks, solver disagreements, committee replies,
  and open mechanics problems).
  """

  import Ecto.Query

  alias StabileoAuth.{AdminAudit, Autoresearch}
  alias StabileoAuth.Autoresearch.PublicSummary
  alias StabileoRepo.{Listing, Repo}
  alias StabileoRepo.Schemas.{Account, AutoresearchSubmission}

  @sortable [:inserted_at, :status, :category, :reviewed_at]

  @doc "Accept a rate-limited public submission from `/autoresearch`, dropping honeypot bots silently."
  def submit_public(params, client_ip) when is_map(params) do
    if honeypot_tripped?(params) do
      {:ok, :honeypot}
    else
      changeset =
        %AutoresearchSubmission{}
        |> AutoresearchSubmission.public_changeset(params)
        |> Ecto.Changeset.put_change(:client_ip_hash, hash_ip(client_ip))

      case Repo.insert(changeset) do
        {:ok, submission} ->
          PublicSummary.invalidate()
          {:ok, submission}

        {:error, cs} ->
          {:error, cs}
      end
    end
  end

  @doc "Count pending community submissions awaiting admin triage."
  def pending_count do
    Repo.one(
      from(s in AutoresearchSubmission,
        where: s.status == "pending",
        select: count(s.id)
      )
    )
  end

  @doc "Paginated list of community submissions for the Admin Autoresearch triage inbox."
  def list(params \\ %{}) do
    from(s in AutoresearchSubmission, preload: [:reviewed_by, :linked_run])
    |> filter(:status, params["status"])
    |> filter(:category, params["category"])
    |> Listing.paginate(params, @sortable, :inserted_at, default_dir: :desc)
  end

  @doc "Update triage status and internal admin notes on a community submission."
  def triage(%Account{} = admin, id, params) when is_map(params) do
    with {:ok, uuid} <- cast_uuid(id) do
      result =
        AdminAudit.run(admin, "autoresearch.submission_triage", fn ->
          triage_locked(admin, uuid, params)
        end)

      if match?({:ok, _}, result), do: PublicSummary.invalidate()
      result
    end
  end

  @doc """
  Promote a community submission into an active queued `AutoresearchRun` under a
  single audited transaction, enforcing all standard kill-switch, key, and
  budget guardrails.
  """
  def promote(%Account{} = admin, id, params) when is_map(params) do
    with {:ok, uuid} <- cast_uuid(id) do
      result =
        AdminAudit.run(admin, "autoresearch.submission_promote", fn ->
          promote_locked(admin, uuid, params)
        end)

      if match?({:ok, _}, result), do: PublicSummary.invalidate()
      result
    end
  end

  @doc "Minimal public receipt returned to the submitter (never echoes contact email or IP hash)."
  def serialize_public_receipt(%AutoresearchSubmission{} = s) do
    %{
      id: s.id,
      status: s.status,
      category: s.category,
      target: s.target,
      inserted_at: s.inserted_at
    }
  end

  @doc "Synthetic receipt returned when a honeypot bot trips the hidden field."
  def serialize_honeypot_receipt(params) do
    %{
      id: Ecto.UUID.generate(),
      status: "pending",
      category:
        if(
          is_binary(params["category"]) and
            params["category"] in AutoresearchSubmission.categories(),
          do: params["category"],
          else: "code_clause"
        ),
      target: params["target"] |> safe_binary() |> String.trim() |> String.slice(0, 240),
      inserted_at: DateTime.utc_now() |> DateTime.truncate(:second)
    }
  end

  @doc "Full triage payload for authenticated admins."
  def serialize_admin(%AutoresearchSubmission{} = s) do
    %{
      id: s.id,
      category: s.category,
      target: s.target,
      inputs: s.inputs,
      expected_vs_actual: s.expected_vs_actual,
      contact_email: s.contact_email,
      locale: s.locale,
      status: s.status,
      admin_notes: s.admin_notes,
      linked_run_id: s.linked_run_id,
      linked_run: serialize_linked_run(s.linked_run),
      reviewed_by: serialize_reviewer(s.reviewed_by),
      reviewed_at: s.reviewed_at,
      inserted_at: s.inserted_at,
      updated_at: s.updated_at
    }
  end

  defp triage_locked(admin, uuid, params) do
    case Repo.one(from(s in AutoresearchSubmission, where: s.id == ^uuid, lock: "FOR UPDATE")) do
      nil ->
        {:error, :not_found}

      sub ->
        now = DateTime.utc_now() |> DateTime.truncate(:second)

        changeset =
          sub
          |> AutoresearchSubmission.triage_changeset(params)
          |> Ecto.Changeset.put_change(:reviewed_by_id, admin.id)
          |> Ecto.Changeset.put_change(:reviewed_at, now)

        case Repo.update(changeset) do
          {:ok, updated} ->
            updated = Repo.preload(updated, [:reviewed_by, :linked_run])

            {:ok, updated, {"autoresearch_submission", updated.id},
             %{
               "old_status" => sub.status,
               "status" => updated.status,
               "category" => updated.category
             }}

          {:error, cs} ->
            {:error, cs}
        end
    end
  end

  defp promote_locked(admin, uuid, params) do
    case Repo.one(from(s in AutoresearchSubmission, where: s.id == ^uuid, lock: "FOR UPDATE")) do
      nil ->
        {:error, :not_found}

      %AutoresearchSubmission{linked_run_id: run_id} when not is_nil(run_id) ->
        {:error, {:conflict, "Submission is already linked to a prover run"}}

      %AutoresearchSubmission{status: "dismissed"} ->
        {:error, {:conflict, "Dismissed submissions cannot be promoted"}}

      sub ->
        enqueue_and_link_submission(admin, sub, params)
    end
  end

  defp enqueue_and_link_submission(admin, sub, params) do
    run_params = build_promoted_run_params(sub, params)
    dry_run = Map.get(params, "dry_run", false) == true

    case Autoresearch.enqueue_locked_run_in_tx(admin, run_params, dry_run) do
      {:ok, run, _run_target, run_details} ->
        now = DateTime.utc_now() |> DateTime.truncate(:second)
        next_status = if(dry_run, do: "triaged", else: "queued")

        updated_sub =
          sub
          |> Ecto.Changeset.change(%{
            status: next_status,
            linked_run_id: run.id,
            reviewed_by_id: admin.id,
            reviewed_at: now
          })
          |> Repo.update!()
          |> Repo.preload([:reviewed_by, :linked_run])

        details =
          Map.merge(run_details, %{
            "submission_id" => sub.id,
            "category" => sub.category
          })

        {:ok, %{submission: updated_sub, run: run}, {"autoresearch_submission", sub.id}, details}

      err ->
        err
    end
  end

  defp build_promoted_run_params(sub, params) do
    short_id = String.slice(sub.id, 0, 8)
    default_note = String.slice("[Community ##{short_id}] #{sub.target}", 0, 500)
    custom_note = params |> Map.get("notes") |> safe_binary() |> String.trim()
    notes = if(custom_note == "", do: default_note, else: String.slice(custom_note, 0, 500))

    params
    |> Map.take([
      "preset",
      "problem",
      "priority",
      "dry_run",
      "rounds",
      "samples_per_round",
      "workers",
      "max_retries"
    ])
    |> Map.put_new("priority", 10)
    |> Map.put("notes", notes)
  end

  defp honeypot_tripped?(params) do
    Enum.any?(["ar_company_fax_check", "honeypot"], fn key ->
      case Map.get(params, key) do
        val when is_binary(val) -> String.trim(val) != ""
        _ -> false
      end
    end)
  end

  defp safe_binary(val) when is_binary(val), do: val
  defp safe_binary(_), do: ""

  defp hash_ip(ip) when is_binary(ip) and ip != "" do
    pepper = Application.get_env(:stabileo_auth, :jwt_secret) || "stabileo-ip-pepper"

    :crypto.mac(:hmac, :sha256, "autoresearch_ip:" <> pepper, ip)
    |> Base.encode16(case: :lower)
  end

  defp hash_ip(_), do: ""

  defp filter(query, _field, val) when val in [nil, ""], do: query
  defp filter(query, _field, val) when not is_binary(val), do: query
  defp filter(query, :status, val), do: where(query, [s], s.status == ^val)
  defp filter(query, :category, val), do: where(query, [s], s.category == ^val)

  defp cast_uuid(id) when is_binary(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> {:ok, uuid}
      :error -> {:error, :not_found}
    end
  end

  defp cast_uuid(_), do: {:error, :not_found}

  defp serialize_reviewer(%Account{id: id, email: email}), do: %{id: id, email: email}
  defp serialize_reviewer(_), do: nil

  defp serialize_linked_run(%StabileoRepo.Schemas.AutoresearchRun{} = r) do
    %{id: r.id, status: r.status, problem: r.problem, preset: r.preset, proved: r.proved}
  end

  defp serialize_linked_run(_), do: nil
end
