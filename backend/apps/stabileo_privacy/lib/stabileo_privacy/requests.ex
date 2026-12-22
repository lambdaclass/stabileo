defmodule StabileoPrivacy.Requests do
  @moduledoc """
  Reception, verification and closure of privacy and contract requests. Accounts are matched by
  UUID or by the exact stored email only; a public request never looks one up.
  """

  import Ecto.Query

  require Logger

  alias StabileoAuth.Accounts
  alias StabileoPrivacy.{Deadlines, Erasure, Tasks}
  alias StabileoRepo.{Listing, Repo}
  alias StabileoRepo.Schemas.{Account, PrivacyRequest}

  @alphabet ~c"23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
  @closable ~w(closed rejected cancelled)

  @doc "Twelve symbols from a 32-symbol alphabet (60 random bits), grouped by four."
  def reference do
    for(<<byte <- :crypto.strong_rand_bytes(12)>>, do: Enum.at(@alphabet, rem(byte, 32)))
    |> to_string()
    |> String.replace(~r/(.{4})(?!$)/, "\\1-")
  end

  @doc "From the public form: stored and acknowledged, never matched to an account here."
  def submit_public(attrs) do
    attrs = Map.new(attrs)

    if blank?(attrs["email"]),
      do: {:error, {:validation, %{email: ["can't be blank"]}}},
      else: insert_public(attrs)
  end

  defp blank?(value), do: not is_binary(value) or String.trim(value) == ""

  defp insert_public(attrs) do
    insert(%{
      "kind" => attrs["kind"],
      "channel" => "form",
      "contact_email" => attrs["email"],
      "locale" => attrs["locale"],
      "notes" => public_notes(attrs)
    })
  end

  defp public_notes(attrs) do
    [name: attrs["name"], contract: attrs["contract"], details: attrs["details"]]
    |> Enum.filter(fn {_k, v} -> is_binary(v) and String.trim(v) != "" end)
    |> Enum.map_join("\n", fn {k, v} -> "#{k}: #{String.slice(String.trim(v), 0, 1000)}" end)
    |> case do
      "" -> nil
      text -> text
    end
  end

  @doc "An erasure asked from the profile, verified by a fresh re-authentication of the same account."
  def create_profile_erasure(%Account{} = account) do
    case open_erasure(account.id) do
      %PrivacyRequest{} = open ->
        {:ok, open}

      nil ->
        result =
          insert(
            %{
              "kind" => "erasure",
              "channel" => "profile",
              "contact_email" => account.email,
              "locale" => account.locale
            },
            account_id: account.id,
            status: "verified",
            verification_method: "google_reauth",
            verified_at: now()
          )

        case result do
          {:error, %Ecto.Changeset{errors: [account_id: _]}} -> {:ok, open_erasure(account.id)}
          other -> other
        end
    end
  end

  @doc "A request an admin registers, usually received by mail, with its original date."
  def register(attrs) do
    attrs = Map.new(attrs)

    with {:ok, account_id} <- match_account(attrs) do
      insert(
        Map.merge(Map.take(attrs, ~w(kind received_at due_at contact_email notes locale)), %{
          "channel" => attrs["channel"] || "email"
        }),
        account_id: account_id
      )
    end
  end

  defp match_account(%{"account_id" => id}) when is_binary(id) and id != "" do
    case Accounts.get_account(id) do
      %Account{id: id} -> {:ok, id}
      nil -> {:error, {:validation, %{account_id: ["does not exist"]}}}
    end
  end

  defp match_account(%{"account_email" => email}) when is_binary(email) and email != "" do
    case Repo.get_by(Account, email: PrivacyRequest.normalize_email(email)) do
      %Account{id: id} -> {:ok, id}
      nil -> {:ok, nil}
    end
  end

  defp match_account(_attrs), do: {:ok, nil}

  defp insert(attrs, server \\ []) do
    received_at = parse_time(attrs["received_at"]) || now()
    kind = attrs["kind"]

    due =
      parse_time(attrs["due_at"]) ||
        if(kind in PrivacyRequest.kinds(), do: Deadlines.default_due(kind, received_at))

    attrs =
      Map.merge(attrs, %{
        "reference" => reference(),
        "received_at" => received_at,
        "due_at" => due
      })

    %PrivacyRequest{}
    |> PrivacyRequest.create_changeset(attrs)
    |> Ecto.Changeset.change(server)
    |> Repo.insert()
    |> case do
      {:error, %Ecto.Changeset{errors: [reference: _]}} ->
        insert(Map.delete(attrs, "reference"), server)

      other ->
        other
    end
  end

  defp parse_time(%DateTime{} = t), do: DateTime.truncate(t, :second)

  defp parse_time(value) when is_binary(value) do
    case DateTime.from_iso8601(value) do
      {:ok, t, _} -> DateTime.truncate(t, :second)
      _ -> nil
    end
  end

  defp parse_time(_value), do: nil

  def open_erasure(account_id) do
    Repo.one(
      from(r in PrivacyRequest,
        where:
          r.account_id == ^account_id and r.kind == "erasure" and
            r.status in ^PrivacyRequest.open_statuses()
      )
    )
  end

  def erasure_open?(account_id), do: not is_nil(open_erasure(account_id))

  def get(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> Repo.get(PrivacyRequest, uuid)
      :error -> nil
    end
  end

  @doc "`match`: whether the request names an account, and that account's state, for admins only."
  def match(%PrivacyRequest{account_id: nil}), do: %{status: "none"}

  def match(%PrivacyRequest{account_id: id}) do
    case Repo.get(Account, id) do
      nil -> %{status: "none"}
      %Account{is_active: true} -> %{status: "one", account_id: id}
      %Account{} -> %{status: "disabled", account_id: id}
    end
  end

  def list(params) do
    query =
      from(r in PrivacyRequest)
      |> filter(:status, params["status"])
      |> filter(:kind, params["kind"])
      |> filter(:overdue, params["overdue"])

    Listing.paginate(query, params, [:received_at, :due_at, :updated_at], :received_at,
      default_dir: :desc
    )
  end

  defp filter(query, _field, value) when value in [nil, ""], do: query

  defp filter(query, :status, "open"),
    do: where(query, [r], r.status in ^PrivacyRequest.open_statuses())

  defp filter(query, :status, value), do: where(query, [r], r.status == ^value)
  defp filter(query, :kind, value), do: where(query, [r], r.kind == ^value)

  defp filter(query, :overdue, "true") do
    now = now()

    where(
      query,
      [r],
      r.status in ^PrivacyRequest.open_statuses() and
        ((not is_nil(r.due_at) and r.due_at < ^now and r.status != "executed") or
           (r.status == "needs_review" and r.review_due_at < ^now))
    )
  end

  defp filter(query, :overdue, _value), do: query

  def duplicates(%PrivacyRequest{contact_email: nil}), do: 0

  def duplicates(%PrivacyRequest{} = request) do
    Repo.aggregate(
      from(r in PrivacyRequest,
        where:
          r.contact_email == ^request.contact_email and r.id != ^request.id and
            r.status in ^PrivacyRequest.open_statuses()
      ),
      :count
    )
  end

  @doc "Links the account and records how identity was checked. Only a received request can be verified."
  def verify(%PrivacyRequest{} = request, method, note) do
    cond do
      request.status != "received" ->
        {:error, :invalid_transition}

      method not in PrivacyRequest.methods() ->
        {:error, {:validation, %{method: ["is invalid"]}}}

      not is_binary(note) or String.trim(note) == "" ->
        {:error, {:validation, %{note: ["can't be blank"]}}}

      true ->
        request
        |> Ecto.Changeset.change(
          status: "verified",
          verification_method: method,
          verified_at: now()
        )
        |> Ecto.Changeset.put_change(
          :notes,
          append(request.notes, "verification: " <> String.slice(note, 0, 1000))
        )
        |> Repo.update()
    end
  end

  def update(%PrivacyRequest{} = request, attrs) do
    attrs = Map.new(attrs)
    status = attrs["status"]

    with :ok <- transition(request, status, attrs["reason"]) do
      changeset = PrivacyRequest.admin_changeset(request, attrs)

      changeset =
        if status in @closable,
          do:
            Ecto.Changeset.change(changeset,
              status: status,
              closed_at: now(),
              closing_reason: String.slice(attrs["reason"] || "", 0, 500)
            ),
          else: changeset

      Repo.update(changeset)
    end
  end

  defp transition(_request, nil, _reason), do: :ok

  defp transition(request, status, reason) when status in @closable do
    with :ok <- closable_from(request, status), do: reasoned(reason)
  end

  defp transition(_request, _status, _reason),
    do: {:error, {:validation, %{status: ["is invalid"]}}}

  defp closable_from(%{status: current}, _status) when current in @closable,
    do: {:error, :invalid_transition}

  defp closable_from(%{kind: "erasure"} = request, "closed") do
    cond do
      request.status != "executed" -> {:error, :invalid_transition}
      not Tasks.all_closed?(request.id) -> {:error, :tasks_pending}
      true -> :ok
    end
  end

  defp closable_from(%{kind: "erasure", status: current}, _status)
       when current in ~w(restricted needs_review executed),
       do: {:error, :invalid_transition}

  defp closable_from(_request, _status), do: :ok

  defp reasoned(reason) when is_binary(reason) do
    if String.trim(reason) == "",
      do: {:error, {:validation, %{reason: ["can't be blank"]}}},
      else: :ok
  end

  defp reasoned(_reason), do: {:error, {:validation, %{reason: ["can't be blank"]}}}

  @doc "Closes an executed erasure once every task is done or not applicable."
  def maybe_close(%PrivacyRequest{kind: "erasure", status: "executed"} = request) do
    if Tasks.all_closed?(request.id) do
      request |> Ecto.Changeset.change(status: "closed", closed_at: now()) |> Repo.update()
    else
      {:ok, request}
    end
  end

  def maybe_close(request), do: {:ok, request}

  @doc "Registers, restricts and executes a profile erasure. Answers the request at the stage it reached."
  def erase_from_profile(%Account{} = account, opts) do
    with {:ok, request} <- create_profile_erasure(account),
         {:ok, request} <- verified_by_reauth(request),
         {:ok, request} <- Erasure.restrict(request, actor_id: nil) do
      case Erasure.execute(request, install_id: opts[:install_id]) do
        {:ok, executed} ->
          {:ok, executed}

        {:error, reason} ->
          Logger.error(
            "privacy request #{request.id} stopped before execution: #{inspect(reason)}"
          )

          {:ok, Repo.get!(PrivacyRequest, request.id)}
      end
    end
  end

  defp verified_by_reauth(%PrivacyRequest{status: "received"} = request) do
    request
    |> Ecto.Changeset.change(
      status: "verified",
      verification_method: "google_reauth",
      verified_at: now()
    )
    |> Repo.update()
  end

  defp verified_by_reauth(request), do: {:ok, request}

  @doc "Forgets contact addresses and notes of requests closed more than `days` ago."
  def purge_identifiers(days) do
    cutoff = DateTime.add(now(), -days * 86_400)

    {count, _} =
      Repo.update_all(
        from(r in PrivacyRequest,
          where:
            r.status in ^@closable and r.closed_at < ^cutoff and is_nil(r.identifiers_purged_at)
        ),
        set: [contact_email: nil, notes: nil, identifiers_purged_at: now(), updated_at: now()]
      )

    Repo.update_all(
      from(t in StabileoRepo.Schemas.PrivacyRequestTask,
        join: r in PrivacyRequest,
        on: r.id == t.request_id,
        where: not is_nil(r.identifiers_purged_at) and not is_nil(t.note)
      ),
      set: [note: nil]
    )

    count
  end

  defp append(nil, text), do: text
  defp append(notes, text), do: notes <> "\n" <> text

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
