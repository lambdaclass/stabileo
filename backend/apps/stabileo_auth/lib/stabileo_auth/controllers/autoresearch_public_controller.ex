defmodule StabileoAuth.Controllers.AutoresearchPublicController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoAuth.Autoresearch.{PublicSummary, Submissions}

  def show(conn, _params) do
    summary = PublicSummary.summary()
    max_age = PublicSummary.max_age()
    cache_control = if(max_age > 0, do: "public, max-age=#{max_age}", else: "no-store")

    conn
    |> put_resp_header("cache-control", cache_control)
    |> json(%{data: summary})
  end

  def create_submission(conn, params) do
    case Submissions.submit_public(params, conn.assigns[:client_ip]) do
      {:ok, :honeypot} ->
        conn
        |> put_status(:created)
        |> json(%{data: Submissions.serialize_honeypot_receipt(params)})

      {:ok, submission} ->
        conn
        |> put_status(:created)
        |> json(%{data: Submissions.serialize_public_receipt(submission)})

      {:error, reason} ->
        {:error, reason}
    end
  end
end
