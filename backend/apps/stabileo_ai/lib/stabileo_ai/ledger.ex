defmodule StabileoAi.Ledger do
  @moduledoc """
  An account's AI credits and the append-only entries that explain them.

  Every change locks the account's `ai_balances` row for its mode, writes one entry carrying the
  balance it leaves, moves the credit lots it touches and updates the row, in one transaction.
  `live` credits pay for requests to the real provider; `test` credits come only from sandbox or
  simulated payments and nothing in the proxy reads them.

  The row's balance is the sum of the open lots' remaining credits while it is above zero; below
  zero every lot is empty and the balance is what the account owes, paid back first by the next
  grant. A balance that existed before lots did is given one `legacy` lot the first time it is locked.
  """

  import Ecto.Query, except: [lock: 2]

  require Logger

  alias StabileoAi.CreditPolicy
  alias StabileoAuth.AdminAudit
  alias StabileoRepo.{AccountLock, Features, Listing, Repo}

  alias StabileoRepo.Schemas.{
    Account,
    AiBalance,
    AiCreditAllocation,
    AiCreditLot,
    AiLedgerEntry,
    AiRequest,
    AiScheduledGrant
  }

  @modes ~w(live test)
  @origin_of_kind %{
    "signup_grant" => "welcome",
    "admin_grant" => "admin",
    "purchase" => "purchase",
    "subscription_grant" => "subscription",
    "promo_grant" => "promo",
    "compensation" => "compensation"
  }
  @admin_origins %{
    "admin" => "admin_grant",
    "promo" => "promo_grant",
    "compensation" => "compensation"
  }

  def modes, do: @modes

  def balance(account_id, mode \\ "live") do
    Repo.one(
      from(b in AiBalance,
        where: b.account_id == ^account_id and b.mode == ^mode,
        select: b.balance_micros
      )
    ) || 0
  end

  def list(account_id, params, mode \\ "live") do
    from(e in AiLedgerEntry, where: e.account_id == ^account_id and e.mode == ^mode)
    |> Listing.paginate(params, [:inserted_at], :inserted_at, default_dir: :desc)
  end

  @doc """
  Call inside a transaction. Creates the row at zero when the account has none in this mode.
  The insert names no conflict target: between the two migration phases both unique indexes on
  `ai_balances` exist, and a race on the old one must be ignored too, not raised. Locks the account
  first, as an erasure does; whoever gives credits checks `AccountLock.share!/1` before.
  """
  def lock(account_id, mode \\ "live") when mode in @modes do
    if mode == "test" and not test_balances_ready?(),
      do:
        raise(
          ArgumentError,
          "test credits need the second credit migration (phase B); live balances are not affected"
        )

    AccountLock.share(account_id)

    Repo.insert_all(
      AiBalance,
      [
        %{
          account_id: account_id,
          mode: mode,
          balance_micros: 0,
          inserted_at: now(),
          updated_at: now()
        }
      ],
      on_conflict: :nothing
    )

    balance =
      Repo.one(
        from(b in AiBalance,
          where: b.account_id == ^account_id and b.mode == ^mode,
          lock: "FOR UPDATE"
        )
      ) ||
        raise(
          ArgumentError,
          "no #{mode} balance can be opened before the second credit migration (phase B)"
        )

    tap(balance, &sync_legacy/1)
  end

  @doc "When `mode`'s credits were last wiped by a migration rollback, or nil."
  def reset_at(mode) do
    Repo.one(
      from(r in StabileoRepo.Schemas.AiModeReset,
        where: r.mode == ^mode,
        select: max(r.reset_at)
      )
    )
  end

  @doc """
  Whether test balances may exist: only once phase B dropped the account-only unique index on
  `ai_balances`. Before that a test row could take the account's only slot and keep its real
  balance from ever opening, so test mode is refused outright, whatever rows the account has.
  """
  def test_balances_ready? do
    %{rows: [[missing]]} =
      Repo.query!("SELECT to_regclass('ai_balances_account_id_index') IS NULL")

    missing
  end

  defp sync_legacy(%AiBalance{balance_micros: micros} = balance) when micros > 0 do
    open = open_total(balance)

    cond do
      micros > open ->
        %AiCreditLot{}
        |> AiCreditLot.changeset(%{
          account_id: balance.account_id,
          mode: balance.mode,
          origin: "legacy",
          granted_micros: micros - open,
          remaining_micros: micros - open
        })
        |> Repo.insert!()

      micros < open ->
        Logger.error(
          "AI credits of account #{balance.account_id} (#{balance.mode}): lots hold #{open}, balance #{micros}"
        )

      true ->
        :ok
    end
  end

  defp sync_legacy(_balance), do: :ok

  defp open_total(%AiBalance{account_id: account_id, mode: mode}) do
    Repo.one(
      from(l in AiCreditLot,
        where: l.account_id == ^account_id and l.mode == ^mode and l.remaining_micros > 0,
        select: coalesce(sum(l.remaining_micros), 0)
      )
    )
    |> to_integer()
  end

  @doc """
  Call inside a transaction, with the row from `lock/2`. A positive amount opens a lot (`:lot` in
  `attrs` names its `origin`, `expires_at` and `source_type`/`source_id`); a negative one is taken
  from the open lots in the policy's order, from `:from_lot_id` first when given.
  """
  def post(%AiBalance{} = balance, kind, amount_micros, attrs \\ %{}) do
    {lot_attrs, attrs} = Map.pop(attrs, :lot, %{})
    {from_lot_id, attrs} = Map.pop(attrs, :from_lot_id)
    after_micros = balance.balance_micros + amount_micros

    entry =
      attrs
      |> Map.merge(%{
        account_id: balance.account_id,
        mode: balance.mode,
        kind: kind,
        amount_micros: amount_micros,
        balance_after_micros: after_micros
      })
      |> then(&AiLedgerEntry.changeset(%AiLedgerEntry{}, &1))
      |> Ecto.Changeset.put_change(:inserted_at, StabileoRepo.Clock.utc_now())

    with {:ok, entry} <- Repo.insert(entry),
         {:ok, _lots} <- move_lots(balance, entry, lot_attrs, from_lot_id),
         {:ok, balance} <-
           balance |> Ecto.Changeset.change(balance_micros: after_micros) |> Repo.update() do
      {:ok, entry, balance}
    end
  end

  defp move_lots(balance, %AiLedgerEntry{amount_micros: amount} = entry, lot_attrs, _from)
       when amount > 0 do
    remaining = max(0, min(amount, entry.balance_after_micros))

    with {:ok, lot} <-
           %AiCreditLot{}
           |> AiCreditLot.changeset(%{
             account_id: balance.account_id,
             mode: balance.mode,
             origin: lot_attrs[:origin] || Map.get(@origin_of_kind, entry.kind, "admin"),
             granted_micros: amount,
             remaining_micros: remaining,
             expires_at: lot_attrs[:expires_at],
             source_type: lot_attrs[:source_type],
             source_id: lot_attrs[:source_id],
             ledger_entry_id: entry.id
           })
           |> Repo.insert() do
      if remaining > 0, do: allocate(entry, lot, remaining)
      {:ok, [lot]}
    end
  end

  defp move_lots(balance, %AiLedgerEntry{amount_micros: amount} = entry, _lot_attrs, from_lot_id) do
    lots = open_lots(balance, from_lot_id)

    {taken, _left} =
      Enum.reduce_while(lots, {[], -amount}, fn
        _lot, {taken, 0} ->
          {:halt, {taken, 0}}

        lot, {taken, left} ->
          take = min(lot.remaining_micros, left)
          {:cont, {[{lot, take} | taken], left - take}}
      end)

    Enum.each(taken, fn {lot, take} ->
      lot
      |> Ecto.Changeset.change(remaining_micros: lot.remaining_micros - take)
      |> Repo.update!()

      allocate(entry, lot, -take)
    end)

    {:ok, Enum.map(taken, &elem(&1, 0))}
  end

  defp allocate(entry, lot, amount) do
    %AiCreditAllocation{}
    |> AiCreditAllocation.changeset(%{
      account_id: entry.account_id,
      ledger_entry_id: entry.id,
      lot_id: lot.id,
      amount_micros: amount
    })
    |> Repo.insert!()
  end

  @doc "The account's lots that still hold credits, in the order they are spent."
  def open_lots(%AiBalance{account_id: account_id, mode: mode}, first_id \\ nil) do
    lots =
      Repo.all(
        from(l in AiCreditLot,
          where: l.account_id == ^account_id and l.mode == ^mode and l.remaining_micros > 0
        )
      )

    {first, rest} = Enum.split_with(lots, &(&1.id == first_id))
    first ++ CreditPolicy.spending_order(rest, mode)
  end

  @doc """
  Call inside a transaction, with the row from `lock/2`. Empties the lots whose time ran out, one
  `expiry` entry each. A lot that ran out while a request started before then is still streaming
  is left for that request to be paid from; the request's charge expires it afterwards.
  """
  def expire_due(%AiBalance{} = balance, now \\ StabileoRepo.Clock.utc_now()) do
    with {:ok, balance} <- activate_due(balance, now), do: expire_lots(balance, now)
  end

  defp expire_lots(balance, now) do
    cutoff =
      case oldest_in_flight(balance) do
        nil -> now
        started -> Enum.min([now, started], DateTime)
      end

    due =
      Repo.all(
        from(l in AiCreditLot,
          where:
            l.account_id == ^balance.account_id and l.mode == ^balance.mode and
              l.remaining_micros > 0 and not is_nil(l.expires_at) and l.expires_at <= ^cutoff,
          order_by: [asc: l.expires_at, asc: l.inserted_at]
        )
      )

    Enum.reduce_while(due, {:ok, balance}, fn lot, {:ok, balance} ->
      attrs = %{source: "lot", external_id: lot.id, from_lot_id: lot.id}

      case post(balance, "expiry", -lot.remaining_micros, attrs) do
        {:ok, _entry, balance} -> {:cont, {:ok, balance}}
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
  end

  defp oldest_in_flight(%AiBalance{mode: "live", account_id: account_id}) do
    Repo.one(
      from(r in AiRequest,
        where: r.account_id == ^account_id and r.status == "started",
        select: min(r.inserted_at)
      )
    )
  end

  defp oldest_in_flight(_balance), do: nil

  @doc "Accounts holding a lot whose time ran out, or a grant whose time came: what the expiry job sweeps."
  def due_accounts(now \\ StabileoRepo.Clock.utc_now(), limit \\ 500) do
    expiring =
      Repo.all(
        from(l in AiCreditLot,
          where: l.remaining_micros > 0 and not is_nil(l.expires_at) and l.expires_at <= ^now,
          distinct: true,
          select: {l.account_id, l.mode},
          limit: ^limit
        )
      )

    starting =
      Repo.all(
        from(g in AiScheduledGrant,
          where: g.status == "scheduled" and g.starts_at <= ^now,
          distinct: true,
          select: {g.account_id, g.mode},
          limit: ^limit
        )
      )

    Enum.uniq(expiring ++ starting)
  end

  @doc """
  Call inside a transaction, with the row from `lock/2`. Grants `amount_micros` from `starts_at`:
  posted now when that moment has come, otherwise kept as an `AiScheduledGrant` that is neither in
  the balance nor spendable until then. `attrs` are `post/4`'s, with `:lot` required. Answers
  `{:ok, :posted | :scheduled, balance}`, or `{:ok, :exists, balance}` when that lot source was
  already granted or annulled, in which case nothing was created.
  """
  def grant_from(%AiBalance{} = balance, kind, amount_micros, %DateTime{} = starts_at, attrs) do
    if DateTime.compare(starts_at, StabileoRepo.Clock.utc_now()) == :gt do
      schedule(balance, kind, amount_micros, starts_at, attrs)
    else
      with {:ok, _entry, balance} <- post(balance, kind, amount_micros, attrs),
           do: {:ok, :posted, balance}
    end
  end

  defp schedule(balance, kind, amount_micros, starts_at, %{lot: lot} = attrs) do
    %AiScheduledGrant{}
    |> AiScheduledGrant.changeset(%{
      account_id: balance.account_id,
      mode: balance.mode,
      kind: kind,
      amount_micros: amount_micros,
      starts_at: starts_at,
      lot_origin: lot[:origin] || Map.get(@origin_of_kind, kind, "admin"),
      lot_expires_at: lot[:expires_at],
      lot_source_type: lot[:source_type],
      lot_source_id: lot[:source_id],
      source: attrs[:source],
      external_id: attrs[:external_id],
      note: attrs[:note]
    })
    |> Repo.insert(
      on_conflict: :nothing,
      conflict_target: [:mode, :lot_source_type, :lot_source_id]
    )
    |> case do
      {:ok, grant} -> {:ok, if(inserted?(grant), do: :scheduled, else: :exists), balance}
      error -> error
    end
  end

  defp inserted?(%AiScheduledGrant{id: id}) when is_binary(id),
    do: Repo.exists?(from(g in AiScheduledGrant, where: g.id == ^id))

  defp inserted?(_grant), do: false

  defp activate_due(balance, now) do
    due =
      Repo.all(
        from(g in AiScheduledGrant,
          where:
            g.account_id == ^balance.account_id and g.mode == ^balance.mode and
              g.status == "scheduled" and g.starts_at <= ^now,
          order_by: [asc: g.starts_at, asc: g.inserted_at],
          lock: "FOR UPDATE"
        )
      )

    Enum.reduce_while(due, {:ok, balance}, fn grant, {:ok, balance} ->
      case activate(balance, grant) do
        {:ok, balance} -> {:cont, {:ok, balance}}
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
  end

  defp activate(balance, %AiScheduledGrant{lot_expires_at: ends, starts_at: starts} = grant)
       when not is_nil(ends) do
    if DateTime.compare(ends, starts) == :gt,
      do: post_scheduled(balance, grant),
      else: close_one(grant, "ended_before_start") |> then(fn _ -> {:ok, balance} end)
  end

  defp activate(balance, grant), do: post_scheduled(balance, grant)

  defp post_scheduled(balance, grant) do
    attrs = %{
      source: grant.source,
      external_id: grant.external_id,
      note: grant.note,
      lot: %{
        origin: grant.lot_origin,
        expires_at: grant.lot_expires_at,
        source_type: grant.lot_source_type,
        source_id: grant.lot_source_id
      }
    }

    with {:ok, entry, balance} <- post(balance, grant.kind, grant.amount_micros, attrs) do
      grant
      |> Ecto.Changeset.change(status: "activated", ledger_entry_id: entry.id)
      |> Repo.update!()

      {:ok, balance}
    end
  end

  @doc "The grant still waiting for its start that a source made, or nil."
  def scheduled_for(mode, source_type, source_id) do
    Repo.get_by(AiScheduledGrant,
      mode: mode,
      lot_source_type: source_type,
      lot_source_id: source_id,
      status: "scheduled"
    )
  end

  @doc "The waiting grant a payment made, by the ledger source and external id it will post with."
  def scheduled_by_external(mode, source, external_id) do
    Repo.one(
      from(g in AiScheduledGrant,
        where:
          g.mode == ^mode and g.source == ^source and g.external_id == ^external_id and
            g.status == "scheduled",
        limit: 1
      )
    )
  end

  @doc """
  Whether a source already granted: in force, waiting for its start, or annulled before it (a
  closed waiting grant). An annulled grant counts, so it can never be granted again.
  """
  def granted?(mode, source_type, source_id) do
    not is_nil(lot_for(mode, source_type, source_id)) or
      Repo.exists?(
        from(g in AiScheduledGrant,
          where:
            g.mode == ^mode and g.lot_source_type == ^source_type and
              g.lot_source_id == ^source_id
        )
      )
  end

  @doc "Grants of the account still waiting for their start, soonest first."
  def scheduled(%AiBalance{account_id: account_id, mode: mode}) do
    Repo.all(
      from(g in AiScheduledGrant,
        where: g.account_id == ^account_id and g.mode == ^mode and g.status == "scheduled",
        order_by: [asc: g.starts_at]
      )
    )
  end

  @doc "Closes waiting grants without posting them; `reason` is kept on each."
  def close_scheduled(grants, reason) when is_list(grants),
    do: Enum.each(grants, &close_one(&1, reason))

  @doc "Lowers a waiting grant, closing it when nothing is left. Answers what was taken off."
  def reduce_scheduled(%AiScheduledGrant{} = grant, micros, reason) when micros > 0 do
    taken = min(micros, grant.amount_micros)

    if taken == grant.amount_micros,
      do: close_one(grant, reason),
      else:
        grant
        |> Ecto.Changeset.change(amount_micros: grant.amount_micros - taken)
        |> Repo.update!()

    taken
  end

  defp close_one(grant, reason) do
    grant
    |> Ecto.Changeset.change(
      status: "closed",
      closed_at: StabileoRepo.Clock.utc_now(),
      close_reason: reason
    )
    |> Repo.update!()
  end

  @doc "Expires one account's due lots under its lock."
  def expire_account(account_id, mode) do
    Repo.transaction(fn ->
      case account_id |> lock(mode) |> expire_due() do
        {:ok, balance} -> balance
        {:error, reason} -> Repo.rollback(reason)
      end
    end)
  end

  @doc """
  Brings forward the end of the lots a source granted: a renewal ends the period's credits when the
  next period starts, whatever date they were given.
  """
  def end_lots(%AiBalance{} = balance, source_type, source_ids, at),
    do:
      end_open(balance, source_type, source_ids, at) +
        end_waiting(balance, source_type, source_ids, at)

  defp end_open(balance, source_type, source_ids, at) do
    {count, _} =
      from(l in AiCreditLot,
        where:
          l.account_id == ^balance.account_id and l.mode == ^balance.mode and
            l.source_type == ^source_type and l.source_id in ^source_ids and
            l.remaining_micros > 0 and (is_nil(l.expires_at) or l.expires_at > ^at)
      )
      |> Repo.update_all(set: [expires_at: at, updated_at: DateTime.utc_now()])

    count
  end

  defp end_waiting(balance, source_type, source_ids, at) do
    {count, _} =
      from(g in AiScheduledGrant,
        where:
          g.account_id == ^balance.account_id and g.mode == ^balance.mode and
            g.status == "scheduled" and g.lot_source_type == ^source_type and
            g.lot_source_id in ^source_ids and
            (is_nil(g.lot_expires_at) or g.lot_expires_at > ^at)
      )
      |> Repo.update_all(set: [lot_expires_at: at, updated_at: DateTime.utc_now()])

    count
  end

  @doc "The lot a source granted, or nil."
  def lot_for(mode, source_type, source_id) do
    Repo.get_by(AiCreditLot, mode: mode, source_type: source_type, source_id: source_id)
  end

  @doc """
  What the account holds, by origin, with the next expirations: the summary the account page and
  the AI panel show.
  """
  def credits(account_id, mode \\ "live") do
    lots =
      Repo.all(
        from(l in AiCreditLot,
          where: l.account_id == ^account_id and l.mode == ^mode and l.remaining_micros > 0
        )
      )

    by_origin =
      Map.new(AiCreditLot.origins(), fn origin ->
        {origin,
         lots
         |> Enum.filter(&(&1.origin == origin))
         |> Enum.map(& &1.remaining_micros)
         |> Enum.sum()}
      end)

    expiring =
      lots
      |> Enum.filter(& &1.expires_at)
      |> CreditPolicy.spending_order(mode)
      |> Enum.take(5)
      |> Enum.map(
        &%{origin: &1.origin, remaining_micros: &1.remaining_micros, expires_at: &1.expires_at}
      )

    %{balance_micros: balance(account_id, mode), by_origin: by_origin, expiring: expiring}
  end

  @doc """
  The balance an account sees. An account that never had the starting balance gets it here, so
  it shows before the first request and not only after one.
  """
  def opening_balance(account_id) do
    with true <- Features.ai_signup_grant_micros() > 0 and not granted?(account_id),
         {:ok, %AiBalance{} = balance} <-
           Repo.transaction(fn -> grant_or_rollback(account_id) end) do
      balance.balance_micros
    else
      _ -> balance(account_id)
    end
  end

  defp grant_or_rollback(account_id) do
    AccountLock.share!(account_id)

    case account_id |> lock() |> signup_grant() do
      {:ok, balance} -> balance
      {:error, reason} -> Repo.rollback(reason)
    end
  end

  @doc "The starting balance, once per account. Answers the row as it stands afterwards."
  def signup_grant(%AiBalance{mode: "live"} = balance) do
    amount = Features.ai_signup_grant_micros()

    if amount > 0 and not granted?(balance.account_id) do
      lot = %{expires_at: CreditPolicy.expiry_for("welcome")}

      with {:ok, _entry, balance} <- post(balance, "signup_grant", amount, %{lot: lot}),
           do: {:ok, balance}
    else
      {:ok, balance}
    end
  end

  def signup_grant(balance), do: {:ok, balance}

  defp granted?(account_id) do
    Repo.exists?(
      from(e in AiLedgerEntry, where: e.account_id == ^account_id and e.kind == "signup_grant")
    )
  end

  @doc """
  Staff add or remove credits with a note. `origin` (`admin`, `promo` or `compensation`) names the
  kind of grant, `expires_at` optionally ends it, and `mode` `test` touches only sandbox credits.
  """
  def admin_grant(%Account{} = admin, account_id, params) do
    live = %{origin: "admin", kind: "admin_grant", mode: "live", expires_at: nil}

    with {:ok, account} <- fetch_account(account_id),
         {:ok, amount, note} <- grant_params(params) do
      AdminAudit.run(admin, "ai.grant", fn -> grant(admin, account, amount, note, live) end)
    end
  end

  @doc """
  A grant with an origin, an end and a mode, for billing's staff tools. `params` carries `origin`
  (`admin`, `promo` or `compensation`), `expires_at` and `mode`; the caller decides which modes it
  may touch.
  """
  def admin_grant_with(%Account{} = admin, account_id, params) do
    with {:ok, account} <- fetch_account(account_id),
         {:ok, amount, note} <- grant_params(params),
         {:ok, options} <- grant_options(params) do
      AdminAudit.run(admin, "ai.grant", fn -> grant(admin, account, amount, note, options) end)
    end
  end

  defp grant(admin, account, amount, note, options) do
    AccountLock.share!(account.id)
    grant_locked(admin, account, amount, note, options)
  end

  defp grant_locked(admin, account, {:target, target}, note, options) do
    balance = lock(account.id, options.mode)

    case target - balance.balance_micros do
      0 -> {:error, {:validation, %{"target_micros" => ["is the balance already"]}}}
      amount -> grant_on(admin, account, balance, amount, note, options, %{target_micros: target})
    end
  end

  defp grant_locked(admin, account, amount, note, options),
    do: grant_on(admin, account, lock(account.id, options.mode), amount, note, options, %{})

  defp grant_on(admin, account, balance, amount, note, options, extra) do
    attrs = %{
      admin_id: admin.id,
      note: note,
      lot: %{origin: options.origin, expires_at: options.expires_at}
    }

    with {:ok, entry, _balance} <- post(balance, options.kind, amount, attrs) do
      {:ok, entry, {"account", account.id},
       Map.merge(
         %{
           amount_micros: amount,
           note: note,
           origin: options.origin,
           mode: options.mode,
           expires_at: options.expires_at
         },
         extra
       )}
    end
  end

  defp grant_options(params) do
    origin = params["origin"] || "admin"
    mode = params["mode"] || "live"

    with {:ok, kind} <- Map.fetch(@admin_origins, origin) |> or_invalid("origin"),
         true <- mode in @modes || {:error, {:validation, %{"mode" => ["is invalid"]}}},
         {:ok, expires_at} <- expires_at(params["expires_at"]) do
      {:ok, %{origin: origin, kind: kind, mode: mode, expires_at: expires_at}}
    end
  end

  defp or_invalid({:ok, value}, _field), do: {:ok, value}
  defp or_invalid(:error, field), do: {:error, {:validation, %{field => ["is invalid"]}}}

  defp expires_at(nil), do: {:ok, nil}

  defp expires_at(value) when is_binary(value) do
    case DateTime.from_iso8601(value) do
      {:ok, at, _offset} ->
        if DateTime.compare(at, StabileoRepo.Clock.utc_now()) == :gt,
          do: {:ok, at},
          else: {:error, {:validation, %{"expires_at" => ["must be in the future"]}}}

      _ ->
        {:error, {:validation, %{"expires_at" => ["is invalid"]}}}
    end
  end

  defp expires_at(_value), do: {:error, {:validation, %{"expires_at" => ["is invalid"]}}}

  def fetch_account(id) do
    with {:ok, uuid} <- Ecto.UUID.cast(id),
         %Account{} = account <- Repo.get(Account, uuid) do
      {:ok, account}
    else
      _ -> {:error, :not_found}
    end
  end

  defp grant_params(%{"target_micros" => target} = params) do
    note = params["note"]

    errors =
      %{}
      |> put_unless(
        is_integer(target) and target >= 0,
        "target_micros",
        "must be a whole number, zero or more"
      )
      |> put_unless(is_binary(note) and String.trim(note) != "", "note", "can't be blank")

    if errors == %{},
      do: {:ok, {:target, target}, String.trim(note)},
      else: {:error, {:validation, errors}}
  end

  defp grant_params(params) do
    amount = params["amount_micros"]
    note = params["note"]

    errors =
      %{}
      |> put_unless(
        is_integer(amount) and amount != 0,
        "amount_micros",
        "must be a whole number other than zero"
      )
      |> put_unless(is_binary(note) and String.trim(note) != "", "note", "can't be blank")

    if errors == %{}, do: {:ok, amount, String.trim(note)}, else: {:error, {:validation, errors}}
  end

  defp put_unless(errors, true, _key, _message), do: errors
  defp put_unless(errors, _ok, key, message), do: Map.put(errors, key, [message])

  defp to_integer(%Decimal{} = d), do: Decimal.to_integer(d)
  defp to_integer(n) when is_integer(n), do: n
  defp to_integer(nil), do: 0

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
