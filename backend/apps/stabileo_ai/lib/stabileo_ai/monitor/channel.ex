defmodule StabileoAi.Monitor.Channel do
  @moduledoc """
  Where alerts go when nobody has the admin site open: an ntfy topic, the notifier the team's
  servers already use, with a second topic for what nobody answers. Without a topic nothing is
  sent.

  The heartbeat is the other way round: an outside service that expects to hear from this server
  and calls when it does not, so a server that stopped cannot be silent about it.
  """

  alias StabileoAi.{Monitor, ProviderHttp}
  alias StabileoRepo.SystemSettings

  @topic ~r/^[A-Za-z0-9_-]{16,64}$/
  @test_key "ai_provider_channel"

  def configured?(target \\ :main), do: topic(target) != nil

  @spec send(:main | :escalation, %{title: String.t(), body: String.t(), urgent?: boolean()}) ::
          :ok | {:error, :not_configured | :undelivered}
  def send(target, message) do
    case topic(target) || topic(:main) do
      nil -> {:error, :not_configured}
      topic -> publish(topic, message)
    end
  end

  defp publish(topic, message) do
    body = %{
      "topic" => topic,
      "title" => message.title,
      "message" => message.body,
      "priority" => if(message.urgent?, do: 5, else: 3)
    }

    body =
      if link = Monitor.config(:admin_url),
        do: Map.put(body, "click", link <> "/openrouter"),
        else: body

    :post |> ProviderHttp.request(server(), authorization(), body) |> reached(:undelivered)
  end

  @doc "When the channel was last tested, and when a test last got through."
  def last_test, do: SystemSettings.get(@test_key) || %{}

  def tested(now, delivered?: delivered?) do
    at = DateTime.to_iso8601(now)
    changes = if delivered?, do: %{"delivered_at" => at}, else: %{}

    {:ok, _setting} =
      SystemSettings.set(
        @test_key,
        last_test() |> Map.put("tested_at", at) |> Map.merge(changes),
        "When the alert channel was tested"
      )

    :ok
  end

  def heartbeat?, do: heartbeat_url() != nil

  def heartbeat do
    case heartbeat_url() do
      nil -> {:error, :not_configured}
      url -> :get |> ProviderHttp.request(url, []) |> reached(:undelivered)
    end
  end

  # A 2xx whose body is not JSON was still received.
  defp reached({:ok, status, _headers, _body}, _error) when status in 200..299, do: :ok
  defp reached({:error, :invalid_answer}, _error), do: :ok
  defp reached(_answer, error), do: {:error, error}

  defp topic(:main), do: valid_topic(Monitor.config(:topic))
  defp topic(:escalation), do: valid_topic(Monitor.config(:escalation_topic))

  defp valid_topic(topic) when is_binary(topic),
    do: if(topic =~ @topic and server() != nil, do: topic)

  defp valid_topic(_topic), do: nil

  defp server, do: Monitor.https(Monitor.config(:server) || "https://ntfy.sh")

  defp authorization do
    case Monitor.config(:token) do
      nil -> []
      token -> [{"authorization", "Bearer " <> token}]
    end
  end

  defp heartbeat_url, do: Monitor.https(Monitor.config(:heartbeat_url))
end
