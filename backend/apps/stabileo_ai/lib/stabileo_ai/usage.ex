defmodule StabileoAi.Usage do
  @moduledoc """
  Reads what OpenRouter reports about a chat completion as it is relayed,
  streamed or whole: the cost of the request in dollars, the token counts and
  the generation id. OpenRouter sends `usage` once, in the body or in the last
  chunk of a stream, with cached and cache-write tokens counted inside
  `prompt_tokens`. An answer can carry an `error` on a 200.
  """

  @max_body 20_000_000
  @micros_per_dollar 1_000_000

  defstruct stream?: false, buffer: "", size: 0, raw: %{}, request_id: nil, error: nil

  def new(stream?), do: %__MODULE__{stream?: stream?}

  def feed(%__MODULE__{stream?: true} = state, chunk) do
    {lines, rest} = split_lines(state.buffer <> chunk)
    rest = if byte_size(rest) > @max_body, do: "", else: rest
    Enum.reduce(lines, %{state | buffer: rest}, &read_line/2)
  end

  def feed(%__MODULE__{size: size} = state, chunk) when size + byte_size(chunk) > @max_body,
    do: %{state | size: size + byte_size(chunk), buffer: ""}

  def feed(%__MODULE__{} = state, chunk),
    do: %{state | buffer: state.buffer <> chunk, size: state.size + byte_size(chunk)}

  @doc """
  `{:ok, usage}` with the cost in micro-dollars, the token counts and the
  generation id, or `:none` when OpenRouter reported no usage.
  """
  def result(%__MODULE__{stream?: true} = state),
    do: state.buffer |> read_line(%{state | buffer: ""}) |> normalize()

  def result(%__MODULE__{} = state) do
    case Jason.decode(state.buffer) do
      {:ok, %{} = body} -> state |> event(body) |> normalize()
      _ -> :none
    end
  end

  @doc "Whether the answer read so far carried an error."
  def error?(%__MODULE__{} = state), do: error(state) != nil

  @doc "The error the answer read so far carried, or nil."
  def error(%__MODULE__{stream?: true} = state), do: read_line(state.buffer, state).error

  def error(%__MODULE__{} = state) do
    case Jason.decode(state.buffer) do
      {:ok, %{"error" => error}} -> error
      _ -> nil
    end
  end

  defp split_lines(data) do
    parts = String.split(data, "\n")
    {Enum.drop(parts, -1), List.last(parts)}
  end

  defp read_line("data:" <> payload, state) do
    case Jason.decode(String.trim(payload)) do
      {:ok, %{} = body} -> event(state, body)
      _ -> state
    end
  end

  defp read_line(_line, state), do: state

  defp event(state, %{} = body) do
    state
    |> merge(body["usage"])
    |> request_id(body["id"])
    |> Map.update!(:error, &(&1 || body["error"]))
  end

  defp merge(state, %{} = usage) do
    known = Map.reject(usage, fn {_key, value} -> is_nil(value) end)
    %{state | raw: Map.merge(state.raw, known)}
  end

  defp merge(state, _usage), do: state

  defp request_id(%__MODULE__{request_id: nil} = state, id) when is_binary(id),
    do: %{state | request_id: id}

  defp request_id(state, _id), do: state

  defp normalize(%__MODULE__{raw: raw}) when map_size(raw) == 0, do: :none

  defp normalize(%__MODULE__{raw: raw, request_id: id}) do
    cached = raw |> Map.get("prompt_tokens_details") |> detail("cached_tokens")
    written = raw |> Map.get("prompt_tokens_details") |> detail("cache_write_tokens")

    {:ok,
     %{
       cost_micros: micros(raw["cost"]),
       input_tokens: max(count(raw["prompt_tokens"]) - cached - written, 0),
       cached_input_tokens: cached,
       cache_write_tokens: written,
       output_tokens: count(raw["completion_tokens"]),
       provider_request_id: id
     }}
  end

  defp micros(cost) when is_integer(cost) and cost > 0, do: cost * @micros_per_dollar

  defp micros(cost) when is_float(cost) and cost > 0 do
    cost
    |> Decimal.from_float()
    |> Decimal.mult(@micros_per_dollar)
    |> Decimal.round(0, :ceiling)
    |> Decimal.to_integer()
  end

  defp micros(_cost), do: 0

  defp detail(%{} = details, key), do: count(details[key])
  defp detail(_details, _key), do: 0

  defp count(n) when is_integer(n) and n > 0, do: n
  defp count(_n), do: 0
end
