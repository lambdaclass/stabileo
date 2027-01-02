defmodule StabileoAi.RecoveryTest do
  use StabileoAi.ConnCase, async: false

  alias StabileoAi.{ProviderFailure, ProviderHttpStub, Recovery}

  @key_limit %ProviderFailure{category: "key_limit"}

  setup do
    ProviderHttpStub.stub(fn _ -> ProviderHttpStub.key() end)
  end

  test "a limit that refused at once and has room by then has recovered" do
    assert Recovery.recovered?(@key_limit, 300)
  end

  test "one that took minutes to refuse is not looked at: with the retry, the request would outlive its row" do
    refute Recovery.recovered?(@key_limit, 60_001)
    assert ProviderHttpStub.requests() == []
  end

  test "nor is a refusal that has nothing to do with the quota" do
    refute Recovery.recovered?(%ProviderFailure{category: "account_credits"}, 300)
    assert ProviderHttpStub.requests() == []
  end
end
