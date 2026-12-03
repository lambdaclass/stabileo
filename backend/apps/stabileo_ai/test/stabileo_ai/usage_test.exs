defmodule StabileoAi.UsageTest do
  use ExUnit.Case, async: true

  alias StabileoAi.Usage

  @anthropic_stream [
    ~s(event: message_start\ndata: {"type":"message_start","message":{"id":"msg_01","usage":{"input_tokens":2679,"cache_creation_input_tokens":40,"cache_read_input_tokens":100,"output_tokens":3}}}\n\n),
    ~s(event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hi"}}\n\n),
    ~s(event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":510}}\n\n),
    ~s(event: message_stop\ndata: {"type":"message_stop"}\n\n)
  ]

  defp read(provider, stream?, parts) do
    parts |> Enum.reduce(Usage.new(provider, stream?), &Usage.feed(&2, &1)) |> Usage.result()
  end

  test "Anthropic stream: input and cache from message_start, cumulative output from message_delta" do
    assert {:ok, usage} = read("anthropic", true, @anthropic_stream)

    assert usage == %{
             input_tokens: 2679,
             cached_input_tokens: 100,
             cache_write_tokens: 40,
             output_tokens: 510,
             provider_request_id: "msg_01"
           }
  end

  test "a stream split at any byte reads the same" do
    whole = Enum.join(@anthropic_stream)
    expected = read("anthropic", true, [whole])

    for at <- 1..(byte_size(whole) - 1)//37 do
      <<head::binary-size(at), tail::binary>> = whole
      assert read("anthropic", true, [head, tail]) == expected
    end
  end

  test "an Anthropic stream cut before message_delta keeps what message_start said" do
    assert {:ok, usage} = read("anthropic", true, Enum.take(@anthropic_stream, 2))
    assert usage.input_tokens == 2679
    assert usage.output_tokens == 3
  end

  test "Anthropic whole body" do
    body = ~s({"id":"msg_02","type":"message","usage":{"input_tokens":25,"output_tokens":15}})

    assert {:ok, usage} = read("anthropic", false, [body])
    assert usage.input_tokens == 25
    assert usage.output_tokens == 15
    assert usage.cached_input_tokens == 0
    assert usage.provider_request_id == "msg_02"
  end

  test "OpenAI whole body: cached tokens come out of prompt_tokens" do
    body =
      ~s({"id":"chatcmpl-1","usage":{"prompt_tokens":1000,"completion_tokens":200,"prompt_tokens_details":{"cached_tokens":300},"completion_tokens_details":{"reasoning_tokens":150}}})

    assert {:ok, usage} =
             read("openai", false, [String.slice(body, 0, 50), String.slice(body, 50..-1//1)])

    assert usage == %{
             input_tokens: 700,
             cached_input_tokens: 300,
             cache_write_tokens: 0,
             output_tokens: 200,
             provider_request_id: "chatcmpl-1"
           }
  end

  test "Gemini: thinking tokens outside completion_tokens still count as output" do
    apart =
      ~s({"id":"g-1","usage":{"prompt_tokens":100,"completion_tokens":10,"total_tokens":150}})

    inside =
      ~s({"id":"g-2","usage":{"prompt_tokens":100,"completion_tokens":50,"total_tokens":150}})

    cached =
      ~s({"id":"g-3","usage":{"prompt_tokens":100,"completion_tokens":50,"total_tokens":150,"prompt_tokens_details":{"cached_tokens":40}}})

    assert {:ok, %{input_tokens: 100, output_tokens: 50}} = read("gemini", false, [apart])
    assert {:ok, %{input_tokens: 100, output_tokens: 50}} = read("gemini", false, [inside])

    assert {:ok, %{input_tokens: 60, cached_input_tokens: 40, output_tokens: 50}} =
             read("gemini", false, [cached])
  end

  test "OpenAI stream: usage is in the last chunk, null before it" do
    parts = [
      ~s(data: {"id":"chatcmpl-2","choices":[{"delta":{"content":"Hi"}}],"usage":null}\n\n),
      ~s(data: {"id":"chatcmpl-2","choices":[],"usage":{"prompt_tokens":40,"completion_tokens":9}}\n\n),
      "data: [DONE]\n\n"
    ]

    assert {:ok, usage} = read("openai", true, parts)
    assert usage.input_tokens == 40
    assert usage.output_tokens == 9
    assert usage.provider_request_id == "chatcmpl-2"
  end

  test "an OpenAI stream cut before its last chunk reports nothing" do
    part = ~s(data: {"id":"chatcmpl-3","choices":[{"delta":{"content":"Hi"}}],"usage":null}\n\n)
    assert read("openai", true, [part]) == :none
  end

  test "a body that is not JSON, or carries no usage, reports nothing" do
    assert read("anthropic", false, ["<html>bad gateway</html>"]) == :none
    assert read("openai", false, [~s({"id":"x"})]) == :none
    assert read("anthropic", true, []) == :none
  end
end
