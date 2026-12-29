defmodule StabileoBilling.Catalog do
  @moduledoc """
  Products and their versioned prices. A price version is never edited: a new amount, currency,
  credit count or expiry is a new version, and subscriptions stay on theirs until moved on purpose.
  Each version is mapped to the provider's price id per mode; the simulator's ids are made here.
  """

  import Ecto.Query

  require Logger

  alias StabileoBilling.{Audit, PriceCheck, Sales}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, BillingPrice, BillingProduct, BillingProviderPrice}

  @price_fields ~w(currency unit_amount interval interval_count credits credit_expiry region note)
  @sandbox_catalog [
    %{
      key: "free",
      kind: "plan",
      name: "Free",
      position: 0,
      entitlements: %{"ai_service" => true},
      price: nil
    },
    %{
      key: "pro",
      kind: "plan",
      name: "Stabileo Pro",
      position: 1,
      entitlements: %{"ai_service" => true, "ai_monthly_credits" => true},
      price: %{
        currency: "USD",
        unit_amount: 2_000,
        interval: "month",
        credits: 1_000,
        credit_expiry: "period_end"
      }
    },
    %{
      key: "credits_500",
      kind: "credit_pack",
      name: "500 credits",
      position: 2,
      entitlements: %{},
      price: %{
        currency: "USD",
        unit_amount: 1_000,
        interval: nil,
        credits: 500,
        credit_expiry: "never"
      }
    },
    %{
      key: "credits_1500",
      kind: "credit_pack",
      name: "1,500 credits",
      position: 3,
      entitlements: %{},
      price: %{
        currency: "USD",
        unit_amount: 2_500,
        interval: nil,
        credits: 1_500,
        credit_expiry: "never"
      }
    }
  ]

  @doc """
  Creates the sandbox's illustrative catalog where its products are missing; nothing that exists is
  touched, so it is safe to run on every boot of a test deployment and in the seeds.
  """
  def ensure_sandbox_catalog do
    Enum.each(@sandbox_catalog, fn spec ->
      product =
        Repo.get_by(BillingProduct, key: spec.key) ||
          %BillingProduct{}
          |> BillingProduct.changeset(Map.drop(spec, [:price]))
          |> Repo.insert!()

      if spec.price && !Repo.exists?(from(p in BillingPrice, where: p.product_id == ^product.id)) do
        %BillingPrice{}
        |> BillingPrice.changeset(
          Map.merge(spec.price, %{
            product_id: product.id,
            version: 1,
            note: "Sandbox illustrative price"
          })
        )
        |> Repo.insert!()
      end
    end)
  end

  @doc "Active products, by position, each with its current price: the newest active version."
  def offer do
    products =
      Repo.all(
        from(p in BillingProduct, where: p.is_active, order_by: [asc: p.position, asc: p.key])
      )

    prices = current_prices(Enum.map(products, & &1.id))
    Enum.map(products, &%{product: &1, price: Map.get(prices, &1.id)})
  end

  defp current_prices(product_ids) do
    from(p in BillingPrice,
      where: p.product_id in ^product_ids and p.is_active,
      distinct: p.product_id,
      order_by: [asc: p.product_id, desc: p.version]
    )
    |> Repo.all()
    |> Map.new(&{&1.product_id, &1})
  end

  def products do
    Repo.all(
      from(p in BillingProduct,
        order_by: [asc: p.position, asc: p.key],
        preload: [
          prices:
            ^from(pr in BillingPrice, order_by: [desc: pr.version], preload: :provider_prices)
        ]
      )
    )
  end

  def get_price(id) do
    with {:ok, uuid} <- Ecto.UUID.cast(id),
         %BillingPrice{} = price <- Repo.get(BillingPrice, uuid) do
      {:ok, Repo.preload(price, :product)}
    else
      _ -> {:error, :not_found}
    end
  end

  @doc "The price version and product a provider's price id stands for in a mode, or nil."
  def by_external(provider, mode, external_price_id) when is_binary(external_price_id) do
    Repo.one(
      from(pp in BillingProviderPrice,
        join: p in assoc(pp, :price),
        join: pr in assoc(p, :product),
        where:
          pp.provider == ^provider and pp.mode == ^mode and
            pp.external_price_id == ^external_price_id,
        select: %{p | product: pr}
      )
    )
  end

  def by_external(_provider, _mode, _id), do: nil

  @doc """
  The provider's price id for a version in the provider's mode. The simulator's is made on first
  use; a real provider's must have been pushed or linked by staff.
  """
  def external_price(%BillingPrice{} = price, provider) do
    mode = provider.mode()
    name = provider.name()

    case Repo.get_by(BillingProviderPrice, price_id: price.id, provider: name, mode: mode) do
      %BillingProviderPrice{external_price_id: id} ->
        {:ok, id}

      nil when name == "simulated" ->
        id = "pri_sim_" <> String.replace(price.id, "-", "")

        %BillingProviderPrice{}
        |> BillingProviderPrice.changeset(%{
          price_id: price.id,
          provider: name,
          mode: mode,
          external_product_id: "pro_sim_" <> String.replace(price.product_id, "-", ""),
          external_price_id: id
        })
        |> Repo.insert(on_conflict: :nothing)

        {:ok, id}

      nil ->
        {:error, :price_not_on_provider}
    end
  end

  @doc """
  `external_price/2`, once the provider confirms that id still has the amount, currency, cycle,
  quantity and taxes announced. The provider charges its own price whatever ours says.
  """
  def verified_price(%BillingPrice{} = price, provider) do
    with {:ok, id} <- external_price(price, provider) do
      row =
        Repo.get_by!(BillingProviderPrice,
          price_id: price.id,
          provider: provider.name(),
          mode: provider.mode()
        )

      case differences(price, row.external_product_id, id, provider) do
        {:ok, []} ->
          {:ok, id}

        {:ok, fields} ->
          Logger.error("billing price #{price.id} differs at the provider: #{inspect(fields)}")
          {:error, :billing_price_mismatch}

        {:error, reason} ->
          Logger.error(
            "billing price #{price.id} not read: #{StabileoBilling.Redact.reason(reason)}"
          )

          {:error, :billing_provider_error}
      end
    end
  end

  defp differences(price, external_product, external_price, provider) do
    with {:ok, entity} <- provider.get_price(external_price),
         do: {:ok, PriceCheck.mismatches(price, external_product, entity, provider.mode())}
  end

  @doc "Staff add a product. Audit-logged with the reason."
  def create_product(%Account{} = admin, params) do
    with {:ok, reason} <- reason(params) do
      Audit.run(
        admin,
        "billing.product_create",
        fn -> %BillingProduct{} |> BillingProduct.changeset(params) |> Repo.insert() end,
        &{"billing_product", &1.id},
        &%{key: &1.key, reason: reason}
      )
    end
  end

  @doc """
  Staff add a price version. It takes the next version number; existing subscriptions keep theirs.
  """
  def create_price(%Account{} = admin, product_id, params) do
    with {:ok, reason} <- reason(params),
         {:ok, uuid} <- cast_id(product_id),
         %BillingProduct{} = product <- Repo.get(BillingProduct, uuid) || {:error, :not_found} do
      Audit.run(
        admin,
        "billing.price_create",
        fn -> insert_version(product, params) end,
        &{"billing_price", &1.id},
        &%{
          product: product.key,
          version: &1.version,
          reason: reason,
          price: Map.take(params, @price_fields)
        }
      )
    end
  end

  defp insert_version(product, params) do
    version =
      (Repo.one(
         from(p in BillingPrice, where: p.product_id == ^product.id, select: max(p.version))
       ) || 0) + 1

    attrs =
      params
      |> Map.take(@price_fields)
      |> Map.merge(%{"product_id" => product.id, "version" => version})

    %BillingPrice{} |> BillingPrice.changeset(attrs) |> Repo.insert()
  end

  @doc "Staff offer or withdraw a version. Withdrawing stops new sales only."
  def set_price_active(%Account{} = admin, price_id, active, params) when is_boolean(active) do
    with {:ok, reason} <- reason(params),
         {:ok, price} <- get_price(price_id) do
      Audit.run(
        admin,
        "billing.price_#{if active, do: "activate", else: "withdraw"}",
        fn -> price |> BillingPrice.activation_changeset(active) |> Repo.update() end,
        {"billing_price", price.id},
        %{active: active, reason: reason}
      )
    end
  end

  @doc "Staff record the provider's ids for a version, made in the provider's dashboard."
  def link_price(%Account{} = admin, price_id, params) do
    with {:ok, _mode} <- StabileoBilling.Admin.writable(params["mode"]),
         {:ok, reason} <- reason(params),
         {:ok, price} <- get_price(price_id),
         :ok <- linkable(price, params) do
      attrs = %{
        price_id: price.id,
        provider: params["provider"],
        mode: params["mode"] || "test",
        external_product_id: params["external_product_id"],
        external_price_id: params["external_price_id"]
      }

      record_provider_price(admin, "billing.price_link", attrs, reason)
    end
  end

  defp linkable(price, params) do
    mode = params["mode"] || "test"
    provider = StabileoBilling.provider()

    cond do
      provider && provider.name() == params["provider"] && provider.mode() == mode ->
        same_as_provider(price, params, provider)

      mode == "live" ->
        {:error, :billing_provider_unavailable}

      true ->
        :ok
    end
  end

  defp same_as_provider(price, params, provider) do
    product = params["external_product_id"]

    with id when is_binary(id) and id != "" <- params["external_price_id"],
         {:ok, fields} when fields != [] <- differences(price, product, id, provider) do
      message = "does not match this version at the provider: #{Enum.join(fields, ", ")}"
      {:error, {:validation, %{"external_price_id" => [message]}}}
    else
      {:ok, []} ->
        :ok

      {:error, {:http_error, 404, _body}} ->
        {:error, {:validation, %{"external_price_id" => ["does not exist at the provider"]}}}

      {:error, _reason} ->
        {:error, :billing_provider_error}

      _missing ->
        {:error, {:validation, %{"external_price_id" => ["can't be blank"]}}}
    end
  end

  @doc "Creates the version's product and price on the deployment's provider and records their ids."
  def push_price(%Account{} = admin, price_id, provider, params) do
    with {:ok, _mode} <- StabileoBilling.Admin.writable(provider.mode()),
         {:ok, reason} <- reason(params),
         {:ok, price} <- get_price(price_id),
         :ok <- Sales.decided(provider.mode()),
         :ok <- not_pushed(price, provider),
         {:ok, product_id} <- external_product(price.product, provider),
         {:ok, external} <- provider.create_price(price_spec(price, product_id)) do
      attrs = %{
        price_id: price.id,
        provider: provider.name(),
        mode: provider.mode(),
        external_product_id: product_id,
        external_price_id: external
      }

      record_provider_price(admin, "billing.price_push", attrs, reason)
    end
  end

  defp not_pushed(price, provider) do
    if Repo.get_by(BillingProviderPrice,
         price_id: price.id,
         provider: provider.name(),
         mode: provider.mode()
       ),
       do: {:error, {:validation, %{"price" => ["is already on the provider"]}}},
       else: :ok
  end

  defp price_spec(price, product_id) do
    %{
      product_id: product_id,
      description: "#{price.product.name} v#{price.version}",
      currency: price.currency,
      unit_amount: price.unit_amount,
      interval: price.interval,
      interval_count: price.interval_count
    }
  end

  defp record_provider_price(admin, action, attrs, reason) do
    Audit.run(
      admin,
      action,
      fn -> %BillingProviderPrice{} |> BillingProviderPrice.changeset(attrs) |> Repo.insert() end,
      {"billing_price", attrs.price_id},
      attrs |> Map.delete(:price_id) |> Map.put(:reason, reason)
    )
  end

  defp external_product(product, provider) do
    existing =
      Repo.one(
        from(pp in BillingProviderPrice,
          join: p in assoc(pp, :price),
          where:
            p.product_id == ^product.id and pp.provider == ^provider.name() and
              pp.mode == ^provider.mode(),
          select: pp.external_product_id,
          limit: 1
        )
      )

    if existing,
      do: {:ok, existing},
      else:
        provider.create_product(%{
          name: product.name,
          description: product.description,
          key: product.key,
          tax_category: StabileoAi.CreditPolicy.get("tax_category", provider.mode())
        })
  end

  @doc "Sensitive changes carry a reason, kept in the audit log."
  def reason(params) do
    case params["reason"] do
      reason when is_binary(reason) ->
        if String.length(String.trim(reason)) >= 3,
          do: {:ok, String.trim(reason)},
          else: {:error, {:validation, %{"reason" => ["can't be blank"]}}}

      _ ->
        {:error, {:validation, %{"reason" => ["can't be blank"]}}}
    end
  end

  defp cast_id(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> {:ok, uuid}
      :error -> {:error, :not_found}
    end
  end
end
