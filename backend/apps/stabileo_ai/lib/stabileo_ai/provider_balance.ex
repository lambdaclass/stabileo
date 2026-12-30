defmodule StabileoAi.ProviderBalance do
  @moduledoc """
  The credit left in OpenRouter's account, which every key of the organization draws from. It
  takes its own credential, one that may only read billing: the key requests run on cannot see it.
  """

  alias StabileoAi.{Monitor, ProviderFailure, ProviderHttp, ProviderKey}

  @spec fetch() ::
          {:ok, %{balance: integer(), spent: integer()}}
          | {:error, :not_configured | :invalid_answer | ProviderFailure.t()}
  def fetch do
    case Monitor.config(:billing_key) do
      nil ->
        {:error, :not_configured}

      key ->
        :get
        |> ProviderHttp.request(StabileoAi.base_url() <> "/credits", [
          {"authorization", "Bearer " <> key}
        ])
        |> answered()
    end
  end

  defp answered(
         {:ok, 200, _headers, %{"data" => %{"total_credits" => bought, "total_usage" => used}}}
       )
       when is_number(bought) and is_number(used) do
    {:ok, %{balance: ProviderKey.micros(bought - used), spent: ProviderKey.micros(used)}}
  end

  defp answered({:ok, 200, _headers, _body}), do: {:error, :invalid_answer}

  defp answered({:ok, status, headers, body}),
    do: {:error, ProviderFailure.classify(status, headers, Jason.encode!(body))}

  defp answered({:error, :invalid_answer}), do: {:error, :invalid_answer}
  defp answered({:error, reason}), do: {:error, ProviderFailure.unreachable(reason)}
end
