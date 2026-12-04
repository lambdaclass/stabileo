defmodule StabileoAi.RequestBody do
  @moduledoc """
  Checks a provider request before it is forwarded: a model on the list, an
  output limit under the cap, and only the fields and tool kinds the app uses,
  so nothing priced another way goes through. The request is sent on the model
  staff chose for the provider, whichever listed model it named.
  """

  alias StabileoAi.Models

  @fields %{
    "anthropic" =>
      ~w(model max_tokens system messages tools tool_choice thinking output_config stream),
    "openai" =>
      ~w(model messages max_completion_tokens reasoning_effort tools tool_choice parallel_tool_calls response_format stream stream_options),
    "gemini" =>
      ~w(model messages max_completion_tokens reasoning_effort tools tool_choice response_format stream stream_options)
  }
  @limit_field %{
    "anthropic" => "max_tokens",
    "openai" => "max_completion_tokens",
    "gemini" => "max_completion_tokens"
  }

  @doc "`{:ok, %{model, stream?, body}}` with the JSON to send, or a validation error."
  def prepare(provider, %{} = params) do
    errors =
      %{}
      |> check_fields(provider, params)
      |> check_model(provider, params["model"])
      |> check_limit(@limit_field[provider], params)
      |> check_messages(params["messages"])
      |> check_tools(provider, params["tools"])
      |> check_stream(params["stream"])

    if errors == %{} do
      stream? = params["stream"] == true
      model = Models.active(provider)

      {:ok,
       %{
         model: model,
         stream?: stream?,
         body:
           params |> Map.put("model", model) |> with_usage(provider, stream?) |> Jason.encode!()
       }}
    else
      {:error, {:validation, errors}}
    end
  end

  def prepare(_provider, _params),
    do: {:error, {:validation, %{"body" => ["must be a JSON object"]}}}

  defp with_usage(params, provider, true) when provider in ["openai", "gemini"],
    do: Map.put(params, "stream_options", %{"include_usage" => true})

  defp with_usage(params, _provider, _stream?), do: Map.delete(params, "stream_options")

  defp check_fields(errors, provider, params) do
    case Map.keys(params) -- @fields[provider] do
      [] -> errors
      unknown -> Enum.reduce(unknown, errors, &Map.put(&2, &1, ["is not allowed"]))
    end
  end

  defp check_model(errors, provider, model) when is_binary(model) do
    case Models.prices(provider, model) do
      {:ok, _prices} -> errors
      :error -> Map.put(errors, "model", ["is not offered"])
    end
  end

  defp check_model(errors, _provider, _model), do: Map.put(errors, "model", ["can't be blank"])

  defp check_limit(errors, field, params) do
    max = Models.max_output_tokens()

    case params[field] do
      n when is_integer(n) and n > 0 and n <= max -> errors
      _ -> Map.put(errors, field, ["must be a whole number from 1 to #{max}"])
    end
  end

  defp check_messages(errors, [_ | _]), do: errors
  defp check_messages(errors, _messages), do: Map.put(errors, "messages", ["can't be blank"])

  defp check_tools(errors, _provider, nil), do: errors

  defp check_tools(errors, provider, tools) when is_list(tools) do
    if Enum.all?(tools, &client_tool?(provider, &1)),
      do: errors,
      else: Map.put(errors, "tools", ["may only define the app's own tools"])
  end

  defp check_tools(errors, _provider, _tools), do: Map.put(errors, "tools", ["is invalid"])

  defp client_tool?("anthropic", %{"name" => name, "input_schema" => %{}} = tool)
       when is_binary(name),
       do: Map.get(tool, "type", "custom") == "custom"

  defp client_tool?(provider, %{"type" => "function", "function" => %{}})
       when provider in ["openai", "gemini"],
       do: true

  defp client_tool?(_provider, _tool), do: false

  defp check_stream(errors, stream) when is_boolean(stream) or is_nil(stream), do: errors
  defp check_stream(errors, _stream), do: Map.put(errors, "stream", ["must be true or false"])
end
