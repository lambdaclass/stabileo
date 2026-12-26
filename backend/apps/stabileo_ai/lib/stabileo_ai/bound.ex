defmodule StabileoAi.Bound do
  @moduledoc """
  The most a request can take from the balance, reckoned before it is sent: every byte of text as
  a third of a token, every image at its largest, and each model at the dearest price OpenRouter
  lists for it (long prompts, cache writes). The real cost is what is charged; this only decides
  how long an answer the balance can pay for.
  """

  alias StabileoAi.{Models, Pricing}

  @bytes_per_token 3
  @image_tokens 5_000
  @least_answer 1_024

  @doc """
  `{:ok, output_tokens, bound_micros}` with the answer cut to what `left_micros` pays, or `:error`
  when not even a short answer fits.
  """
  def fit(model, params, left_micros, markup_percent) do
    {input_nanos, output_nanos} = Models.dearest_price(model)
    asked = params["max_completion_tokens"]
    input = input_tokens(params) * input_nanos
    payable = div(max(left_micros, 0) * 100, 100 + markup_percent) * 1_000
    output = min(asked, div(max(payable - input, 0), output_nanos))
    bound = Pricing.charge(div(input + output * output_nanos + 999, 1_000), markup_percent)

    if output >= min(asked, @least_answer) and bound <= left_micros,
      do: {:ok, output, bound},
      else: fit_shorter(output, asked, input, output_nanos, left_micros, markup_percent)
  end

  # Rounding up may put the bound a micro over the balance; one token less always covers it.
  defp fit_shorter(output, asked, input, output_nanos, left_micros, markup_percent) do
    shorter = output - 1
    bound = Pricing.charge(div(input + shorter * output_nanos + 999, 1_000), markup_percent)

    if shorter >= min(asked, @least_answer) and bound <= left_micros,
      do: {:ok, shorter, bound},
      else: :error
  end

  defp input_tokens(params) do
    {messages, images} = Enum.map_reduce(params["messages"] || [], 0, &without_images/2)
    text = Jason.encode!(%{params | "messages" => messages})
    div(byte_size(text) + @bytes_per_token - 1, @bytes_per_token) + images * @image_tokens
  end

  defp without_images(%{"content" => parts} = message, count) when is_list(parts) do
    {images, rest} = Enum.split_with(parts, &match?(%{"type" => "image_url"}, &1))
    {%{message | "content" => rest}, count + length(images)}
  end

  defp without_images(message, count), do: {message, count}
end
