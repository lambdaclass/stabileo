defmodule StabileoBilling.SandboxAi.Provider do
  @moduledoc """
  The only provider the sandbox AI route has: an answer computed here, from the request alone,
  with no network call and no key. The same request always gets the same answer and the same
  token counts, so a step replayed after a lost response reads exactly what was charged.

  Prices are per token, in micro-dollars, at list prices of the model's class; what a step takes
  from the balance is that cost plus the service's markup, as for a real request.
  """

  alias StabileoAi.Pricing
  alias StabileoRepo.Features

  @prices %{
    "anthropic/claude-haiku-5.5" => {1, 5},
    "anthropic/claude-sonnet-5.5" => {3, 15},
    "anthropic/claude-opus-5.5" => {15, 75},
    "openai/gpt-6-astra" => {10, 40}
  }
  @image_tokens 1_500
  @default_output 4_096
  @least_output 256

  def models, do: Map.keys(@prices)

  @doc "How many images the request carries: a plan reading's sheets."
  def images(%{"messages" => messages}) when is_list(messages) do
    messages
    |> Enum.flat_map(fn
      %{"content" => parts} when is_list(parts) -> parts
      _ -> []
    end)
    |> Enum.count(&(is_map(&1) and &1["type"] in ["image_url", "file"]))
  end

  def images(_body), do: 0

  def input_tokens(body) do
    text = body |> Map.get("messages", []) |> Jason.encode!()
    div(byte_size(text) + 3, 4) + images(body) * @image_tokens
  end

  @doc """
  Fits the request to `left_micros`: the answer's length is cut to what is left, so the step's
  worst case is paid for before it runs. `{:ok, output_tokens, bound_micros}`, or
  `{:error, :over_reservation}` when not even #{@least_output} tokens of answer fit.
  """
  def fit(model, body, left_micros) do
    {input_price, output_price} = Map.fetch!(@prices, model)
    markup = Features.ai_markup_percent()
    asked = min(body["max_completion_tokens"] || @default_output, @default_output * 16)
    input = input_tokens(body) * input_price

    output =
      Enum.find(
        asked..@least_output//-256,
        &(charge(input + &1 * output_price, markup) <= left_micros)
      )

    cond do
      is_integer(output) and output >= @least_output ->
        {:ok, output, charge(input + output * output_price, markup)}

      charge(input + @least_output * output_price, markup) <= left_micros ->
        {:ok, @least_output, charge(input + @least_output * output_price, markup)}

      true ->
        {:error, :over_reservation}
    end
  end

  @doc "The answer to `body`, at most `max_output` tokens long, and what it cost."
  def complete(model, body, digest, max_output) do
    {input_price, output_price} = Map.fetch!(@prices, model)
    <<n::32, _::binary>> = Base.decode16!(digest, case: :lower)
    output = min(max_output, 120 + rem(n, 400))
    input = input_tokens(body)

    %{
      content: answer(body),
      input_tokens: input,
      output_tokens: output,
      charged_micros:
        charge(input * input_price + output * output_price, Features.ai_markup_percent())
    }
  end

  defp charge(cost, markup), do: Pricing.charge(cost, markup)

  defp answer(%{"response_format" => %{"type" => "json_schema"}}), do: "{}"

  defp answer(_body),
    do:
      "Respuesta simulada del entorno de prueba: ningún proveedor de IA real intervino y el costo se calculó en el servidor."
end
