defmodule StabileoPrivacy.Controllers.Admin.RequestController do
  @moduledoc """
  Every change is audited in the same transaction as the change itself, so an answer never says
  an action failed after it committed, nor records one that rolled back.
  """

  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAuth.AdminAudit
  alias StabileoPrivacy.{Erasure, Impact, Ledger, Register, RequestJSON, Requests, Tasks}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.Account

  @register ~w(kind channel received_at due_at contact_email account_id account_email notes locale)
  @deliveries %{"receipt" => :receipt, "answer" => :answer, "both" => :both}
  @editable ~w(assignee_id due_at notes contact_email)

  def index(conn, params) do
    {rows, meta} = Requests.list(params)
    uncertain = Ledger.uncertain()

    json(conn, %{
      data: Enum.map(rows, &RequestJSON.admin(&1, uncertain)),
      meta: Map.put(meta, :register, Register.status())
    })
  end

  def show(conn, %{"id" => id}) do
    with {:ok, request} <- fetch(id), do: render_detail(conn, request)
  end

  def create(conn, params) do
    attrs = Map.take(params, @register) |> Map.put_new("channel", "email")

    with {:ok, request} <-
           audit(conn, "privacy.register", fn -> details(Requests.register(attrs), &kind/1) end) do
      conn |> put_status(:created) |> render_detail(request)
    end
  end

  def update(conn, %{"id" => id} = params) do
    attrs = Map.take(params, @editable)

    fields = %{fields: attrs |> Map.keys() |> Enum.sort()}
    act(conn, id, "privacy.update", &Requests.update(&1, attrs), fn _ -> fields end)
  end

  def impact(conn, %{"id" => id}) do
    with {:ok, request} <- fetch(id),
         {:ok, account} <- account_of(request) do
      json(conn, %{data: Impact.compute(account, actor_id: conn.assigns.current_account.id)})
    end
  end

  def verify(conn, %{"id" => id} = params) do
    act(conn, id, "privacy.verify", fn request ->
      Requests.verify(request, params["method"], params["note"])
    end)
  end

  def link(conn, %{"id" => id} = params) do
    act(conn, id, "privacy.link", fn request ->
      Requests.link_account(request, Map.take(params, ~w(account_id account_email)))
    end)
  end

  def without_account(conn, %{"id" => id}) do
    act(conn, id, "privacy.no_account", &Requests.without_account/1)
  end

  def restrict(conn, %{"id" => id}) do
    erase(conn, id, &Erasure.restrict(&1, actor: conn.assigns.current_account))
  end

  def execute(conn, %{"id" => id} = params) do
    erase(conn, id, fn request ->
      with :ok <- confirm_reference(request, params["confirm_reference"]),
           do: Erasure.execute(request, actor: conn.assigns.current_account)
    end)
  end

  def review(conn, %{"id" => id} = params) do
    erase(conn, id, fn request ->
      with :ok <- confirm_reference(request, params["confirm_reference"]),
           :ok <- typed_basis(params["basis"]) do
        Erasure.resolve_review(
          request,
          params["code"],
          params["decision"],
          params["basis"],
          params["note"],
          params["items"] || [],
          actor: conn.assigns.current_account
        )
      end
    end)
  end

  # `Erasure` takes more than one transaction, with the network in between, so it audits itself.
  defp erase(conn, id, fun) do
    with {:ok, request} <- fetch(id), {:ok, updated} <- fun.(request) do
      render_detail(conn, updated)
    end
  end

  def delivery(conn, %{"id" => id} = params) do
    act(
      conn,
      id,
      "privacy.delivery",
      fn request ->
        case @deliveries[params["kind"]] do
          nil ->
            {:error, {:validation, %{kind: ["is invalid"]}}}

          kind ->
            Requests.record_delivery(
              request,
              kind,
              params["at"],
              params["channel"],
              params["code"]
            )
        end
      end,
      fn r ->
        %{status: r.status, kind: params["kind"], channel: params["channel"], code: r.reference}
      end
    )
  end

  def close(conn, %{"id" => id} = params) do
    act(conn, id, "privacy.close", &Requests.close(&1, params["code"], params["reason"]), fn r ->
      %{status: r.status, code: r.closing_code}
    end)
  end

  defp act(conn, id, action, fun, describe \\ fn r -> %{status: r.status} end) do
    with {:ok, request} <- fetch(id),
         {:ok, updated} <- audit(conn, action, fn -> details(fun.(request), describe) end) do
      render_detail(conn, updated)
    end
  end

  defp details({:ok, request}, describe), do: {:ok, request, target(request), describe.(request)}
  defp details({:error, reason}, _describe), do: {:error, reason}

  defp kind(request), do: %{kind: request.kind, channel: request.channel}

  defp typed_basis(basis) do
    if basis in Impact.bases(),
      do: :ok,
      else: {:error, {:validation, %{basis: ["is invalid"]}}}
  end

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
