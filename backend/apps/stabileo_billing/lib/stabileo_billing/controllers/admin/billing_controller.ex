defmodule StabileoBilling.Controllers.Admin.BillingController do
  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoBilling.{
    Access,
    Admin,
    Catalog,
    Events,
    Export,
    IssueEvidence,
    Issues,
    JSON,
    Metrics,
    Reconcile,
    Refunds,
    Simulator
  }

  @max_days 400

  def overview(conn, _params) do
    json(conn, %{
      data: Map.put(Admin.overview(), :role, Access.role(conn.assigns.current_account))
    })
  end

  def products(conn, _params) do
    json(conn, %{
      data:
        Enum.map(Catalog.products(), fn p ->
          p |> JSON.product() |> Map.put(:prices, Enum.map(p.prices, &JSON.admin_price/1))
        end)
    })
  end

  def create_product(conn, params) do
    with {:ok, product} <- Catalog.create_product(admin(conn), params) do
      conn |> put_status(:created) |> json(%{data: JSON.product(product)})
    end
  end

  def create_price(conn, %{"id" => id} = params) do
    with {:ok, price} <- Catalog.create_price(admin(conn), id, params) do
      conn |> put_status(:created) |> json(%{data: JSON.price(price)})
    end
  end

  def activate_price(conn, %{"id" => id} = params),
    do: price_reply(conn, Catalog.set_price_active(admin(conn), id, true, params))

  def withdraw_price(conn, %{"id" => id} = params),
    do: price_reply(conn, Catalog.set_price_active(admin(conn), id, false, params))

  def link_price(conn, %{"id" => id} = params) do
    with {:ok, _row} <- Catalog.link_price(admin(conn), id, params),
         do: json(conn, %{data: %{linked: true}})
  end

  def push_price(conn, %{"id" => id} = params) do
    with {:ok, provider} <- StabileoBilling.fetch_provider(),
         {:ok, row} <- Catalog.push_price(admin(conn), id, provider, params) do
      json(conn, %{
        data: %{
          external_price_id: row.external_price_id,
          external_product_id: row.external_product_id
        }
      })
    end
  end

  def subscriptions(conn, params),
    do: listed(conn, Admin.subscriptions(params), &(&1 |> JSON.subscription() |> owner(&1)))

  def transactions(conn, params),
    do: listed(conn, Admin.transactions(params), &(&1 |> JSON.transaction() |> owner(&1)))

  defp owner(json, %{account: %StabileoRepo.Schemas.Account{} = account}),
    do: Map.merge(json, %{account_email: account.email, account_name: account.name})

  defp owner(json, _row), do: Map.merge(json, %{account_email: nil, account_name: nil})

  def adjustments(conn, params), do: listed(conn, Admin.adjustments(params), &JSON.adjustment/1)

  def orders(conn, params),
    do: listed(conn, Admin.orders(params), &(&1 |> JSON.order() |> Map.delete(:checkout_url)))

  def ledger(conn, %{"id" => id} = params) do
    with {:ok, uuid} <-
           Ecto.UUID.cast(id) |> then(&if(&1 == :error, do: {:error, :not_found}, else: &1)),
         %StabileoRepo.Schemas.Account{} = account <-
           StabileoRepo.Repo.get(StabileoRepo.Schemas.Account, uuid) || {:error, :not_found} do
      mode = mode(params)
      {rows, meta} = StabileoAi.Ledger.list(account.id, params, mode)

      json(conn, %{
        data: Enum.map(rows, &StabileoAi.LedgerJSON.admin_entry/1),
        meta:
          Map.merge(meta, %{
            account_id: account.id,
            account_email: account.email,
            mode: mode,
            balance_micros: StabileoAi.Ledger.balance(account.id, mode)
          })
      })
    end
  end

  def holds(conn, params) do
    listed(conn, Admin.holds(params), fn h ->
      h
      |> Map.take([
        :id,
        :account_id,
        :mode,
        :operation,
        :tier,
        :model,
        :sheets,
        :quote_id,
        :reserved_micros,
        :consumed_micros,
        :steps,
        :status,
        :expires_at,
        :closed_at,
        :inserted_at
      ])
      |> Map.put(
        :events,
        Enum.map(h.events, &Map.take(&1, [:kind, :step_key, :micros, :detail, :inserted_at]))
      )
    end)
  end

  def issues(conn, params), do: listed(conn, Issues.list(params), &JSON.issue/1)

  def events(conn, params) do
    listed(
      conn,
      Events.list(params),
      &Map.take(&1, [
        :id,
        :provider,
        :mode,
        :external_id,
        :event_type,
        :occurred_at,
        :status,
        :attempts,
        :last_error,
        :deliveries,
        :processed_at,
        :inserted_at
      ])
    )
  end

  def audit(conn, params) do
    listed(conn, Admin.audit(params), fn a ->
      %{
        id: a.id,
        action: a.action,
        admin: a.admin && a.admin.email,
        target_type: a.target_type,
        target_id: a.target_id,
        details: a.details,
        inserted_at: a.inserted_at
      }
    end)
  end

  def retry_event(conn, %{"id" => id}) do
    with {:ok, %{event: event, result: result}} <- Events.retry(admin(conn), id) do
      json(conn, %{
        data: %{
          id: event.id,
          external_id: event.external_id,
          event_type: event.event_type,
          status: event.status,
          attempts: event.attempts,
          last_error: event.last_error,
          outcome: retry_outcome(result)
        }
      })
    end
  end

  defp retry_outcome({:ok, status}), do: to_string(status)
  defp retry_outcome({:error, _reason}), do: "failed"

  def issue_evidence(conn, %{"id" => id}) do
    with {:ok, evidence} <- IssueEvidence.preview(id), do: json(conn, %{data: evidence})
  end

  def close_verified_issue(conn, %{"id" => id}) do
    with {:ok, %{issue: issue, evidence: evidence}} <- IssueEvidence.close(admin(conn), id) do
      issue = StabileoRepo.Repo.preload(issue, [:account, :resolved_by])
      json(conn, %{data: JSON.issue(issue) |> Map.put(:evidence, evidence)})
    end
  end

  def resolve_issue(conn, %{"id" => id} = params) do
    with {:ok, issue} <- Issues.resolve(admin(conn), id, params) do
      json(conn, %{data: JSON.issue(StabileoRepo.Repo.preload(issue, [:account, :resolved_by]))})
    end
  end

  def refund_requests(conn, params),
    do: listed(conn, Refunds.list(params), &JSON.refund_request/1)

  def settle_refund_request(conn, %{"id" => id} = params) do
    with {:ok, row} <- Refunds.settle(admin(conn), id, params) do
      row = StabileoRepo.Repo.preload(row, [:admin, :settled_by, :transaction])
      json(conn, %{data: JSON.refund_request(row)})
    end
  end

  def refund(conn, %{"id" => id} = params) do
    with {:ok, adjustment} <- Admin.refund(admin(conn), id, params) do
      conn
      |> put_status(:accepted)
      |> json(%{data: %{adjustment_id: adjustment["id"], status: adjustment["status"]}})
    end
  end

  def restore_chargeback(conn, %{"id" => id} = params) do
    with {:ok, adjustment} <- Admin.restore_chargeback(admin(conn), id, params) do
      json(conn, %{data: JSON.adjustment(adjustment)})
    end
  end

  def pair_reversal(conn, %{"id" => id} = params) do
    with {:ok, adjustment} <- Admin.pair_reversal(admin(conn), id, params) do
      json(conn, %{data: JSON.adjustment(adjustment)})
    end
  end

  def cancel_subscription(conn, %{"id" => id} = params) do
    with {:ok, sub} <- Admin.cancel_subscription(admin(conn), id, params) do
      json(conn, %{data: JSON.subscription(sub)})
    end
  end

  def grant(conn, params) do
    with {:ok, entry} <- Admin.grant(admin(conn), params) do
      conn |> put_status(:created) |> json(%{data: StabileoAi.LedgerJSON.admin_entry(entry)})
    end
  end

  def set_policy(conn, params) do
    with {:ok, policy} <- Admin.set_policy(admin(conn), params), do: json(conn, %{data: policy})
  end

  def set_sales(conn, params) do
    with {:ok, state} <- Admin.set_sales(admin(conn), params),
         do: json(conn, %{data: %{state: state}})
  end

  def set_enabled(conn, params) do
    with {:ok, enabled} <- Admin.set_enabled(admin(conn), params),
         do: json(conn, %{data: %{enabled: enabled}})
  end

  def access(conn, _params), do: json(conn, %{data: Access.list()})

  def set_access(conn, %{"email" => email} = params) do
    with {:ok, row} <- Access.set_role(admin(conn), email, params["role"], params) do
      json(conn, %{data: %{email: row.email, billing_role: row.billing_role}})
    end
  end

  def metrics(conn, params) do
    with {:ok, from, to} <- period(params) do
      json(conn, %{data: Metrics.compute(mode(params), from, to)})
    end
  end

  def ai_costs(conn, params) do
    with {:ok, from, to} <- period(params) do
      json(conn, %{data: StabileoAi.CostReport.compute(from, to)})
    end
  end

  def export(conn, params) do
    with {:ok, from, to} <- period(params) do
      mode = mode(params)

      last = to |> DateTime.add(-1) |> DateTime.to_date() |> Date.to_iso8601()
      name = "stabileo-#{mode}-#{Date.to_iso8601(DateTime.to_date(from))}-#{last}.csv"

      conn
      |> put_resp_content_type("text/csv")
      |> put_resp_header("content-disposition", ~s(attachment; filename="#{name}"))
      |> put_resp_header("cache-control", "no-store")
      |> send_resp(200, Export.csv(mode, from, to))
    end
  end

  def reconcile(conn, _params) do
    {:ok, report} = Reconcile.run()
    json(conn, %{data: report})
  end

  def simulate(conn, %{"action" => action, "id" => id} = params) do
    result =
      case action do
        "renew" -> Simulator.renew(id, params)
        "recover" -> Simulator.recover(id, params)
        "pause" -> Simulator.pause(id, params)
        "resume" -> Simulator.resume(id, params)
        "refund" -> Simulator.refund(id, params)
        "chargeback" -> Simulator.chargeback(id, params)
        _ -> {:error, :not_found}
      end

    with {:ok, _entity} <- result, do: json(conn, %{data: %{done: action}})
  end

  def flush(conn, _params) do
    with {:ok, n} <- Simulator.flush(), do: json(conn, %{data: %{delivered: n}})
  end

  defp price_reply(conn, {:ok, price}), do: json(conn, %{data: JSON.price(price)})
  defp price_reply(_conn, error), do: error

  defp listed(conn, {rows, meta}, fun), do: json(conn, %{data: Enum.map(rows, fun), meta: meta})

  defp admin(conn), do: conn.assigns.current_account

  defp mode(params),
    do: if(params["mode"] in ["live", "test"], do: params["mode"], else: StabileoBilling.mode())

  defp period(params) do
    to =
      case date(params["to"]) do
        nil -> DateTime.utc_now() |> DateTime.add(60) |> DateTime.truncate(:second)
        day -> DateTime.add(day, 86_400)
      end

    from = date(params["from"]) || DateTime.add(to, -30 * 86_400)

    cond do
      DateTime.compare(from, to) != :lt ->
        {:error, {:validation, %{"from" => ["must be before to"]}}}

      DateTime.diff(to, from) > @max_days * 86_400 ->
        {:error, {:validation, %{"from" => ["period is longer than #{@max_days} days"]}}}

      true ->
        {:ok, from, to}
    end
  end

  defp date(value) when is_binary(value) do
    case Date.from_iso8601(value) do
      {:ok, date} -> DateTime.new!(date, ~T[00:00:00], "Etc/UTC")
      _ -> nil
    end
  end

  defp date(_value), do: nil
end
