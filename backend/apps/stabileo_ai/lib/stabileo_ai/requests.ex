defmodule StabileoAi.Requests do
  @moduledoc """
  The life of one proxied request: accepted against the balance, then charged
  for the cost OpenRouter reported.
  """

  import Ecto.Query

  require Logger

  alias StabileoAi.{Bound, CreditPolicy, InFlight, Ledger, Pricing, RequestBody}
  alias StabileoAi.Workers.GenerationCost
  alias StabileoRepo.{AccountLock, Features, Listing, Repo}
  alias StabileoRepo.Schemas.{Account, AiLedgerEntry, AiRequest}
  alias StabileoUtils.RateLimit

  # Longer than the upstream's whole-request timeout (`Upstream.Httpc`), or a long answer still
  # streaming is closed as failed and a second request runs beside it.
  @stale_after_s 20 * 60
  @stop_wait_ms 5_000
  @per_minute 20
  @per_day 500
  @provider "openrouter"

  @doc """
  Accepts a request while the service is on, the balance is above zero and the
  account has no other request in flight. Answers the request row and the body
  to forward.

  While plans are on sale the answer is also cut to what the account can pay in the worst case
  (`StabileoAi.Bound`), less what its cut requests may still cost, and to staff's caps per request
  and per month (`per_operation_cap_credits`, `monthly_cap_credits` of the live policy). What
  cannot pay a short answer is refused, so a request never turns paid credits into a debt.
  """
  def start(%Account{id: account_id}, params, meta \\ %{}) do
    with :ok <- enabled(),
         {:ok, api_key} <- api_key(),
         :ok <- rate_limit(account_id),
         {:ok, prepared} <- RequestBody.prepare(params),
         {:ok, {request, limit}} <-
           Repo.transaction(fn -> accept(account_id, prepared, meta) end) do
      body = prepared.params |> Map.put("max_completion_tokens", limit) |> Jason.encode!()
      {:ok, %{request: request, api_key: api_key, body: body, stream?: prepared.stream?}}
    end
  end

  defp accept(account_id, prepared, meta) do
    AccountLock.share!(account_id)
    balance = Ledger.lock(account_id)
    close_stale(account_id)

    with {:ok, balance} <- Ledger.signup_grant(balance),
         :ok <- idle(account_id),
         {:ok, balance} <- Ledger.expire_due(balance),
         :ok <- funded(balance),
         {:ok, limit, bound} <- affordable(balance, prepared),
         {:ok, request} <-
           %AiRequest{}
           |> AiRequest.start_changeset(
             Map.merge(classified(meta), %{
               account_id: account_id,
               provider: @provider,
               model: prepared.model,
               bound_micros: bound
             })
           )
           |> Repo.insert() do
      {request, limit}
    else
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  defp affordable(balance, prepared) do
    if Features.billing_enabled?(),
      do: within_means(balance, prepared),
      else: {:ok, prepared.params["max_completion_tokens"], nil}
  end

  defp within_means(balance, prepared) do
    owing = unsettled(balance.account_id)
    available = balance.balance_micros - owing
    capped = Enum.min([available | caps(balance.account_id, owing)])
    markup = Features.ai_markup_percent()

    with :error <- Bound.fit(prepared.model, prepared.params, capped, markup),
         :error <- Bound.fit(prepared.model, prepared.params, available, markup) do
      {:error, :ai_insufficient_balance}
    else
      {:ok, limit, bound} when bound <= capped -> {:ok, limit, bound}
      {:ok, _limit, _bound} -> {:error, :ai_spend_cap}
    end
  end

  defp caps(account_id, owing) do
    policy = CreditPolicy.current("live")
    request = policy["per_operation_cap_credits"]
    month = policy["monthly_cap_credits"]
    credit = Pricing.token_micros()

    if(request, do: [request * credit], else: []) ++
      if(month, do: [month * credit - spent_this_month(account_id) - owing], else: [])
  end

  # What requests cut before their cost was known may still take: OpenRouter is being asked.
  defp unsettled(account_id) do
    Repo.one(
      from(r in AiRequest,
        where: r.account_id == ^account_id and r.cost_status == "pending",
        select: type(coalesce(sum(r.bound_micros), 0), :integer)
      )
    )
  end

  defp spent_this_month(account_id) do
    start = %{
      StabileoRepo.Clock.utc_now()
      | day: 1,
        hour: 0,
        minute: 0,
        second: 0,
        microsecond: {0, 6}
    }

    Repo.one(
      from(e in AiLedgerEntry,
        where:
          e.account_id == ^account_id and e.mode == "live" and e.kind == "usage" and
            e.inserted_at >= ^start,
        select: type(coalesce(-sum(e.amount_micros), 0), :integer)
      )
    )
  end

  @doc """
  Closes a request and charges it. `usage` is what `StabileoAi.Usage.result/1`
  answered, or `:none` when OpenRouter reported nothing, which costs nothing.
  """
  def finish(%AiRequest{} = request, status, usage, duration_ms) do
    {cost, counts} = usage |> reported() |> Map.pop(:cost_micros)

    attrs =
      Map.merge(counts, %{
        status: status,
        provider_cost_micros: cost,
        charged_micros: Pricing.charge(cost, Features.ai_markup_percent()),
        cost_status: if(match?({:ok, _}, usage), do: "reported"),
        duration_ms: duration_ms,
        finished_at: DateTime.utc_now()
      })

    Repo.transaction(fn ->
      still_there!(request)
      balance = Ledger.lock(request.account_id)

      with {:ok, request} <- request |> AiRequest.finish_changeset(attrs) |> Repo.update(),
           {:ok, _entry} <- charge(balance, request),
           {:ok, _balance} <- expire_after(request) do
        request
      else
        {:error, reason} -> Repo.rollback(reason)
      end
    end)
  end

  @doc """
  Keeps the generation id the stream named, as soon as it names it, so an answer cut later can
  still be charged.
  """
  def note_generation(%AiRequest{id: id}, generation_id) when is_binary(generation_id) do
    Repo.update_all(
      from(r in AiRequest, where: r.id == ^id and is_nil(r.provider_request_id)),
      set: [provider_request_id: generation_id]
    )

    :ok
  end

  @doc """
  Closes a request whose answer ended without its cost: cut by the upstream's timeout, by the
  caller hanging up or by a broken stream. With the generation id its cost is asked of OpenRouter
  and charged when it comes (`StabileoAi.Workers.GenerationCost`); without one it is closed as
  `missing`, uncharged, and logged.
  """
  def finish_cut(%AiRequest{} = request, status, generation_id, duration_ms) do
    attrs = %{
      status: status,
      provider_request_id: generation_id,
      cost_status: if(generation_id, do: "pending", else: "missing"),
      duration_ms: duration_ms,
      finished_at: DateTime.utc_now()
    }

    Repo.transaction(fn ->
      still_there!(request)

      case request |> AiRequest.finish_changeset(attrs) |> Repo.update() do
        {:ok, request} ->
          ask_cut_cost(request, generation_id)
          request

        {:error, reason} ->
          Repo.rollback(reason)
      end
    end)
  end

  # The account may have been erased, with its requests, while the answer was streaming.
  defp still_there!(%AiRequest{id: id, account_id: account_id}) do
    AccountLock.share(account_id)
    if Repo.get(AiRequest, id) == nil, do: Repo.rollback(:request_erased)
  end

  defp ask_cut_cost(request, nil),
    do: Logger.warning("AI request #{request.id} cut without a generation id: cost missing")

  defp ask_cut_cost(request, _generation_id), do: {:ok, _job} = GenerationCost.enqueue(request.id)

  @doc "The generation of a request still waiting for its cost, or nil."
  def pending_generation(id) do
    Repo.one(
      from(r in AiRequest,
        where: r.id == ^id and r.cost_status == "pending",
        select: r.provider_request_id
      )
    )
  end

  @doc """
  Charges a cut request the cost OpenRouter reported for its generation, plus the markup. Only a
  request still pending is charged, under the account's lock, and the ledger keeps one usage entry
  per request, so a generation is never charged twice.
  """
  def charge_generation(id, report) do
    Repo.transaction(fn ->
      request = Repo.get(AiRequest, id) || Repo.rollback(:request_erased)
      still_there!(request)
      balance = Ledger.lock(request.account_id)
      request = Repo.one!(from(r in AiRequest, where: r.id == ^id, lock: "FOR UPDATE"))

      case charge_pending(balance, request, report) do
        {:ok, request} -> request
        {:error, reason} -> Repo.rollback(reason)
      end
    end)
  end

  defp charge_pending(balance, %AiRequest{cost_status: "pending"} = request, report) do
    {cost, counts} = Map.pop(report, :cost_micros)

    attrs =
      Map.merge(counts, %{
        cost_status: "fetched",
        provider_cost_micros: cost,
        charged_micros: Pricing.charge(cost, Features.ai_markup_percent())
      })

    with {:ok, request} <- request |> AiRequest.cost_changeset(attrs) |> Repo.update(),
         {:ok, _entry} <- charge(balance, request),
         {:ok, _balance} <- expire_after(request) do
      {:ok, request}
    end
  end

  defp charge_pending(_balance, request, _report), do: {:ok, request}

  defp expire_after(%AiRequest{account_id: account_id}),
    do: account_id |> Ledger.lock() |> Ledger.expire_due()

  @doc """
  What the browser says the request is for, kept only when it is one of the known operations and
  ids: never the prompt, never the model on the canvas.
  """
  def classified(meta) do
    %{
      operation:
        if(meta[:operation] in AiRequest.operations(), do: meta[:operation], else: "other"),
      work_session_id:
        if(is_binary(meta[:session]) and meta[:session] =~ ~r/^[A-Za-z0-9_-]{8,64}$/,
          do: meta[:session]
        ),
      attempt:
        case Integer.parse(to_string(meta[:attempt] || "0")) do
          {n, ""} when n in 0..99 -> n
          _ -> 0
        end
    }
  end

  @doc "Marks a request whose cost OpenRouter never reported: left uncharged for staff to decide."
  def cost_missing(id) do
    {_count, rows} =
      Repo.update_all(
        from(r in AiRequest, where: r.id == ^id and r.cost_status == "pending", select: r),
        set: [cost_status: "missing"]
      )

    {:ok, List.first(rows) || Repo.get(AiRequest, id)}
  end

  defp charge(_balance, %AiRequest{charged_micros: 0}), do: {:ok, nil}

  defp charge(balance, %AiRequest{} = request) do
    with {:ok, entry, _balance} <-
           Ledger.post(balance, "usage", -request.charged_micros, %{ai_request_id: request.id}) do
      {:ok, entry}
    end
  end

  defp reported({:ok, usage}), do: usage

  defp reported(:none) do
    %{
      cost_micros: 0,
      input_tokens: 0,
      cached_input_tokens: 0,
      cache_write_tokens: 0,
      output_tokens: 0
    }
  end

  def list(account_id, params) do
    from(r in AiRequest, where: r.account_id == ^account_id)
    |> Listing.paginate(params, [:inserted_at], :inserted_at, default_dir: :desc)
  end

  @doc "Per day, provider and model, newest day first, over the last `days` days."
  def summary(days \\ 30) do
    since = DateTime.utc_now() |> DateTime.add(-days * 86_400)

    Repo.all(
      from(r in AiRequest,
        where: r.inserted_at >= ^since,
        group_by: [fragment("date(?)", r.inserted_at), r.provider, r.model],
        order_by: [desc: fragment("date(?)", r.inserted_at), asc: r.provider, asc: r.model],
        select: %{
          day: fragment("date(?)", r.inserted_at),
          provider: r.provider,
          model: r.model,
          requests: count(r.id),
          failed: r.id |> count() |> filter(r.status == "failed"),
          input_tokens:
            type(sum(r.input_tokens + r.cached_input_tokens + r.cache_write_tokens), :integer),
          output_tokens: type(sum(r.output_tokens), :integer),
          provider_cost_micros: type(sum(r.provider_cost_micros), :integer),
          charged_micros: type(sum(r.charged_micros), :integer)
        }
      )
    )
  end

  defp enabled, do: if(StabileoAi.enabled?(), do: :ok, else: {:error, :ai_service_disabled})

  defp api_key do
    case StabileoAi.api_key() do
      nil -> {:error, :ai_provider_unavailable}
      key -> {:ok, key}
    end
  end

  defp rate_limit(account_id) do
    with :ok <- RateLimit.hit(:ai_requests_minute, account_id, @per_minute, 60_000),
         :ok <- RateLimit.hit(:ai_requests_day, account_id, @per_day, 86_400_000) do
      :ok
    else
      {:error, :rate_limited} -> {:error, :ai_rate_limited}
    end
  end

  defp funded(%{balance_micros: micros}) when micros > 0, do: :ok
  defp funded(_balance), do: {:error, :ai_insufficient_balance}

  defp idle(account_id) do
    if Repo.exists?(in_flight(account_id)), do: {:error, :ai_request_in_flight}, else: :ok
  end

  @doc """
  Lets the account go on when it asks to: its running request is stopped and closes itself, and
  one left started by a process that died is closed as cancelled, its cost asked of OpenRouter.
  A request that cannot stop yet keeps the account's one place. Answers how many were closed.
  """
  def release(account_id, wait_ms \\ @stop_wait_ms) do
    before = started_ids(account_id)
    InFlight.stop(account_id, wait_ms)

    Repo.transaction(fn ->
      Ledger.lock(account_id)

      unless InFlight.running?(account_id),
        do: account_id |> in_flight() |> close_left("cancelled")

      released = length(before -- started_ids(account_id))
      if released > 0, do: Logger.info("released #{released} AI request(s) on request")
      released
    end)
  end

  defp started_ids(account_id), do: Repo.all(from(r in in_flight(account_id), select: r.id))

  defp close_stale(account_id), do: account_id |> in_flight() |> stale() |> close_left("failed")

  @doc "Closes every account's requests left started, so their cost is asked even if nobody returns."
  def close_all_stale do
    Repo.transaction(fn ->
      from(r in AiRequest, where: r.status == "started") |> stale() |> close_left("failed")
    end)
  end

  defp stale(query) do
    cutoff = DateTime.utc_now() |> DateTime.add(-@stale_after_s)
    from(r in query, where: r.inserted_at < ^cutoff)
  end

  defp close_left(query, status) do
    now = DateTime.utc_now() |> DateTime.truncate(:second)

    {closed, ids} =
      Repo.update_all(from(r in query, select: {r.id, r.provider_request_id}),
        set: [status: status, finished_at: now, updated_at: now]
      )

    if closed > 0, do: Logger.warning("closed #{closed} AI request(s) left started")
    ask_cost(ids)
    closed
  end

  defp ask_cost(ids) do
    for {id, generation_id} <- ids do
      cost_status = if generation_id, do: "pending", else: "missing"

      Repo.update_all(from(r in AiRequest, where: r.id == ^id and is_nil(r.cost_status)),
        set: [cost_status: cost_status]
      )

      if generation_id, do: {:ok, _job} = GenerationCost.enqueue(id)
    end

    :ok
  end

  defp in_flight(account_id) do
    from(r in AiRequest, where: r.account_id == ^account_id and r.status == "started")
  end
end
