defmodule StabileoRepo.Schemas.AiRequestTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.Factory
  alias StabileoRepo.Schemas.AiRequest

  defp valid_attrs(account),
    do: %{account_id: account.id, provider: "openrouter", model: "anthropic/claude-opus-5.5"}

  defp started(account) do
    %AiRequest{} |> AiRequest.start_changeset(valid_attrs(account)) |> Repo.insert!()
  end

  test "starts with the required fields, at zero and in flight" do
    account = Factory.insert(:account)

    saved = Repo.get!(AiRequest, started(account).id)
    assert saved.account_id == account.id
    assert saved.provider == "openrouter"
    assert saved.model == "anthropic/claude-opus-5.5"
    assert saved.status == "started"
    assert saved.charged_micros == 0
    assert saved.finished_at == nil
  end

  for field <- [:account_id, :provider, :model] do
    test "requires #{field}" do
      account = Factory.insert(:account)

      changeset =
        AiRequest.start_changeset(%AiRequest{}, Map.delete(valid_attrs(account), unquote(field)))

      assert %{unquote(field) => ["can't be blank"]} = errors_on(changeset)
    end
  end

  test "rejects an unknown provider" do
    account = Factory.insert(:account)

    changeset =
      AiRequest.start_changeset(%AiRequest{}, %{valid_attrs(account) | provider: "llama"})

    assert %{provider: ["is invalid"]} = errors_on(changeset)
  end

  test "keeps the most it may cost, never below zero" do
    account = Factory.insert(:account)
    attrs = Map.put(valid_attrs(account), :bound_micros, 300_000)
    saved = %AiRequest{} |> AiRequest.start_changeset(attrs) |> Repo.insert!()
    assert Repo.get!(AiRequest, saved.id).bound_micros == 300_000

    assert %{bound_micros: ["must be greater than or equal to 0"]} =
             errors_on(AiRequest.start_changeset(%AiRequest{}, %{attrs | bound_micros: -1}))
  end

  test "finishes with a status, the counts and the time" do
    account = Factory.insert(:account)
    now = DateTime.utc_now() |> DateTime.truncate(:second)

    assert {:ok, request} =
             account
             |> started()
             |> AiRequest.finish_changeset(%{
               status: "completed",
               input_tokens: 10,
               output_tokens: 5,
               provider_cost_micros: 140,
               charged_micros: 154,
               provider_request_id: "msg_1",
               duration_ms: 900,
               finished_at: now
             })
             |> Repo.update()

    saved = Repo.get!(AiRequest, request.id)
    assert saved.status == "completed"
    assert saved.input_tokens == 10
    assert saved.charged_micros == 154
    assert saved.finished_at == now
  end

  test "finishing requires a final status and a time, and refuses negative counts" do
    account = Factory.insert(:account)
    request = started(account)

    assert %{finished_at: ["can't be blank"]} =
             errors_on(AiRequest.finish_changeset(request, %{status: "completed"}))

    errors =
      errors_on(
        AiRequest.finish_changeset(request, %{
          status: "started",
          finished_at: DateTime.utc_now(),
          output_tokens: -1
        })
      )

    assert errors.status == ["is invalid"]
    assert errors.output_tokens == ["must be greater than or equal to 0"]
  end

  test "finishing never changes the owner" do
    account = Factory.insert(:account)
    other = Factory.insert(:account)

    changeset =
      AiRequest.finish_changeset(started(account), %{
        account_id: other.id,
        status: "failed",
        finished_at: DateTime.utc_now()
      })

    {:ok, updated} = Repo.update(changeset)
    assert updated.account_id == account.id
  end

  test "a finished request may say where its cost came from, one of the known ways" do
    account = Factory.insert(:account)
    now = DateTime.utc_now()

    for cost_status <- AiRequest.cost_statuses() do
      changeset =
        AiRequest.finish_changeset(started(account), %{
          status: "failed",
          finished_at: now,
          cost_status: cost_status
        })

      assert changeset.valid?
    end

    changeset =
      AiRequest.finish_changeset(started(account), %{
        status: "failed",
        finished_at: now,
        cost_status: "guessed"
      })

    assert %{cost_status: ["is invalid"]} = errors_on(changeset)
  end

  test "the cost read after a cut requires its status and refuses negative counts" do
    account = Factory.insert(:account)
    changeset = AiRequest.cost_changeset(started(account), %{charged_micros: 10})
    assert %{cost_status: ["can't be blank"]} = errors_on(changeset)

    changeset =
      AiRequest.cost_changeset(started(account), %{cost_status: "fetched", charged_micros: -1})

    assert %{charged_micros: ["must be greater than or equal to 0"]} = errors_on(changeset)

    {:ok, fetched} =
      started(account)
      |> AiRequest.cost_changeset(%{cost_status: "fetched", charged_micros: 6_000})
      |> Repo.update()

    assert Repo.get!(AiRequest, fetched.id).charged_micros == 6_000
    assert Repo.get!(AiRequest, fetched.id).cost_status == "fetched"
  end

  test "unknown key (user_id instead of account_id) is dropped by cast" do
    account = Factory.insert(:account)

    changeset =
      AiRequest.start_changeset(%AiRequest{}, %{
        user_id: account.id,
        provider: "openrouter",
        model: "gpt-6-astra"
      })

    refute changeset.valid?
    assert %{account_id: ["can't be blank"]} = errors_on(changeset)
  end
end
