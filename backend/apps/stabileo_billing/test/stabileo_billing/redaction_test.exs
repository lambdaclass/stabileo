defmodule StabileoBilling.RedactionTest do
  @moduledoc """
  Nothing billing logs or stores about an error carries a link that works for whoever holds it, a
  token, or a provider's response body.
  """

  use StabileoBilling.DataCase, async: false

  import ExUnit.CaptureLog
  import StabileoBilling.PaddleBuilder

  alias StabileoBilling.{Checkout, Events, Redact}
  alias StabileoRepo.Schemas.BillingEvent

  @signed "https://sandbox-pay.paddle.io/hsc_01h?_ptxn=txn_secret123&token=abc.def"

  test "a provider error keeps its status and code and loses its body" do
    body = %{
      "error" => %{"code" => "bad_request", "detail" => "see #{@signed}"},
      "data" => %{"checkout" => %{"url" => @signed}}
    }

    text = Redact.reason({:error, {:http_error, 400, body}})
    assert text == ~s({:error, {:http_error, 400, "bad_request"}})
  end

  test "links and tokens in free text are masked, and the text is cut" do
    text = Redact.text("failed at #{@signed} with pdl_sdbx_apikey_01habcdefgh and more", 60)
    refute text =~ "paddle.io"
    refute text =~ "txn_secret123"
    refute text =~ "pdl_sdbx_apikey"
    assert text =~ "[link]" and text =~ "[token]"
    assert String.length(Redact.text(String.duplicate("a", 999), 100)) == 100
  end

  test "a changeset or a map is reduced to its shape" do
    changeset =
      Ecto.Changeset.add_error(Ecto.Changeset.change({%{}, %{email: :string}}), :email, "bad")

    assert Redact.reason(changeset) == "{:invalid, [:email]}"
    assert Redact.reason(%{"email" => "someone@example.com"}) == ":map"
  end

  test "a checkout Paddle refuses logs no link from its answer" do
    use_provider("paddle")
    account = Factory.insert(:account)
    pro = price("pro") |> link_price("pri_rd_pro")
    customer(account, "ctm_rd")

    StabileoBilling.HttpStub.put(fn :post, "/transactions", _ ->
      {:ok, 400, %{"error" => %{"code" => "bad_request", "detail" => "retry at #{@signed}"}}}
    end)

    log =
      capture_log(fn ->
        assert {:error, :billing_provider_error} =
                 Checkout.start(account, %{"price_id" => pro.id})
      end)

    assert log =~ "checkout not created"
    assert log =~ "bad_request"
    refute log =~ "paddle.io"
    refute log =~ "_ptxn"
  end

  test "staff listing orders never see a buyer's checkout link" do
    import StabileoBilling.AdminConn
    account = Factory.insert(:account)

    Repo.insert!(%StabileoRepo.Schemas.BillingOrder{
      account_id: account.id,
      price_id: price("pro").id,
      provider: "paddle",
      mode: "test",
      kind: "subscription",
      status: "open",
      external_id: "txn_rd_open",
      checkout_url: @signed
    })

    {_admin, token} = StabileoBilling.ConnCase.admin_token("viewer")

    [row] =
      StabileoBilling.ConnCase.json_body(admin_request(:get, "/orders", %{}, token), 200)["data"]

    assert row["external_id"] == "txn_rd_open"
    refute Map.has_key?(row, "checkout_url")
  end

  test "an event that fails stores a redacted error, shown as such to staff" do
    use_provider("paddle")

    raw =
      txn(id: "txn_rd", customer: "ctm_nobody", items: [item("pri_x", price("credits_500"))])
      |> Map.put("custom_data", nil)

    {:ok, :queued} = notify("transaction.updated", Map.put(raw, "status", "ready"), "evt_rd")
    row = Repo.get_by!(BillingEvent, external_id: "evt_rd")
    assert row.last_error == "{:error, :not_ready}" or row.last_error == ":not_ready"
    refute row.last_error =~ "http"
    assert {:error, _} = Events.process(row.id)
  end
end
