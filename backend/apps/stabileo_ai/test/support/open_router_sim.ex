defmodule StabileoAi.OpenRouterSim do
  @moduledoc """
  An OpenRouter that remembers: one key with a limit that can be read and changed, spent, and
  changed by hand behind the server's back. `mode` is what its next changes do: `:works`,
  `:answer_lost` (made, and the answer never arrives), `:not_made` (no answer, not made), or
  `{:refuses, status}`. `readable` turns its answers to readings off.
  """

  alias StabileoAi.ProviderHttpStub

  @hash "0123456789abcdef0123456789abcdef"

  def hash, do: @hash

  def config(changes \\ []) do
    Keyword.merge(
      [
        credential: "limits-secret",
        key_hash: @hash,
        gateway_url: nil,
        gateway_token: nil,
        admins: "admin@example.com, Other@Example.com",
        max_usd: "500",
        auto_raise: "on"
      ],
      changes
    )
  end

  def put_config(changes \\ []), do: Application.put_env(:stabileo_ai, :limits, config(changes))
  def reset_config, do: Application.delete_env(:stabileo_ai, :limits)

  def start_link(state) do
    defaults = %{
      limit: 250,
      used: 60,
      reset: "monthly",
      label: "sk-or-v1-abc...6ed",
      managed_label: "sk-or-v1-abc...6ed",
      effective: nil,
      mode: :works,
      readable: true,
      asked: []
    }

    Agent.start_link(fn -> Map.merge(defaults, Map.new(state)) end)
  end

  def child_spec(state), do: %{id: __MODULE__, start: {__MODULE__, :start_link, [state]}}

  def set(sim, changes), do: Agent.update(sim, &Map.merge(&1, Map.new(changes)))
  def spend(sim, dollars), do: Agent.update(sim, &%{&1 | used: &1.used + dollars})
  def limit(sim), do: Agent.get(sim, & &1.limit)

  @doc "Every call about the key, oldest first: `{method, url, credential, body}`."
  def asked(sim), do: Agent.get(sim, &Enum.reverse(&1.asked))
  def changes(sim), do: for({:patch, _url, _credential, body} <- asked(sim), do: body)

  def answer(sim, %{method: method, url: url, headers: headers, body: body}) do
    Agent.get_and_update(sim, fn state ->
      state = %{state | asked: [{method, url, headers["authorization"], body} | state.asked]}
      if method == :patch, do: change(state, body), else: {reading(state, url), state}
    end)
  end

  defp reading(%{readable: false}, _url), do: {:error, :timeout}

  defp reading(state, url) do
    label = if String.ends_with?(url, "/key"), do: state.label, else: state.managed_label

    ProviderHttpStub.key(
      Map.merge(
        %{
          "label" => label,
          "limit" => state.limit,
          "limit_remaining" => state.limit && state.limit - state.used,
          "limit_reset" => state.reset,
          "usage" => 1_000 + state.used,
          "usage_monthly" => state.used
        },
        if(state.effective, do: %{"effective_budget" => state.effective}, else: %{})
      )
    )
  end

  defp change(%{mode: :works} = state, body),
    do: {{:ok, 200, %{}, %{"data" => %{}}}, %{state | limit: body.limit}}

  defp change(%{mode: :answer_lost} = state, body),
    do: {{:error, :timeout}, %{state | limit: body.limit}}

  defp change(%{mode: :not_made} = state, _body), do: {{:error, :timeout}, state}

  defp change(%{mode: {:refuses, status}} = state, _body),
    do:
      {{:ok, status, %{}, %{"error" => %{"message" => "the key sk-or-v1-abc is no good"}}}, state}
end
