defmodule StabileoAi.ProviderWorld do
  @moduledoc """
  OpenRouter, the alert channel, the outside heartbeat and staging, simulated for the monitor's
  tests. `set/1` changes what each answers; `messages/0` is what the channel was sent.
  """

  import Ecto.Query, only: [from: 2]

  alias StabileoAi.{OpenRouterSim, ProviderHttpStub}
  alias StabileoRepo.{Factory, Repo}
  alias StabileoRepo.Schemas.{AiProviderReading, AiRequest}

  @usd 1_000_000
  @topic "test-topic-0123456789"
  @escalation "test-escalation-0123456789"

  def config do
    [
      topic: @topic,
      escalation_topic: @escalation,
      server: "https://ntfy.test",
      token: "ntfy-secret",
      heartbeat_url: "https://beat.test/abc",
      billing_key: "billing-secret",
      metrics_token: nil,
      peer_url: nil,
      peer_token: nil,
      admin_url: "https://admin.test"
    ]
  end

  def start(changes \\ []) do
    put_config(changes)

    Process.put(:provider_world, %{
      key: ProviderHttpStub.key(),
      credits: credits(1_000, 400),
      channel: {:ok, 200, %{}, %{}},
      heartbeat: {:error, :invalid_answer},
      staging: {:error, :connection}
    })

    ProviderHttpStub.stub(&answer/1)
  end

  def put_config(changes),
    do: Application.put_env(:stabileo_ai, :monitor, Keyword.merge(config(), changes))

  @doc "The key this server runs on, nil for none; `reset_config/0` puts back the tests' own."
  def put_key(key) do
    unless :persistent_term.get({__MODULE__, :openrouter}, nil),
      do:
        :persistent_term.put(
          {__MODULE__, :openrouter},
          Application.fetch_env!(:stabileo_ai, :openrouter)
        )

    Application.put_env(:stabileo_ai, :openrouter, api_key: key)
  end

  def reset_config do
    Application.delete_env(:stabileo_ai, :monitor)

    if own = :persistent_term.get({__MODULE__, :openrouter}, nil),
      do: Application.put_env(:stabileo_ai, :openrouter, own)
  end

  def in_environment(name, fun) do
    before = System.get_env("DEPLOY_ENV")
    System.put_env("DEPLOY_ENV", name)

    try do
      fun.()
    after
      if before, do: System.put_env("DEPLOY_ENV", before), else: System.delete_env("DEPLOY_ENV")
    end
  end

  def set(changes),
    do: Process.put(:provider_world, Map.merge(Process.get(:provider_world), Map.new(changes)))

  def credits(bought, used),
    do: {:ok, 200, %{}, %{"data" => %{"total_credits" => bought, "total_usage" => used}}}

  @doc "A key with a monthly limit, `left` of it remaining."
  def key(limit, left, overrides \\ %{}) do
    ProviderHttpStub.key(
      Map.merge(
        %{
          "limit" => limit,
          "limit_remaining" => left,
          "usage" => 1_000 + limit - left,
          "usage_monthly" => limit - left,
          "effective_budget" =>
            ProviderHttpStub.budget(%{"limit_usd" => limit, "remaining_usd" => left})
        },
        overrides
      )
    )
  end

  @doc "Has the key answered by an `OpenRouterSim`, which can also change it."
  def simulate(sim), do: set(sim: sim)

  @doc "The answer to `request` when `sim` stands for OpenRouter's key."
  def answer_with(sim, request, world) do
    if request.url =~ "/key" or request.method == :patch or request.url =~ "limits.test",
      do: OpenRouterSim.answer(sim, request),
      else: answer(request, world)
  end

  defp answer(request) do
    world = Process.get(:provider_world)

    if world[:sim],
      do: answer_with(world.sim, request, world),
      else: answer(request, world)
  end

  defp answer(%{url: url}, world) do
    cond do
      String.ends_with?(url, "/key") -> world.key
      String.ends_with?(url, "/credits") -> world.credits
      url == "https://ntfy.test" -> world.channel
      url == "https://beat.test/abc" -> world.heartbeat
      url == "https://staging.test/metrics" -> world.staging
    end
  end

  def messages do
    for %{url: "https://ntfy.test", body: body} <- ProviderHttpStub.requests() do
      %{
        to: if(body["topic"] == @escalation, do: :escalation, else: :main),
        title: body["title"],
        body: body["message"],
        priority: body["priority"],
        link: body["click"]
      }
    end
  end

  def beats, do: Enum.count(ProviderHttpStub.requests(), &(&1.url == "https://beat.test/abc"))
  def readings, do: Enum.count(ProviderHttpStub.requests(), &String.ends_with?(&1.url, "/key"))

  @doc "Runs what the monitor queued, as the server would with nobody looking."
  def deliver, do: Oban.drain_queue(queue: :ai_monitor)

  @doc "Readings every hour for `hours` before `now`, each `per_hour` dollars above the last."
  def history(environment, now, hours, per_hour, last_total \\ 1_050) do
    for h <- hours..1//-1 do
      Repo.insert!(%AiProviderReading{
        environment: environment,
        taken_at: DateTime.add(now, -h, :hour),
        fingerprint: fingerprint(),
        spent_day_micros: 0,
        spent_week_micros: 0,
        spent_month_micros: 0,
        spent_total_micros: round((last_total - h * per_hour) * @usd)
      })
    end
  end

  def fingerprint(key \\ StabileoAi.api_key()),
    do: :sha256 |> :crypto.hash(key) |> Base.encode16() |> binary_part(0, 16)

  def ai_request(attrs) do
    attrs = Map.new(attrs)
    account = attrs[:account] || Factory.insert(:account)
    at = Map.get(attrs, :at, DateTime.utc_now() |> DateTime.truncate(:second))

    request =
      Repo.insert!(
        struct!(
          %AiRequest{
            account_id: account.id,
            provider: "openrouter",
            model: "anthropic/claude-opus-5.5",
            status: "completed",
            finished_at: at
          },
          Map.drop(attrs, [:account, :at])
        )
      )

    Repo.update_all(from(r in AiRequest, where: r.id == ^request.id), set: [inserted_at: at])
    request
  end
end
