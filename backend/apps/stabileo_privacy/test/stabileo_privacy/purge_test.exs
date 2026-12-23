defmodule StabileoPrivacy.PurgeTest do
  @moduledoc "The purge of closed requests, on committed data so that failures and races are real."

  use ExUnit.Case, async: false

  import Ecto.Query
  import ExUnit.CaptureLog

  alias StabileoPrivacy.{Drill, Requests}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{PrivacyRequest, PrivacyRequestTask}

  @moduletag timeout: 300_000

  setup do
    Drill.start()
    :ok
  end

  defp closed(attrs \\ %{}) do
    at = DateTime.utc_now() |> DateTime.add(-100 * 86_400) |> DateTime.truncate(:second)

    request =
      Repo.insert!(
        struct(
          PrivacyRequest,
          Map.merge(
            %{
              reference: "PURG-#{System.unique_integer([:positive])}",
              kind: "erasure",
              channel: "email",
              status: "closed",
              received_at: at,
              closed_at: at,
              contact_email: "p@example.invalid",
              notes: "typed",
              closing_reason: "typed",
              review_reasons: [],
              results: %{"review" => %{"x" => %{"decision" => "keep", "note" => "typed"}}}
            },
            attrs
          )
        )
      )

    Repo.insert!(%PrivacyRequestTask{
      request_id: request.id,
      system: "mailbox",
      action: "verify",
      status: "done",
      note: "typed"
    })

    request
  end

  defp texts(request) do
    r = Repo.get!(PrivacyRequest, request.id)
    notes = Repo.all(from(t in PrivacyRequestTask, where: t.request_id == ^r.id, select: t.note))

    [r.contact_email, r.notes, r.closing_reason, r.results["review"]["x"]["note"] | notes]
    |> Enum.reject(&is_nil/1)
  end

  test "a failure in one request's tasks leaves that request whole and the next run finishes it" do
    [broken, fine] = [closed(), closed()]

    Repo.query!("""
    CREATE FUNCTION fail_purge() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW.request_id = '#{broken.id}' THEN RAISE EXCEPTION 'injected'; END IF; RETURN NEW; END $$
    """)

    Repo.query!(
      "CREATE TRIGGER fail_purge BEFORE UPDATE ON privacy_request_tasks FOR EACH ROW EXECUTE FUNCTION fail_purge()"
    )

    assert {1, log} = with_log(fn -> Requests.purge_identifiers(90) end)
    assert log =~ broken.id
    assert length(texts(broken)) == 5
    assert Repo.get!(PrivacyRequest, broken.id).identifiers_purged_at == nil
    assert texts(fine) == []

    Repo.query!("DROP TRIGGER fail_purge ON privacy_request_tasks")
    assert Requests.purge_identifiers(90) == 1
    assert texts(broken) == []
    assert Requests.purge_identifiers(90) == 0
    Drill.close()
  end

  test "a request marked as purged whose tasks kept their notes is purged again" do
    half = closed(%{identifiers_purged_at: ~U[2026-12-01 00:00:00Z], contact_email: nil})
    assert Requests.purge_identifiers(90) == 1
    assert texts(half) == []
    assert Repo.get!(PrivacyRequest, half.id).identifiers_purged_at == ~U[2026-12-01 00:00:00Z]
    Drill.close()
  end

  test "two runs at once purge each request once, and one closed recently stays" do
    old = for _ <- 1..12, do: closed()
    recent = closed(%{closed_at: DateTime.utc_now() |> DateTime.truncate(:second)})
    repo = Repo.get_dynamic_repo()

    counts =
      for _ <- 1..2 do
        Task.async(fn ->
          Repo.put_dynamic_repo(repo)
          Requests.purge_identifiers(90)
        end)
      end
      |> Task.await_many(30_000)

    assert Enum.sum(counts) == 12
    for request <- old, do: assert(texts(request) == [])
    assert length(texts(recent)) == 5
    Drill.close()
  end
end
