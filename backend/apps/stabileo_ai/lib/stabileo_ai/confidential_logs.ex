defmodule StabileoAi.ConfidentialLogs do
  @moduledoc """
  Keeps the contents of AI requests out of the logs when one crashes.

  A crash report names the function that failed with its arguments, and for an
  AI request those are the conversation and the model. `mark/0` flags the
  process handling one; the filter then replaces any error it logs, other than
  the service's own messages, with the exception's name and where it was
  raised.
  """

  @filter_id :stabileo_ai_confidential
  @levels [:error, :critical, :alert, :emergency]

  def install do
    case :logger.add_primary_filter(@filter_id, {&__MODULE__.filter/2, []}) do
      :ok -> :ok
      {:error, {:already_exist, @filter_id}} -> :ok
    end
  end

  def mark, do: :logger.update_process_metadata(%{confidential_request: true})

  @doc "Clears the flag: a keep-alive connection serves its next request in the same process."
  def unmark, do: :logger.update_process_metadata(%{confidential_request: false})

  @doc false
  def filter(%{level: level, meta: %{confidential_request: true} = meta} = event, _extra)
      when level in @levels do
    if own_message?(meta) do
      event
    else
      %{event | msg: {:string, summary(meta)}, meta: Map.drop(meta, [:crash_reason, :conn])}
    end
  end

  def filter(event, _extra), do: event

  defp own_message?(%{mfa: {module, _function, _arity}}),
    do: module |> Atom.to_string() |> String.starts_with?("Elixir.StabileoAi.")

  defp own_message?(_meta), do: false

  defp summary(%{crash_reason: {reason, stacktrace}}) when is_list(stacktrace),
    do: "AI request crashed: #{name(reason)}#{raised_at(stacktrace)} (details withheld)"

  defp summary(_meta), do: "AI request failed (details withheld)"

  defp name(%{__exception__: true, __struct__: module}), do: inspect(module)
  defp name({%{__exception__: true, __struct__: module}, _stack}), do: inspect(module)
  defp name(reason) when is_atom(reason), do: inspect(reason)
  defp name({reason, _detail}) when is_atom(reason), do: inspect(reason)
  defp name(_reason), do: "an error"

  defp raised_at([{module, function, arity_or_args, location} | _]) do
    arity = if is_list(arity_or_args), do: length(arity_or_args), else: arity_or_args
    line = if location[:line], do: ":#{location[:line]}", else: ""
    " in #{inspect(module)}.#{function}/#{arity}#{line}"
  end

  defp raised_at(_stacktrace), do: ""
end
