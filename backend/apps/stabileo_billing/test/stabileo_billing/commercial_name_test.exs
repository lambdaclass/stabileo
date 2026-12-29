defmodule StabileoBilling.CommercialNameTest do
  use StabileoBilling.DataCase, async: false

  alias StabileoBilling.Catalog
  alias StabileoRepo.Schemas.{BillingPrice, BillingProduct}

  @migration "20261229150101_rename_billing_plan_to_stabileo_plus.exs"

  test "the subscription is sold as Stabileo+ under the stored key, with the same access and price" do
    offer = Map.new(Catalog.offer(), &{&1.product.key, &1})

    assert Map.keys(offer) |> Enum.sort() == ~w(credits_1500 credits_500 free pro)
    assert offer["pro"].product.name == "Stabileo+"

    assert offer["pro"].product.entitlements == %{
             "ai_service" => true,
             "ai_monthly_credits" => true
           }

    assert {offer["pro"].price.unit_amount, offer["pro"].price.credits} == {2_000, 1_000}
    assert offer["free"].product.entitlements == %{"ai_service" => true}
  end

  test "a catalog created under the former name is renamed, and nothing else about it changes" do
    before = former_catalog("Stabileo Pro")

    for {name, direction} <- [{"Stabileo+", :up}, {"Stabileo Pro", :down}, {"Stabileo+", :up}] do
      run(direction)
      assert snapshot() == %{before | name: name}
    end
  end

  test "a name staff chose is left alone" do
    before = former_catalog("Stabileo Pro (edu)")
    run(:up)
    assert snapshot() == before
  end

  defp former_catalog(name) do
    Repo.update_all(from(p in BillingProduct, where: p.key == "pro"), set: [name: name])
    snapshot()
  end

  defp snapshot do
    product = Repo.get_by!(BillingProduct, key: "pro")
    prices = Repo.all(from(p in BillingPrice, where: p.product_id == ^product.id, order_by: p.id))

    %{
      name: product.name,
      row: Map.drop(Map.from_struct(product), [:__meta__, :name, :prices]),
      prices: Enum.map(prices, &{&1.id, &1.version, &1.unit_amount, &1.credits, &1.is_active}),
      others:
        Repo.all(
          from(p in BillingProduct,
            where: p.key != "pro",
            order_by: p.key,
            select: {p.key, p.name}
          )
        )
    }
  end

  defp run(direction) do
    path = Application.app_dir(:stabileo_repo, "priv/repo/migrations/#{@migration}")
    body = File.read!(path)

    [_, up, down] =
      Regex.run(~r/def up do\s+execute\("(.+?)"\).*def down do\s+execute\("(.+?)"\)/s, body)

    Repo.query!(if direction == :up, do: up, else: down)
  end
end
