defmodule StabileoAi.UsageTest do
  use ExUnit.Case, async: true

  alias StabileoAi.Usage

  @stream [
    ~s(: OPENROUTER PROCESSING\n\n),
    ~s(data: {"id":"gen-2","choices":[{"index":0,"delta":{"role":"assistant","content":"Hi"}}]}\n\n),
    ~s(data: {"id":"gen-2","choices":[{"index":0,"delta":{"content":""},"finish_reason":"stop"}],"usage":{"prompt_tokens":2819,"completion_tokens":510,"cost":0.02092,"prompt_tokens_details":{"cached_tokens":100,"cache_write_tokens":40},"completion_tokens_details":{"reasoning_tokens":150}}}\n\n),
    "data: [DONE]\n\n"
  ]

  defp fed(stream?, parts), do: Enum.reduce(parts, Usage.new(stream?), &Usage.feed(&2, &1))
  defp read(stream?, parts), do: stream? |> fed(parts) |> Usage.result()

  test "a stream: cost, tokens and id from the last chunk, cached and written tokens out of the prompt" do
    assert read(true, @stream) ==
             {:ok,
              %{
                cost_micros: 20_920,
                input_tokens: 2679,
                cached_input_tokens: 100,
                cache_write_tokens: 40,
                output_tokens: 510,
                provider_request_id: "gen-2"
              }}
  end

  test "a stream split at any byte reads the same" do
    whole = Enum.join(@stream)
    expected = read(true, [whole])

    for at <- 1..(byte_size(whole) - 1)//37 do
      <<head::binary-size(at), tail::binary>> = whole
      assert read(true, [head, tail]) == expected
    end
  end

  test "a stream line that never ends is not kept past the body limit" do
    state = Usage.feed(Usage.new(true), "data: " <> String.duplicate("x", 20_000_001))
    assert state.buffer == ""

    assert state
           |> Usage.feed("\n")
           |> then(&Enum.reduce(@stream, &1, fn part, acc -> Usage.feed(acc, part) end))
           |> Usage.result() ==
             read(true, @stream)
  end

  test "a stream cut before its last chunk reports nothing" do
    assert read(true, Enum.take(@stream, 2)) == :none
  end

  test "a whole body, delivered in parts" do
    body =
      ~s({"id":"gen-1","choices":[],"usage":{"prompt_tokens":1000,"completion_tokens":200,"cost":0.95,"prompt_tokens_details":{"cached_tokens":300}}})

    assert read(false, [String.slice(body, 0, 50), String.slice(body, 50..-1//1)]) ==
             {:ok,
              %{
                cost_micros: 950_000,
                input_tokens: 700,
                cached_input_tokens: 300,
                cache_write_tokens: 0,
                output_tokens: 200,
                provider_request_id: "gen-1"
              }}
  end

  test "the cost in dollars becomes whole micro-dollars, rounded up" do
    cost = fn value ->
      {:ok, usage} = read(false, [~s({"id":"g","usage":{"prompt_tokens":1,"cost":#{value}}})])
      usage.cost_micros
    end

    assert cost.("0.95") == 950_000
    assert cost.("0.0000001") == 1
    assert cost.("0.0000015") == 2
    assert cost.("3") == 3_000_000
    assert cost.("1.5e-5") == 15
    assert cost.("0") == 0
    assert cost.("null") == 0
    assert cost.("-1") == 0
    assert cost.(~s("0.5")) == 0
  end

  test "usage without a cost reports the tokens and no cost" do
    assert {:ok, usage} =
             read(false, [~s({"id":"g","usage":{"prompt_tokens":40,"completion_tokens":9}})])

    assert usage.cost_micros == 0
    assert usage.input_tokens == 40
    assert usage.output_tokens == 9
  end

  test "a body that is not JSON, or carries no usage, reports nothing" do
    assert read(false, ["<html>bad gateway</html>"]) == :none
    assert read(false, [~s({"id":"x"})]) == :none
    assert read(true, []) == :none
  end

  test "an error inside the answer is seen in a stream and in a whole body" do
    error =
      ~s(data: {"id":"gen-2","error":{"code":502,"message":"Provider disconnected"},"choices":[]}\n\n)

    assert Usage.error?(fed(true, [Enum.at(@stream, 1), error]))
    assert Usage.error?(fed(true, [String.trim_trailing(error)]))
    assert Usage.error?(fed(false, [~s({"error":{"code":502,"message":"down"}})]))

    refute Usage.error?(fed(true, @stream))
    refute Usage.error?(fed(false, [~s({"id":"gen-1","choices":[],"error":null})]))
    refute Usage.error?(fed(false, ["<html>bad gateway</html>"]))
  end
end
