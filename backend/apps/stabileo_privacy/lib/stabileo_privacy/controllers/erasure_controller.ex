defmodule StabileoPrivacy.Controllers.ErasureController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAuth.UserOAuth
  alias StabileoPrivacy.{Impact, RequestJSON, Requests}

  def impact(conn, params) do
    account = conn.assigns.current_account
    json(conn, %{data: Impact.compute(account, install_id: params["install_id"])})
  end

  def create(conn, params) do
    account = conn.assigns.current_account

    with :ok <- confirmed(params["confirm"]),
         :ok <-
           same_account(
             account,
             UserOAuth.verify_reauth(params["reauth_code"], params["verifier"], "erasure")
           ),
         {:ok, request} <- Requests.erase_from_profile(account, install_id: params["install_id"]) do
      json(conn, %{data: RequestJSON.receipt(request)})
    end
  end

  defp confirmed(true), do: :ok
  defp confirmed(_value), do: {:error, {:validation, %{confirm: ["must be confirmed"]}}}

  defp same_account(account, {:ok, %{account_id: id, sub: sub}}) do
    if id == account.id and is_binary(sub) and sub == account.google_subject,
      do: :ok,
      else: {:error, :reauth_required}
  end

  defp same_account(_account, _result), do: {:error, :reauth_required}
end
