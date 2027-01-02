defmodule StabileoAi.ProviderFailureTest do
  use ExUnit.Case, async: true

  alias StabileoAi.ProviderFailure

  defp body(status, metadata),
    do: Jason.encode!(%{error: %{code: status, message: "words", metadata: metadata}})

  defp classify(status, metadata, headers \\ %{}),
    do: ProviderFailure.classify(status, headers, body(status, metadata))

  for {status, source, category} <- [
        {403, "openrouter_key_limit", "key_limit"},
        {402, "openrouter_key_limit", "key_limit"},
        {402, "openrouter_credits", "account_credits"},
        {402, "openrouter_in_flight_budget", "in_flight_budget"},
        {403, "openrouter_guardrail_budget", "org_budget"},
        {403, "openrouter_workspace_budget", "org_budget"},
        {403, "openrouter_something_new", "funds_unknown"}
      ] do
    test "a #{status} from #{source} is #{category}, Stabileo's own and refused before generating" do
      failure = classify(unquote(status), %{limit_source: unquote(source)})

      assert failure.category == unquote(category)
      assert ProviderFailure.funds?(failure)
      assert ProviderFailure.ours?(failure)
      assert ProviderFailure.before_generation?(failure)
    end
  end

  test "a single request dearer than the whole budget is about credit, not a wait" do
    failure =
      classify(
        402,
        %{limit_source: "openrouter_credits", reason: "weight_exceeds_budget"},
        %{"retry-after" => "5"}
      )

    assert failure.category == "account_credits"
    assert failure.retry_after == nil
  end

  test "a 402 that names no limit is funds of an unknown kind" do
    assert ProviderFailure.classify(402, %{}, "<html>").category == "funds_unknown"

    assert classify(402, %{reason: "in_flight_budget_exhausted"}).category == "in_flight_budget"
  end

  test "a 403 does not say the money ran out unless it names a limit" do
    moderation = classify(403, %{reasons: ["violence"], flagged_input: "…"})
    guardrail = classify(403, %{patterns: ["ignore all previous instructions"]})
    region = ProviderFailure.classify(403, %{}, ~s({"error":{"code":403,"message":"region"}}))

    assert moderation.category == "moderation"
    assert guardrail.category == "moderation"
    assert region.category == "forbidden"

    for failure <- [moderation, guardrail, region] do
      refute ProviderFailure.funds?(failure)
      refute ProviderFailure.ours?(failure)
    end
  end

  test "a refused key is Stabileo's to fix and is not about money" do
    failure = classify(401, %{})

    assert failure.category == "credential"
    assert ProviderFailure.ours?(failure)
    refute ProviderFailure.funds?(failure)
  end

  for {status, category, first?} <- [
        {400, "invalid_request", false},
        {404, "invalid_request", false},
        {408, "timeout", false},
        {429, "rate_limited", true},
        {500, "provider_error", false},
        {502, "provider_error", false},
        {503, "no_provider", true},
        {504, "timeout", false},
        {529, "provider_error", false}
      ] do
    test "a #{status} is #{category}" do
      failure = classify(unquote(status), %{})

      assert failure.category == unquote(category)
      assert ProviderFailure.before_generation?(failure) == unquote(first?)
      refute ProviderFailure.ours?(failure)
    end
  end

  test "every category it answers is one it lists" do
    for status <- [400, 401, 402, 403, 408, 429, 500, 503] do
      assert classify(status, %{}).category in ProviderFailure.categories()
    end

    assert ProviderFailure.unreachable(:timeout).category == "timeout"
    assert ProviderFailure.unreachable(:econnrefused).category == "connection"
  end

  describe "how long to wait" do
    @in_flight %{limit_source: "openrouter_in_flight_budget"}

    test "is what OpenRouter said, for a limit that passes" do
      assert classify(402, @in_flight, %{"retry-after" => "8"}).retry_after == 8
      assert classify(402, @in_flight, %{"retry-after" => "0"}).retry_after == 1
      assert classify(429, %{}, %{"retry-after" => "2.2"}).retry_after == 3
      assert classify(503, %{}, %{"retry-after" => "4"}).retry_after == 4
    end

    test "comes from the reset time when that is all there is" do
      at = System.system_time(:millisecond) + 6_500
      assert classify(429, %{}, %{"x-ratelimit-reset" => "#{at}"}).retry_after in 6..7
    end

    test "is nothing when it is unknown, too long, unreadable or told not to" do
      assert classify(402, @in_flight).retry_after == nil
      assert classify(402, @in_flight, %{"retry-after" => "31"}).retry_after == nil

      assert classify(429, %{}, %{"retry-after" => "Wed, 21 Oct 2026 07:28:00 GMT"}).retry_after ==
               nil

      refused = %{"retry-after" => "3", "x-should-retry" => "false"}
      assert classify(429, %{}, refused).retry_after == nil
    end

    test "is nothing for a cap that lasts days, whatever the headers say" do
      key = classify(403, %{limit_source: "openrouter_key_limit"}, %{"retry-after" => "3"})
      assert key.retry_after == nil
      assert classify(500, %{}, %{"retry-after" => "3"}).retry_after == nil
    end
  end

  describe "an error inside an answer that had started" do
    test "is read by its code and what it names" do
      error = %{"code" => 402, "metadata" => %{"limit_source" => "openrouter_credits"}}
      assert ProviderFailure.within_answer(error).category == "account_credits"
      assert ProviderFailure.within_answer(%{"code" => 502}).category == "provider_error"
      assert ProviderFailure.within_answer(%{"code" => "x"}).category == "provider_error"
      assert ProviderFailure.within_answer("broken").category == "provider_error"
      assert ProviderFailure.within_answer(nil) == nil
    end
  end
end
