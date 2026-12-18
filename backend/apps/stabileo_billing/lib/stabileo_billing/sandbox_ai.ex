defmodule StabileoBilling.SandboxAi do
  @moduledoc """
  The sandbox's AI route: the server side of spending control, run against
  `StabileoBilling.SandboxAi.Provider` and never against a real provider. It exists only in `test`
  mode, so test credits pay for simulated answers and nothing else; the real proxy
  (`StabileoAi.Controllers.ProxyController`) reads `live` balances only and is not changed.

  A step names its hold and a step key. It runs only when:

  - the hold is the signed-in account's own, in `test` mode, open and in time;
  - the request's operation is one the hold's operation covers, its model is the hold's model and
    a plan reading carries no more sheets, over all its steps, than the hold was priced for;
  - its worst case fits what the hold has left and what the account has after its other holds
    (the answer's length is cut to fit, as a real metered proxy would).

  What the step costs is measured here from the simulated usage and charged to the hold. The same
  step key with the same request answers the first result without charging it again; with another
  request it is refused.
  """

  alias StabileoAi.Holds
  alias StabileoBilling.{Estimates, Spend}
  alias StabileoBilling.SandboxAi.Provider
  alias StabileoRepo.Clock
  alias StabileoRepo.Schemas.Account

  @steps %{
    "chat" => {1, "chat"},
    "conversation" => {4, "chat"},
    "edit_model" => {2, "edit_model"},
    "build_model" => {3, "build_building"},
    "engineering_review" => {2, "engineering_review"},
    "read_plan" => {:sheets, "read_pdf"}
  }

  @doc """
  Runs one step of a held operation. `meta`: `hold_id`, `step_key`, `operation` (the request's,
  as the AI service names it) and `fail` to simulate a provider failure. Answers the response,
  what it cost and whether it was a replay.
  """
  def step(%Account{} = account, meta, body) when is_map(body) do
    with {:ok, mode} <- Spend.writable(),
         {:ok, step_key} <- step_key(meta[:step_key]),
         {:ok, operation} <- request_operation(meta[:operation]) do
      Spend.on_hold(
        account,
        mode,
        meta[:hold_id],
        &checked_run(&1, &2, step_key, operation, body, meta[:fail] == true)
      )
    end
  end

  defp checked_run(balance, hold, step_key, operation, body, fail?) do
    with :ok <- replay_or_covers(hold, step_key, operation, body),
         do: run(balance, hold, step_key, operation, body, fail?)
  end

  defp run(balance, hold, step_key, operation, body, fail?) do
    digest = digest(operation, body)
    left = min(hold.reserved_micros - hold.consumed_micros, rights(balance, hold))

    with {:ok, max_output, bound} <- fit(hold, body, left),
         {:ok, began, hold} <- Holds.begin_step(balance, hold, step_key, digest, bound) do
      case began do
        {:replay, event} ->
          {:ok, replayed(hold, body, digest, event)}

        :new when fail? ->
          {:ok, _hold} = Holds.step_failed(hold, step_key, digest, "simulated_provider_failure")
          {:ok, %{failed: true, hold: hold}}

        :new ->
          charge(balance, hold, step_key, digest, body, max_output)
      end
    end
  end

  defp fit(hold, body, left) when left > 0, do: Provider.fit(hold.model, body, left)
  defp fit(_hold, _body, _left), do: {:error, :insufficient_credits}

  defp rights(balance, hold), do: balance.balance_micros - Holds.held(balance, hold.id)

  defp charge(balance, hold, step_key, digest, body, max_output) do
    result = Provider.complete(hold.model, body, digest, max_output)

    detail = %{
      input_tokens: result.input_tokens,
      output_tokens: result.output_tokens,
      max_output_tokens: max_output,
      images: Provider.images(body),
      model: hold.model
    }

    with {:ok, hold} <-
           Holds.charge_step(balance, hold, step_key, digest, result.charged_micros, detail) do
      {:ok,
       %{
         hold: hold,
         replayed: false,
         failed: false,
         charged_micros: result.charged_micros,
         response: response(hold.model, digest, result)
       }}
    end
  end

  defp replayed(hold, body, digest, event) do
    result = Provider.complete(hold.model, body, digest, event.detail["max_output_tokens"])

    %{
      hold: hold,
      replayed: true,
      failed: false,
      charged_micros: event.micros,
      response: response(hold.model, digest, result)
    }
  end

  # A step already charged is judged by its digest alone (operation, model and body): checking it
  # again would count its own sheets twice.
  defp replay_or_covers(hold, step_key, operation, body) do
    if Holds.charged(hold, step_key), do: :ok, else: covers(hold, operation, body)
  end

  defp covers(hold, operation, body) do
    cond do
      operation not in Estimates.requests(hold.operation) ->
        {:error, {:reservation_mismatch, %{field: "operation", held: hold.operation}}}

      body["model"] != hold.model ->
        {:error, {:reservation_mismatch, %{field: "model", held: hold.model}}}

      sheets_used(hold) + Provider.images(body) > (hold.sheets || 0) ->
        {:error, {:reservation_mismatch, %{field: "sheets", held: hold.sheets || 0}}}

      true ->
        :ok
    end
  end

  defp sheets_used(hold) do
    hold
    |> Holds.events()
    |> Enum.filter(&(&1.kind == "consumed"))
    |> Enum.map(&(&1.detail["images"] || 0))
    |> Enum.sum()
  end

  @doc """
  Runs a held operation from start to end on the simulated provider, as the sandbox's demonstration
  of what the AI service will do: one step per call the operation makes (one per sheet for a plan
  reading), then closes the hold as completed. Step keys come from the hold, so running it again
  charges nothing new.
  """
  def simulate(%Account{} = account, hold_id) do
    with {:ok, %{hold: hold}} <- Spend.hold(account, hold_id),
         {:ok, steps, operation} <- plan(hold) do
      results =
        for n <- 1..steps do
          body = step_body(hold, n)
          meta = %{hold_id: hold.id, step_key: "#{hold.id}:sim:#{n}", operation: operation}
          step(account, meta, body)
        end

      finish(account, hold, results)
    end
  end

  defp finish(account, hold, results) do
    case Enum.find(results, &match?({:error, _}, &1)) do
      nil ->
        with {:ok, hold} <- Spend.close(account, hold.id, "completed"),
             do: {:ok, %{hold: hold, steps: Enum.map(results, &step_summary/1)}}

      {:error, reason} ->
        {:ok, _hold} = Spend.close(account, hold.id, "failed")
        {:error, reason}
    end
  end

  defp plan(hold) do
    case @steps[hold.operation] do
      {:sheets, op} -> {:ok, hold.sheets || 1, op}
      {n, op} -> {:ok, n, op}
      nil -> {:error, :not_found}
    end
  end

  defp step_body(hold, n) do
    content =
      if hold.operation == "read_plan",
        do: [
          %{"type" => "text", "text" => "Hoja #{n}"},
          %{"type" => "image_url", "image_url" => %{"url" => "data:image/png;base64,AAAA"}}
        ],
        else: "Paso #{n} de una operación simulada (#{hold.operation})."

    %{
      "model" => hold.model,
      "messages" => [%{"role" => "user", "content" => content}],
      "max_completion_tokens" => 1_024
    }
  end

  defp step_summary({:ok, r}), do: %{charged_micros: r.charged_micros, replayed: r.replayed}

  defp response(model, digest, result) do
    %{
      "id" => "sandbox-" <> String.slice(digest, 0, 24),
      "object" => "chat.completion",
      "created" => DateTime.to_unix(Clock.utc_now()),
      "model" => model,
      "choices" => [
        %{
          "index" => 0,
          "message" => %{"role" => "assistant", "content" => result.content},
          "finish_reason" => "stop"
        }
      ],
      "usage" => %{
        "prompt_tokens" => result.input_tokens,
        "completion_tokens" => result.output_tokens,
        "total_tokens" => result.input_tokens + result.output_tokens
      }
    }
  end

  defp digest(operation, body),
    do:
      :crypto.hash(:sha256, operation <> "\n" <> Jason.encode!(body))
      |> Base.encode16(case: :lower)

  defp step_key(k) when is_binary(k) and byte_size(k) in 8..120, do: {:ok, k}

  defp step_key(_),
    do: {:error, {:validation, %{"x-stabileo-ai-step" => ["must be 8 to 120 characters"]}}}

  defp request_operation(op) when is_binary(op) and op != "", do: {:ok, op}

  defp request_operation(_),
    do: {:error, {:validation, %{"x-stabileo-ai-operation" => ["is required"]}}}
end
