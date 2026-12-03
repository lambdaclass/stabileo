defmodule StabileoAi.RequestBodyTest do
  use ExUnit.Case, async: true

  alias StabileoAi.RequestBody

  defp anthropic(overrides \\ %{}) do
    Map.merge(
      %{
        "model" => "claude-opus-5-5",
        "max_tokens" => 16_000,
        "system" => "You are a structural engineer.",
        "messages" => [%{"role" => "user", "content" => "A two-bay frame"}],
        "thinking" => %{"type" => "adaptive"},
        "output_config" => %{"effort" => "high"},
        "stream" => true
      },
      overrides
    )
  end

  defp openai(overrides \\ %{}) do
    Map.merge(
      %{
        "model" => "gpt-6-astra",
        "max_completion_tokens" => 8_000,
        "reasoning_effort" => "high",
        "messages" => [%{"role" => "user", "content" => "A two-bay frame"}]
      },
      overrides
    )
  end

  defp errors(provider, params) do
    assert {:error, {:validation, errors}} = RequestBody.prepare(provider, params)
    errors
  end

  test "an Anthropic request the app sends goes through unchanged" do
    tools = [
      %{
        "name" => "create_model",
        "description" => "d",
        "input_schema" => %{"type" => "object"},
        "strict" => true
      }
    ]

    params = anthropic(%{"tools" => tools, "tool_choice" => %{"type" => "auto"}})

    assert {:ok, prepared} = RequestBody.prepare("anthropic", params)
    assert prepared.model == "claude-opus-5-5"
    assert prepared.stream? == true
    assert Jason.decode!(prepared.body) == params
  end

  test "an OpenAI stream is asked for its usage; a whole answer is not" do
    assert {:ok, streamed} = RequestBody.prepare("openai", openai(%{"stream" => true}))
    assert Jason.decode!(streamed.body)["stream_options"] == %{"include_usage" => true}
    assert streamed.stream? == true

    assert {:ok, whole} =
             RequestBody.prepare(
               "openai",
               openai(%{"stream_options" => %{"include_usage" => false}})
             )

    refute Map.has_key?(Jason.decode!(whole.body), "stream_options")
    assert whole.stream? == false
  end

  test "a Gemini request is OpenAI's without parallel_tool_calls, and its stream is asked for usage" do
    params = openai(%{"model" => "gemini-4-neon", "stream" => true})

    assert {:ok, prepared} = RequestBody.prepare("gemini", params)
    assert prepared.model == "gemini-4-neon"
    assert Jason.decode!(prepared.body)["stream_options"] == %{"include_usage" => true}

    assert errors("gemini", Map.put(params, "parallel_tool_calls", false)) ==
             %{"parallel_tool_calls" => ["is not allowed"]}

    assert errors("gemini", openai()) == %{"model" => ["is not offered"]}
  end

  test "a model off the list is refused" do
    assert errors("anthropic", anthropic(%{"model" => "claude-fable-5-2"})) == %{
             "model" => ["is not offered"]
           }

    assert errors("openai", openai(%{"model" => "claude-opus-5-5"})) == %{
             "model" => ["is not offered"]
           }

    assert errors("openai", Map.delete(openai(), "model")) == %{"model" => ["can't be blank"]}
  end

  test "the output limit is required and capped" do
    message = ["must be a whole number from 1 to 64000"]

    assert errors("anthropic", anthropic(%{"max_tokens" => 64_001})) == %{"max_tokens" => message}

    assert errors("anthropic", Map.delete(anthropic(), "max_tokens")) == %{
             "max_tokens" => message
           }

    assert errors("openai", openai(%{"max_completion_tokens" => "many"})) == %{
             "max_completion_tokens" => message
           }

    assert {:ok, _prepared} =
             RequestBody.prepare("anthropic", anthropic(%{"max_tokens" => 64_000}))
  end

  test "a field the app does not send is refused" do
    assert errors("anthropic", anthropic(%{"mcp_servers" => [], "speed" => "fast"})) ==
             %{"mcp_servers" => ["is not allowed"], "speed" => ["is not allowed"]}

    assert errors("openai", openai(%{"n" => 4})) == %{"n" => ["is not allowed"]}
  end

  test "provider-side tools are refused" do
    message = %{"tools" => ["may only define the app's own tools"]}

    assert errors(
             "anthropic",
             anthropic(%{"tools" => [%{"type" => "web_search_20260209", "name" => "web_search"}]})
           ) == message

    assert errors("openai", openai(%{"tools" => [%{"type" => "web_search"}]})) == message
    assert errors("openai", openai(%{"tools" => "all"})) == %{"tools" => ["is invalid"]}
  end

  test "messages are required and stream is a boolean" do
    assert errors("anthropic", anthropic(%{"messages" => []})) == %{
             "messages" => ["can't be blank"]
           }

    assert errors("anthropic", anthropic(%{"stream" => "yes"})) == %{
             "stream" => ["must be true or false"]
           }
  end
end
