defmodule StabileoRepo.Schemas.AdSpendTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.Schemas.AdSpend

  @valid %{
    source: "manual",
    channel: "meta",
    campaign: " Launch ",
    day_from: ~D[2026-11-01],
    day_to: ~D[2026-11-30],
    amount: "120.50",
    currency: "usd"
  }

  for field <- [:source, :channel, :campaign, :day_from, :day_to, :amount, :currency] do
    test "#{field} is required" do
      cs = AdSpend.changeset(%AdSpend{}, Map.delete(@valid, unquote(field)))
      assert %{unquote(field) => ["can't be blank"]} = errors_on(cs)
    end
  end

  test "trims the names, leaves no level as empty, and upcases the currency" do
    cs = AdSpend.changeset(%AdSpend{}, @valid)
    assert cs.valid?
    assert Ecto.Changeset.get_field(cs, :campaign) == "Launch"
    assert Ecto.Changeset.get_field(cs, :ad_set) == ""
    assert Ecto.Changeset.get_field(cs, :ad) == ""
    assert Ecto.Changeset.get_field(cs, :currency) == "USD"
  end

  test "an unknown source or channel, a bad currency, a negative amount, a span that ends before it starts" do
    assert %{source: ["is invalid"]} =
             errors_on(AdSpend.changeset(%AdSpend{}, %{@valid | source: "tiktok"}))

    assert %{channel: ["is invalid"]} =
             errors_on(AdSpend.changeset(%AdSpend{}, %{@valid | channel: "billboard"}))

    for channel <- ["tiktok", "x"] do
      assert AdSpend.changeset(%AdSpend{}, %{@valid | channel: channel}).valid?
    end

    assert %{currency: [_]} =
             errors_on(AdSpend.changeset(%AdSpend{}, %{@valid | currency: "dollars"}))

    assert %{amount: [_]} = errors_on(AdSpend.changeset(%AdSpend{}, %{@valid | amount: "-1"}))

    assert %{day_to: ["must not be before day_from"]} =
             errors_on(AdSpend.changeset(%AdSpend{}, %{@valid | day_to: ~D[2026-10-01]}))
  end

  test "unknown key (created_by instead of created_by_id) is never cast" do
    cs = AdSpend.changeset(%AdSpend{}, Map.put(@valid, :created_by_id, Ecto.UUID.generate()))
    assert Ecto.Changeset.get_field(cs, :created_by_id) == nil
  end
end
