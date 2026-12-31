defmodule StabileoAi.Monitor.MessagesTest do
  use ExUnit.Case, async: true

  alias StabileoAi.Monitor.Messages
  alias StabileoRepo.Schemas.AiProviderAlert

  @details %{
    "limit_micros" => 250_000_000,
    "remaining_micros" => 12_349_999,
    "used_percent" => 95.1,
    "reserve_micros" => 20_000_000,
    "hours_left" => 6.4,
    "balance_micros" => 7_000_000,
    "requests" => 3,
    "category" => "account_credits",
    "last_hour_micros" => 40_000_000,
    "usual_hour_micros" => 2_000_000,
    "expires_at" => "2027-01-05T00:00:00Z",
    "environment" => "staging"
  }

  defp alert(kind, attrs \\ %{}),
    do: struct!(%AiProviderAlert{kind: kind, severity: "critical", details: @details}, attrs)

  test "every kind has its words in both languages, raised and cleared" do
    assert Enum.sort(Messages.kinds()) == Enum.sort(AiProviderAlert.kinds())

    for kind <- AiProviderAlert.kinds(),
        language <- ~w(es en),
        event <- ~w(raised cleared escalated) do
      message = Messages.compose(event, "production", [alert(kind)], language)
      assert message.body =~ ~r/^• .{8,}/u
      refute message.body =~ "?"
      refute message.title =~ "nil"
    end
  end

  test "says where, how bad and how much, with what is left rounded down" do
    message = Messages.compose("raised", "production", [alert("usage", %{level: 95})], "es")

    assert message.title == "Stabileo AI producción: crítico"
    assert message.urgent? == true
    assert message.body == "• Se usó el 95 % del límite de USD 250.00. Quedan USD 12.34."
  end

  test "a warning is not urgent, and neither is a recovery" do
    refute Messages.compose("raised", "staging", [alert("spike", %{severity: "warning"})], "en").urgent?
    refute Messages.compose("cleared", "staging", [alert("usage")], "en").urgent?
    assert Messages.compose("escalated", "staging", [alert("usage")], "en").urgent?
  end

  test "several alerts go in one message" do
    message =
      Messages.compose(
        "raised",
        "production",
        [alert("balance", %{level: 2}), alert("refused")],
        "en"
      )

    assert message.body ==
             "• The OpenRouter account is out of credit. Every key is affected.\n• OpenRouter refused 3 requests over our account: account out of credit."
  end

  test "money below zero keeps its sign" do
    assert Messages.usd(-1_234_567) == "-USD 1.24"
    assert Messages.usd(0) == "USD 0.00"
    assert Messages.usd(nil) == "USD ?"
  end
end
