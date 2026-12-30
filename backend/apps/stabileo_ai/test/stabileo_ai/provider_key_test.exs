defmodule StabileoAi.ProviderKeyTest do
  use ExUnit.Case, async: true

  alias StabileoAi.{ProviderHttpStub, ProviderKey}

  defp data(overrides), do: elem(ProviderHttpStub.key(overrides), 3)["data"]
  defp without(field), do: %{} |> data() |> Map.delete(field)

  test "reads its own limit and spend with the key this server uses" do
    ProviderHttpStub.stub(fn _request -> ProviderHttpStub.key() end)

    assert {:ok, key} = ProviderKey.fetch()

    assert [request] = ProviderHttpStub.requests()
    assert request.method == :get
    assert request.url == "https://openrouter.ai/api/v1/key"
    assert request.headers == %{"authorization" => "Bearer test-openrouter-key"}
    assert request.body == nil

    assert key.limit == 250_000_000
    assert key.remaining == 200_500_000
    assert key.reset == "monthly"
    assert key.spent_day == 3_500_000
    assert key.spent_week == 20_000_000
    assert key.spent_month == 49_500_000
    assert key.spent_total == 420_250_000
    assert ProviderKey.room?(key)
  end

  test "without a cap named by OpenRouter, the key's own limit is the one that cuts first" do
    assert {:ok, key} = ProviderKey.parse(data(%{}))

    assert key.effective == %{
             scope: "key_limit",
             limit: 250_000_000,
             remaining: 200_500_000,
             reset: "monthly",
             resets_at: nil
           }
  end

  test "a cap the organization set lower is the one that cuts first" do
    budget =
      ProviderHttpStub.budget(%{
        "scope" => "workspace",
        "limit_usd" => 100,
        "remaining_usd" => -0.25,
        "reset_interval" => "weekly"
      })

    assert {:ok, key} = ProviderKey.parse(data(%{"effective_budget" => budget}))

    assert key.effective == %{
             scope: "workspace",
             limit: 100_000_000,
             remaining: -250_000,
             reset: "weekly",
             resets_at: ~U[2027-01-01 00:00:00Z]
           }

    assert key.remaining == 200_500_000
    refute ProviderKey.room?(key)
  end

  test "a scope OpenRouter adds later is still a cap" do
    budget = ProviderHttpStub.budget(%{"scope" => "galaxy"})
    assert {:ok, key} = ProviderKey.parse(data(%{"effective_budget" => budget}))
    assert key.effective.scope == "other"
  end

  test "a key without a limit has no cap and room" do
    assert {:ok, key} =
             ProviderKey.parse(data(%{"limit" => nil, "limit_remaining" => nil}))

    assert key.limit == nil
    assert key.effective == nil
    assert ProviderKey.room?(key)
  end

  test "a limit of zero, or one used up, has no room" do
    assert {:ok, zero} = ProviderKey.parse(data(%{"limit" => 0, "limit_remaining" => 0}))
    refute ProviderKey.room?(zero)
    assert {:ok, used} = ProviderKey.parse(data(%{"limit_remaining" => 0}))
    refute ProviderKey.room?(used)
  end

  test "spend on the organization's own provider keys is kept apart" do
    assert {:ok, key} =
             ProviderKey.parse(
               data(%{"byok_usage_monthly" => 7.5, "include_byok_in_limit" => true})
             )

    assert key.byok_month == 7_500_000
    assert key.spent_month == 49_500_000
    assert key.byok_in_limit?
  end

  for field <- ~w(limit limit_remaining usage usage_daily usage_weekly usage_monthly) do
    test "an answer without #{field} is not taken for zero" do
      assert ProviderKey.parse(without(unquote(field))) == {:error, :invalid_answer}
    end
  end

  test "a limit without what is left of it is not a reading" do
    assert ProviderKey.parse(data(%{"limit_remaining" => nil})) == {:error, :invalid_answer}
    assert ProviderKey.parse(data(%{"usage" => "420"})) == {:error, :invalid_answer}
  end

  test "a failed reading says of what kind, never in OpenRouter's words" do
    ProviderHttpStub.stub(fn _ ->
      {:ok, 401, %{}, %{"error" => %{"code" => 401, "message" => "User not found"}}}
    end)

    assert {:error, failure} = ProviderKey.fetch()
    assert failure.category == "credential"
    refute inspect(failure) =~ "User not found"

    ProviderHttpStub.stub(fn _ -> {:error, :timeout} end)
    assert {:error, %{category: "timeout"}} = ProviderKey.fetch()

    ProviderHttpStub.stub(fn _ -> {:ok, 200, %{}, ["not", "a", "key"]} end)
    assert ProviderKey.fetch() == {:error, :invalid_answer}
  end
end
