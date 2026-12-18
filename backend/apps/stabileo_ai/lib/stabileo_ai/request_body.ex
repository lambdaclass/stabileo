defmodule StabileoAi.RequestBody do
  @moduledoc """
  Checks a chat completion request before it is forwarded: a model on the list,
  an output limit under the cap, and only the fields and tool kinds the app
  uses. The request is sent on the model staff chose, whichever listed model it
  named.
  """

  alias StabileoAi.Models

  @fields ~w(model messages max_completion_tokens reasoning_effort tools tool_choice response_format stream)

  @doc "`{:ok, %{model, stream?, body}}` with the JSON to send, or a validation error."
  def prepare(%{} = params) do
    errors =
      %{}
      |> check_fields(params)
      |> check_model(params["model"])
      |> check_limit(params["max_completion_tokens"])
      |> check_messages(params["messages"])
      |> check_tools(params["tools"])
      |> check_stream(params["stream"])

    if errors == %{} do
      model = Models.active()

      {:ok,
       %{
         model: model,
         stream?: params["stream"] == true,
         body: params |> Map.put("model", model) |> Jason.encode!()
       }}
    else
      {:error, {:validation, errors}}
    end
  end

  def prepare(_params), do: {:error, {:validation, %{"body" => ["must be a JSON object"]}}}

  defp check_fields(errors, params) do
    Enum.reduce(Map.keys(params) -- @fields, errors, &Map.put(&2, &1, ["is not allowed"]))
  end

  defp check_model(errors, model) when is_binary(model) do
    if model in Models.all(), do: errors, else: Map.put(errors, "model", ["is not offered"])
  end

  defp check_model(errors, _model), do: Map.put(errors, "model", ["can't be blank"])

  defp check_limit(errors, limit) do
    max = Models.max_output_tokens()

    if is_integer(limit) and limit > 0 and limit <= max,
      do: errors,
      else: Map.put(errors, "max_completion_tokens", ["must be a whole number from 1 to #{max}"])
  end

  defp check_messages(errors, [_ | _]), do: errors
  defp check_messages(errors, _messages), do: Map.put(errors, "messages", ["can't be blank"])

  defp check_tools(errors, nil), do: errors

  defp check_tools(errors, tools) when is_list(tools) do
    if Enum.all?(tools, &match?(%{"type" => "function", "function" => %{}}, &1)),
      do: errors,
      else: Map.put(errors, "tools", ["may only define the app's own tools"])
  end

  defp check_tools(errors, _tools), do: Map.put(errors, "tools", ["is invalid"])

  defp check_stream(errors, stream) when is_boolean(stream) or is_nil(stream), do: errors
  defp check_stream(errors, _stream), do: Map.put(errors, "stream", ["must be true or false"])
end
