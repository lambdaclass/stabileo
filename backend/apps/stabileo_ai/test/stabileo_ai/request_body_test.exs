defmodule StabileoAi.RequestBodyTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoAi.RequestBody
  alias StabileoRepo.Features

  defp chat(overrides \\ %{}) do
    Map.merge(
      %{
        "model" => "anthropic/claude-opus-5.5",
        "max_completion_tokens" => 8_000,
        "reasoning_effort" => "high",
        "messages" => [%{"role" => "user", "content" => "A two-bay frame"}]
      },
      overrides
    )
  end

  defp errors(params) do
    assert {:error, {:validation, errors}} = RequestBody.prepare(params)
    errors
  end

  test "a request the app sends goes through unchanged" do
    params =
      chat(%{
        "tools" => [
          %{
            "type" => "function",
            "function" => %{"name" => "create_model", "parameters" => %{"type" => "object"}}
          }
        ],
        "tool_choice" => "auto",
        "response_format" => %{"type" => "json_schema", "json_schema" => %{"name" => "review"}},
        "stream" => true
      })

    assert {:ok, prepared} = RequestBody.prepare(params)
    assert prepared.model == "anthropic/claude-opus-5.5"
    assert prepared.stream? == true
    assert Jason.decode!(prepared.body) == params
  end

  test "a whole answer is not a stream" do
    assert {:ok, prepared} = RequestBody.prepare(chat())
    assert prepared.stream? == false
  end

  test "the request is sent on the model staff chose, whichever listed model it named" do
    {:ok, _} = Features.set_ai_model("anthropic/claude-sonnet-5.5")

    assert {:ok, prepared} = RequestBody.prepare(chat(%{"model" => "openai/gpt-6-astra"}))
    assert prepared.model == "anthropic/claude-sonnet-5.5"
    assert Jason.decode!(prepared.body)["model"] == "anthropic/claude-sonnet-5.5"
  end

  test "a model off the list is refused" do
    assert errors(chat(%{"model" => "anthropic/claude-fable-5.2"})) == %{
             "model" => ["is not offered"]
           }

    assert errors(chat(%{"model" => "claude-opus-5-5"})) == %{"model" => ["is not offered"]}
    assert errors(Map.delete(chat(), "model")) == %{"model" => ["can't be blank"]}
  end

  test "the output limit is required and capped" do
    message = %{"max_completion_tokens" => ["must be a whole number from 1 to 64000"]}

    assert errors(chat(%{"max_completion_tokens" => 64_001})) == message
    assert errors(chat(%{"max_completion_tokens" => "many"})) == message
    assert errors(Map.delete(chat(), "max_completion_tokens")) == message
    assert {:ok, _prepared} = RequestBody.prepare(chat(%{"max_completion_tokens" => 64_000}))
  end

  test "a field the app does not send is refused" do
    assert errors(chat(%{"n" => 4, "provider" => %{"order" => ["x"]}, "plugins" => []})) ==
             %{
               "n" => ["is not allowed"],
               "provider" => ["is not allowed"],
               "plugins" => ["is not allowed"]
             }

    assert errors(chat(%{"max_tokens" => 10})) == %{"max_tokens" => ["is not allowed"]}
  end

  test "tools that are not the app's own functions are refused" do
    message = %{"tools" => ["may only define the app's own tools"]}

    assert errors(chat(%{"tools" => [%{"type" => "web_search"}]})) == message
    assert errors(chat(%{"tools" => [%{"type" => "function"}]})) == message
    assert errors(chat(%{"tools" => "all"})) == %{"tools" => ["is invalid"]}
  end

  test "messages are required, stream is a boolean and the body is an object" do
    assert errors(chat(%{"messages" => []})) == %{"messages" => ["can't be blank"]}
    assert errors(chat(%{"stream" => "yes"})) == %{"stream" => ["must be true or false"]}

    assert RequestBody.prepare([]) ==
             {:error, {:validation, %{"body" => ["must be a JSON object"]}}}
  end
end
