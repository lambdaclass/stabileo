defmodule StabileoPrivacy.Controllers.Admin.RequestController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAuth.AdminAudit
  alias StabileoPrivacy.{Erasure, Impact, RequestJSON, Requests, Tasks}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.Account

  @register ~w(kind channel received_at due_at contact_email account_id account_email notes locale)
  @editable ~w(assignee_id due_at notes receipt_sent_at status reason contact_email)

  def index(conn, params) do
    {rows, meta} = Requests.list(params)
    json(conn, %{data: Enum.map(rows, &RequestJSON.admin/1), meta: meta})
  end

  def show(conn, %{"id" => id}) do
    with {:ok, request} <- fetch(id), do: render_detail(conn, request)
  end

  def create(conn, params) do
    attrs = Map.take(params, @register) |> Map.put_new("channel", "email")

    with {:ok, request} <- audit(conn, "privacy.register", fn -> registered(attrs) end) do
      conn |> put_status(:created) |> render_detail(request)
    end
  end

  defp registered(attrs) do
    with {:ok, r} <- register(attrs), do: {:ok, r, target(r), %{kind: r.kind, channel: r.channel}}
  end

  defp register(attrs) do
    case Requests.register(attrs) do
      {:error, %Ecto.Changeset{errors: errors} = changeset} ->
        if Keyword.has_key?(errors, :account_id),
          do: {:error, :erasure_already_open},
          else: {:error, changeset}

      other ->
        other
    end
  end

  def update(conn, %{"id" => id} = params) do
    with {:ok, request} <- fetch(id),
         {:ok, updated} <- audit(conn, "privacy.update", fn -> updated(request, params) end) do
      render_detail(conn, updated)
    end
  end

  defp updated(request, params) do
    attrs = Map.take(params, @editable)

    with {:ok, r} <- Requests.update(request, attrs),
         do: {:ok, r, target(r), %{status: r.status, fields: attrs |> Map.keys() |> Enum.sort()}}
  end

  def impact(conn, %{"id" => id}) do
    with {:ok, request} <- fetch(id),
         {:ok, account} <- account_of(request) do
      json(conn, %{data: Impact.compute(account, actor_id: conn.assigns.current_account.id)})
    end
  end

  def verify(conn, %{"id" => id} = params) do
    with {:ok, request} <- fetch(id),
         {:ok, updated} <- audit(conn, "privacy.verify", fn -> verified(request, params) end) do
      render_detail(conn, updated)
    end
  end

  defp verified(request, params) do
    with {:ok, r} <- Requests.verify(request, params["method"], params["note"]),
         do: {:ok, r, target(r), %{method: r.verification_method}}
  end

  def restrict(conn, %{"id" => id}) do
    admin = conn.assigns.current_account

    with {:ok, request} <- fetch(id),
         {:ok, updated} <- Erasure.restrict(request, actor_id: admin.id),
         {:ok, _} <- record(conn, "privacy.restrict", updated) do
      render_detail(conn, updated)
    end
  end

  def execute(conn, %{"id" => id} = params) do
    admin = conn.assigns.current_account

    with {:ok, request} <- fetch(id),
         :ok <- confirm_reference(request, params["confirm_reference"]),
         {:ok, updated} <- Erasure.execute(request, actor_id: admin.id),
         {:ok, _} <- record(conn, "privacy.execute", updated) do
      render_detail(conn, updated)
    end
  end

  def review(conn, %{"id" => id} = params) do
    with {:ok, request} <- fetch(id),
         :ok <- reasoned(params["reason"]),
         {:ok, updated} <- resolve(request, params["decision"], params["reason"]),
         {:ok, _} <- record(conn, "privacy.review", updated) do
      render_detail(conn, updated)
    end
  end

  defp resolve(request, decision, reason) when decision in ~w(erase pseudonymize),
    do: Erasure.resolve_review(request, decision, String.slice(reason, 0, 500))

  defp resolve(_request, _decision, _reason),
    do: {:error, {:validation, %{decision: ["is invalid"]}}}

  defp reasoned(reason) when is_binary(reason) do
    if String.trim(reason) == "",
      do: {:error, {:validation, %{reason: ["can't be blank"]}}},
      else: :ok
  end

  defp reasoned(_reason), do: {:error, {:validation, %{reason: ["can't be blank"]}}}

  defp confirm_reference(%{reference: reference}, given) when is_binary(given) do
    if String.upcase(String.trim(given)) == reference,
      do: :ok,
      else: {:error, {:validation, %{confirm_reference: ["does not match"]}}}
  end

  defp confirm_reference(_request, _given),
    do: {:error, {:validation, %{confirm_reference: ["can't be blank"]}}}

  defp account_of(%{account_id: nil}), do: {:error, :no_account}

  defp account_of(%{account_id: id}) do
    case Repo.get(Account, id) do
      nil -> {:error, :no_account}
      account -> {:ok, account}
    end
  end

  defp record(conn, action, request) do
    AdminAudit.run(conn.assigns.current_account, action, fn ->
      {:ok, request, target(request), %{status: request.status}}
    end)
  end

  defp audit(conn, action, fun), do: AdminAudit.run(conn.assigns.current_account, action, fun)

  defp target(request), do: {"privacy_request", request.id}

  defp fetch(id) do
    case Requests.get(id) do
      nil -> {:error, :not_found}
      request -> {:ok, request}
    end
  end

  defp render_detail(conn, request),
    do: json(conn, %{data: RequestJSON.detail(request, Tasks.list(request.id))})
end
