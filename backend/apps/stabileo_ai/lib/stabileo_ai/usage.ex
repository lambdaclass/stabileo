defmodule StabileoAi.Usage do
  @moduledoc """
  Reads token usage out of a provider's answer as it is relayed, streamed or whole.

  Anthropic reports input and cache tokens in `message_start` and a cumulative
  `usage` in `message_delta`. OpenAI reports it once, in the body or in the last
  chunk of a stream, with cached tokens counted inside `prompt_tokens`. Gemini
  answers in OpenAI's shape; its thinking tokens are counted as output whether
  it reports them inside `completion_tokens` or only in `total_tokens`.
  """

  @max_body 20_000_000

  defstruct provider: nil, stream?: false, buffer: "", size: 0, raw: %{}, request_id: nil

  def new(provider, stream?), do: %__MODULE__{provider: provider, stream?: stream?}

  def feed(%__MODULE__{stream?: true} = state, chunk) do
    {lines, rest} = split_lines(state.buffer <> chunk)
    Enum.reduce(lines, %{state | buffer: rest}, &read_line/2)
  end

  def feed(%__MODULE__{size: size} = state, chunk) when size + byte_size(chunk) > @max_body,
    do: %{state | size: size + byte_size(chunk), buffer: ""}

  def feed(%__MODULE__{} = state, chunk),
    do: %{state | buffer: state.buffer <> chunk, size: state.size + byte_size(chunk)}

  @doc "`{:ok, usage}` with token counts and the provider's request id, or `:none`."
  def result(%__MODULE__{stream?: true} = state),
    do: state.buffer |> read_line(state) |> normalize()

  def result(%__MODULE__{} = state) do
    case Jason.decode(state.buffer) do
      {:ok, %{} = body} -> state |> event(body) |> normalize()
      _ -> :none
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

  defp event(state, %{"type" => "message_start", "message" => %{} = message}),
    do: state |> merge(message["usage"]) |> request_id(message["id"])

  defp event(state, %{"type" => "message_delta"} = body), do: merge(state, body["usage"])

  defp event(state, %{} = body), do: state |> merge(body["usage"]) |> request_id(body["id"])

  defp merge(state, %{} = usage) do
    known = Map.reject(usage, fn {_key, value} -> is_nil(value) end)
    %{state | raw: Map.merge(state.raw, known)}
  end

  defp merge(state, _usage), do: state

  defp request_id(%__MODULE__{request_id: nil} = state, id) when is_binary(id),
    do: %{state | request_id: id}

  defp request_id(state, _id), do: state

  defp normalize(%__MODULE__{raw: raw}) when map_size(raw) == 0, do: :none

  defp normalize(%__MODULE__{provider: "anthropic", raw: raw, request_id: id}) do
    {:ok,
     %{
       input_tokens: count(raw["input_tokens"]),
       cached_input_tokens: count(raw["cache_read_input_tokens"]),
       cache_write_tokens: count(raw["cache_creation_input_tokens"]),
       output_tokens: count(raw["output_tokens"]),
       provider_request_id: id
     }}
  end

  defp normalize(%__MODULE__{provider: "gemini", raw: raw} = state) do
    {:ok, usage} = normalize(%{state | provider: "openai"})
    beyond_prompt = count(raw["total_tokens"]) - count(raw["prompt_tokens"])
    {:ok, %{usage | output_tokens: max(usage.output_tokens, beyond_prompt)}}
  end

  defp normalize(%__MODULE__{provider: "openai", raw: raw, request_id: id}) do
    cached = raw |> Map.get("prompt_tokens_details") |> detail("cached_tokens")
    written = raw |> Map.get("prompt_tokens_details") |> detail("cache_write_tokens")
    prompt = count(raw["prompt_tokens"])

    {:ok,
     %{
       input_tokens: max(prompt - cached - written, 0),
       cached_input_tokens: cached,
       cache_write_tokens: written,
       output_tokens: count(raw["completion_tokens"]),
       provider_request_id: id
     }}
  end

  defp detail(%{} = details, key), do: count(details[key])
  defp detail(_details, _key), do: 0

  defp count(n) when is_integer(n) and n > 0, do: n
  defp count(_n), do: 0
end
