defmodule StabileoRepo.Schemas.BillingRefundRequestTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.Schemas.BillingRefundRequest

  @valid %{
    transaction_id: Ecto.UUID.generate(),
    provider: "paddle",
    mode: "test",
    type: "full",
    reason: "asked by email"
  }

  defp create(attrs), do: BillingRefundRequest.create_changeset(%BillingRefundRequest{}, attrs)

  test "a full refund with the required fields is valid and starts requested" do
    changeset = create(@valid)
    assert changeset.valid?
    assert Ecto.Changeset.get_field(changeset, :status) == "requested"
  end

  for field <- [:transaction_id, :provider, :mode, :type, :reason] do
    test "#{field} is required" do
      assert %{unquote(field) => ["can't be blank"]} =
               errors_on(create(Map.delete(@valid, unquote(field))))
    end
  end

  test "a partial refund needs an amount above zero; a full one takes none" do
    assert %{amount: ["can't be blank"]} = errors_on(create(%{@valid | type: "partial"}))

    assert %{amount: ["must be greater than 0"]} =
             errors_on(create(Map.merge(@valid, %{type: "partial", amount: 0})))

    assert create(Map.merge(@valid, %{type: "partial", amount: 250})).valid?

    assert %{amount: ["must be empty for a full refund"]} =
             errors_on(create(Map.put(@valid, :amount, 250)))
  end

  test "type, mode and status only take known values" do
    assert %{type: ["is invalid"]} = errors_on(create(%{@valid | type: "half"}))
    assert %{mode: ["is invalid"]} = errors_on(create(%{@valid | mode: "prod"}))

    assert %{status: ["is invalid"]} =
             errors_on(
               BillingRefundRequest.status_changeset(%BillingRefundRequest{}, %{status: "done"})
             )
  end

  test "an unknown key (txn_id instead of transaction_id) is not taken for it" do
    attrs = @valid |> Map.delete(:transaction_id) |> Map.put(:txn_id, Ecto.UUID.generate())
    assert %{transaction_id: ["can't be blank"]} = errors_on(create(attrs))
  end

  test "status, result and settlement are not taken from the create changeset" do
    changeset =
      create(
        Map.merge(@valid, %{
          status: "confirmed",
          adjustment_external_id: "adj_1",
          settled_by_id: Ecto.UUID.generate()
        })
      )

    assert Ecto.Changeset.get_field(changeset, :status) == "requested"
    assert Ecto.Changeset.get_field(changeset, :adjustment_external_id) == nil
    assert Ecto.Changeset.get_field(changeset, :settled_by_id) == nil
  end
end
