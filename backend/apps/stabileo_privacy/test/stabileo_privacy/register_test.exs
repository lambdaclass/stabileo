defmodule StabileoPrivacy.RegisterTest do
  @moduledoc """
  The register outside the machine, over whole databases: what fails, what is cut in the middle,
  what comes back old, and who may open again.
  """

  use ExUnit.Case, async: false

  import Ecto.Query
  import ExUnit.CaptureLog

  alias StabileoPrivacy.{
    Drill,
    Erasure,
    Fixtures,
    Gate,
    Keeper,
    Ledger,
    MemoryStore,
    Register,
    Release,
    RequestJSON,
    Requests,
    Restore,
    Retention
  }

  alias StabileoRepo.{Hold, Repo}
  alias StabileoRepo.Schemas.{Account, AdminAction, AdminAllowedEmail, PrivacyRequest, Project}

  @moduletag timeout: 300_000

  setup do
    ctx = Drill.start()
    on_exit(&Hold.reset/0)
    ctx
  end

  defp register(_ctx) do
    Drill.register()
    :ok
  end

  defp gate do
    {result, _log} = with_log(fn -> Gate.run() end)
    result
  end

  defp quiet(fun), do: fun |> with_log() |> elem(0)
  defp tick(state \\ %{failures: 0, attempts: %{}}), do: quiet(fn -> Keeper.tick(state) end)
  defp request(reference), do: Repo.get_by!(PrivacyRequest, reference: reference)
  defp key(seq), do: "entries/" <> String.pad_leading("#{seq}", 12, "0")
  defp last, do: length(Ledger.rows()) - 1

  defp restrict(account) do
    {:ok, request} = account |> Fixtures.verified_erasure() |> Erasure.restrict()
    request
  end

  defp erase(account) do
    {:ok, request} = account |> restrict() |> Erasure.execute()
    request
  end

  defp with_jobs(_ctx) do
    on_exit(fn -> StabileoMarketing.Application.start_jobs() end)
    :ok
  end

  describe "starting a register" do
    test "an operator creates it once, and the first node adopts it", _ctx do
      assert gate() == {:held, :register_uninitialized}
      assert {:error, :register_uninitialized} = Register.preflight()
      assert :ok = Register.init()
      assert Ledger.rows() == []
      assert {:error, :register_exists} = Register.init()
      assert :ok = Register.preflight()
      assert gate() == :open
      assert [%{seq: 0, published_at: %DateTime{}}] = Ledger.rows()
      assert {:error, :erasures_recorded} = Register.init()
      assert :ok = Register.sync()
      assert :ok = Register.compare()

      assert Map.keys(MemoryStore.objects()) == [
               "entries/000000000000",
               "entries/canary",
               "head",
               "probe"
             ]

      Drill.close()
    end

    test "a bucket that lets its entries be replaced or deleted, or that cannot be written, is refused",
         _ctx do
      MemoryStore.unlock()
      assert {:error, :register_not_protected} = Register.init()
      refute Map.has_key?(MemoryStore.objects(), key(0))

      MemoryStore.reset()
      MemoryStore.fail(:put, :refused)
      assert {:error, :register_read_only} = Register.init()

      MemoryStore.reset()
      MemoryStore.down()
      assert {:error, {:unreachable, :down}} = Register.init()

      MemoryStore.reset()
      assert :ok = Register.init()
      assert :ok = Register.preflight()
      MemoryStore.unlock()
      assert {:error, :register_not_protected} = Register.preflight()
      Drill.close()
    end

    test "a deploy asks before it migrates: without the tables it is a first use, or an old copy once the register was used",
         _ctx do
      Drill.undo_migrations()
      refute Ledger.migrated?()
      assert {:error, :register_uninitialized} = Register.preflight()
      assert :ok = Register.init()
      assert :ok = Register.preflight()
      assert {:first_use, _line} = Register.compare()
      refute Ledger.migrated?()

      Drill.migrate()
      assert gate() == :open
      assert :ok = Register.sync()
      assert :ok = Register.preflight()

      Drill.undo_migrations()
      assert {:error, :restore_needed} = Register.preflight()

      Drill.migrate()
      assert {:ok, %{reopen: true}} = Restore.reconcile()
      assert {:error, :restored_copy} = Register.preflight()
      assert :ok = Register.reopen(~U[2000-01-01 00:00:00Z])
      assert :ok = Register.preflight()
      assert gate() == :open
      Drill.close()
    end

    test "a database from before the register, over one already in use, is an old copy and not a first use",
         ctx do
      Drill.copy(ctx)
      Drill.register()
      account = Fixtures.google_account()
      Drill.restore_elsewhere(ctx)
      assert Repo.get(Account, account.id) == nil
      assert gate() == {:held, :restore_needed}
      assert {:ok, %{replayed: 0, reopen: true}} = Restore.reconcile()
      assert gate() == {:held, :restored_copy}
      Drill.close()
    end
  end

  describe "with the register down" do
    setup :register

    test "a person who asks from the profile loses access, nothing is erased, others keep working, and it finishes on its own" do
      account = Fixtures.google_account()
      project = Fixtures.project(account, "Puente")
      other = Fixtures.google_account()
      MemoryStore.down()

      asked = quiet(fn -> Requests.erase_from_profile(account, Fixtures.reauth(account)) end)
      assert {:ok, %{status: "restricted"} = started} = asked
      receipt = RequestJSON.receipt(started)
      assert %{status: "restricted", confirmed: false, executed_at: nil} = receipt
      refute Map.has_key?(receipt.results, "ordered")
      assert %{is_active: false, restricted_at: %DateTime{}} = Repo.get!(Account, account.id)
      assert Repo.get(Project, project.id)
      assert RequestJSON.admin(started).ordered
      refute RequestJSON.admin(started).uncertain

      assert %Project{} = Fixtures.project(other, "Losa")
      assert Hold.open?()

      state = Enum.reduce(1..3, %{failures: 0, attempts: %{}}, fn _, state -> tick(state) end)
      assert state.failures == 3
      assert request(started.reference).status == "restricted"

      MemoryStore.up()
      state = tick(state)
      assert state.failures == 0
      done = request(started.reference)
      assert done.status == "executed"
      assert done.received_at == started.received_at
      assert Repo.get(Account, account.id) == nil
      assert Ledger.coverage(done) == "recorded"
      assert RequestJSON.receipt(done).confirmed
      assert Erasure.waiting() == []
      assert intents(started.reference) == 1
      Drill.close()
    end

    test "an execution an admin ordered finishes later in their name, audited once; a decision is taken back" do
      admin = StabileoRepo.Factory.insert(:admin)
      %{account: person} = Fixtures.populated()
      Fixtures.ai_payment(person, "paid")
      started = restrict(person)
      MemoryStore.down()

      assert {:error, {:ledger_unavailable, {:unreachable, :down}}} =
               quiet(fn -> Erasure.execute(started, actor: admin) end)

      assert Repo.aggregate(AdminAction, :count) == 0
      MemoryStore.up()
      tick()
      waiting = request(started.reference)
      assert waiting.status == "needs_review"

      assert [%{action: "privacy.execute", admin_id: by, target_id: target}] =
               Repo.all(AdminAction)

      assert {by, target} == {admin.id, started.id}

      MemoryStore.down()

      assert {:error, {:ledger_unavailable, _}} =
               quiet(fn ->
                 Erasure.resolve_review(waiting, "ai_purchases", "keep", "legal_obligation")
               end)

      MemoryStore.up()
      tick()
      assert request(started.reference).status == "needs_review"
      assert Ledger.uncertain() == []

      assert {:ok, %{status: "executed"}} =
               Erasure.resolve_review(waiting, "ai_purchases", "keep", "legal_obligation")

      assert :ok = Register.compare()
      Drill.close()
    end

    test "a request is not closed as done until the register has it" do
      done = erase(Fixtures.google_account())
      finish_tasks(done)
      last_line = List.last(Ledger.rows())

      Repo.update_all(from(e in "privacy_ledger_entries", where: e.seq == ^last_line.seq),
        set: [published_at: nil]
      )

      {:ok, _} = Requests.record_delivery(done, :both, DateTime.utc_now(), "email")
      assert {:error, :register_pending} = Requests.close(done, "done", nil)
      assert :ok = Register.sync()
      assert {:ok, %{status: "closed"}} = Requests.close(done, "done", nil)
      Drill.close()
    end

    test "the health of the register turns to failing after a quarter of an hour, and back" do
      assert %{status: "ok", waiting: 0} = Register.status()
      MemoryStore.down()
      quiet(fn -> restrict(Fixtures.google_account()) end)
      assert %{status: "ok", waiting: 1} = Register.status()

      Repo.update_all("privacy_ledger_entries", set: [inserted_at: ~N[2026-01-01 00:00:00]])
      assert %{status: "failing"} = Register.status()

      assert with_log(fn -> Keeper.tick(%{failures: 0, attempts: %{}}) end) |> elem(1) =~
               "[critical]"

      MemoryStore.up()
      tick()
      assert %{status: "ok", waiting: 0} = Register.status()
      Drill.close()
    end

    test "attempts are spaced up to a quarter of an hour" do
      assert Enum.map(0..6, &Keeper.delay/1) ==
               [60, 120, 240, 480, 900, 900, 900] |> Enum.map(&(&1 * 1000))

      Drill.close()
    end
  end

  describe "cut in the middle" do
    setup :register

    test "before the commit nothing is erased, and the same operation goes on" do
      account = Fixtures.google_account()
      started = restrict(account)
      MemoryStore.fail(:put, :after, match: key(last() + 1), times: 1)

      assert {:error, {:ledger_unavailable, {:unreachable, :timeout}}} =
               quiet(fn -> Erasure.execute(started) end)

      assert Repo.get(Account, account.id)
      assert Map.has_key?(MemoryStore.objects(), key(last()))
      tick()
      assert request(started.reference).status == "executed"
      assert intents(started.reference) == 1
      assert :ok = Register.compare()
      Drill.close()
    end

    test "an order whose process died is finished by the node", _ctx do
      account = Fixtures.google_account()
      {:ok, started} = account |> Fixtures.verified_erasure() |> Erasure.restrict(order: true)
      assert Ledger.coverage(started) == "unconfirmed"
      tick()
      assert request(started.reference).status == "executed"
      assert Repo.get(Account, account.id) == nil
      Drill.close()
    end

    test "a write whose answer was lost is found, whether the storage says it exists or that it is locked" do
      for locked <- [true, false] do
        unless locked, do: MemoryStore.unlock()
        MemoryStore.fail(:put, :after, match: key(last() + 1), times: 1)
        started = quiet(fn -> restrict(Fixtures.google_account()) end)
        assert Ledger.coverage(started) == "unconfirmed"
        assert :ok = Register.sync()
        assert Ledger.coverage(started) == "recorded"
      end

      Drill.age_head()
      MemoryStore.fail(:put, :after, match: "head", times: 1)
      assert {:error, {:unreachable, :timeout}} = Register.sync()
      Drill.age_head()
      assert :ok = Register.sync()
      assert :ok = Register.compare()
      Drill.close()
    end

    test "an execution that fails for its own reasons is voided, tried no more and left to a person" do
      account = Fixtures.google_account()
      {:ok, started} = account |> Fixtures.verified_erasure() |> Erasure.restrict(order: true)
      Repo.insert!(%AdminAllowedEmail{email: account.email, is_active: true})
      state = tick()
      assert state.attempts[started.id] == 1
      assert Erasure.waiting() == []
      assert request(started.reference).status == "restricted"
      assert intents(started.reference) == 0

      Repo.delete_all(AdminAllowedEmail)
      MemoryStore.down()
      {:error, {:ledger_unavailable, _}} = quiet(fn -> Erasure.execute(started) end)
      Repo.insert!(%AdminAllowedEmail{email: account.email, is_active: true})
      MemoryStore.up()
      tick()
      assert Erasure.waiting() == []
      {:ok, entries} = Ledger.read()
      assert Enum.map(entries, & &1["phase"]) == ~w(done intent void)
      assert Ledger.uncertain() == []
      assert Repo.get(Account, account.id)
      Drill.close()
    end

    test "the same order from several processes at once erases once, with one line of each kind" do
      account = Fixtures.google_account()
      started = restrict(account)
      repo = Repo.get_dynamic_repo()

      results =
        1..3
        |> Enum.map(fn _ ->
          Task.async(fn ->
            Repo.put_dynamic_repo(repo)
            Erasure.execute(started)
          end)
        end)
        |> Task.await_many(60_000)

      assert Enum.all?(results, &match?({:ok, %{status: "executed"}}, &1))
      {:ok, entries} = Ledger.read()
      assert Enum.map(entries, & &1["phase"]) == ~w(done intent done)
      assert :ok = Register.compare()
      Drill.close()
    end
  end

  describe "an ordinary restart" do
    setup :register

    test "opens without the register, says so, and does not on a machine that started again",
         ctx do
      erase(Fixtures.google_account())
      MemoryStore.down()
      Hold.reset()
      {result, log} = with_log(fn -> Gate.run() end)
      assert {result, Hold.open?()} == {:open, true}
      assert log =~ "ordinary restart"
      assert %{status: "failing", problem: "unreachable"} = Register.status()

      Drill.reboot(ctx)
      assert gate() == {:held, :unreachable}
      refute Hold.open?()
      MemoryStore.up()
      tick()
      assert Hold.open?()
      assert %{status: "ok", problem: nil} = Register.status()
      Drill.close()
    end

    test "tolerates a register that lost entries or is another one, and writes nothing in it",
         ctx do
      erase(Fixtures.google_account())
      whole = MemoryStore.objects()

      for {damage, reason} <- [
            {&Map.delete(&1, key(2)), :register_incomplete},
            {&Map.delete(&1, key(3)), :register_incomplete},
            {&Map.delete(&1, "head"), :register_incomplete},
            {fn _ -> %{} end, :register_incomplete},
            {fn _ -> another_register() end, :register_incomplete},
            {&Map.put(&1, key(0), Ledger.genesis_line()), :register_foreign},
            {&Map.put(&1, "entries/other", "x"), :register_foreign},
            {&Map.put(&1, "head", "x"), :register_foreign}
          ] do
        damaged = damage.(whole)
        MemoryStore.replace(damaged)
        assert {reason, gate()} == {reason, :open}
        assert Register.status().problem == to_string(reason)

        if damaged["head"] != whole["head"] do
          Drill.age_head()
          assert {:error, _} = Register.sync()
          assert MemoryStore.objects() == damaged
        end

        Drill.reboot(ctx)
        assert {reason, gate()} == {reason, {:held, reason}}
        MemoryStore.replace(whole)
        assert {reason, gate()} == {reason, :open}
        Repo.update_all("privacy_register_state", set: [beat_at: DateTime.utc_now()])
        assert :ok = Register.sync()
      end

      Drill.close()
    end

    test "never tolerates two histories or an altered database" do
      erase(Fixtures.google_account())
      MemoryStore.update(key(2), &String.replace(&1, "restricted", "restrictex"))
      assert gate() == {:held, :register_conflict}

      Repo.update_all(from(e in "privacy_ledger_entries", where: e.seq == 1),
        set: [line: "x\ty\n"]
      )

      assert gate() == {:held, :ledger_tampered}
      Drill.close()
    end
  end

  describe "a copy that comes back" do
    setup [:register, :with_jobs]

    test "is known as such with nothing erased since, at any age, each time, until somebody reviews and reopens",
         ctx do
      Drill.backup(ctx)

      for _ <- 1..2 do
        Drill.restore_elsewhere(ctx)
        assert gate() == {:held, :restored_copy}
        assert {:error, {:review_cases_since, since}} = Register.reopen(DateTime.utc_now())
        assert gate() == {:held, :restored_copy}
        {:ok, since, _} = DateTime.from_iso8601(since)
        assert since == Register.state().beat_at
        assert :ok = Register.reopen(since)
        assert gate() == :open
        assert :ok = Register.sync()
      end

      Drill.close()
    end

    test "taken while the head was being written never opens over the note of this machine, until somebody reopens" do
      Repo.update_all(StabileoRepo.Schemas.PrivacyRegisterState, inc: [beats: -1])
      assert :ok = Register.compare()

      for _again <- 1..2 do
        assert gate() == {:held, :restored_copy}
        refute Hold.open?()
      end

      assert {:error, {:review_cases_since, _}} = Register.reopen(~U[2999-01-01 00:00:00Z])
      assert gate() == {:held, :restored_copy}
      assert :ok = Register.reopen(~U[2000-01-01 00:00:00Z])
      assert gate() == :open
      assert :ok = Register.sync()
      Drill.close()
    end

    test "cannot reopen with credentials that only read, and reconciling writes nothing outside",
         ctx do
      account = Fixtures.google_account()
      Drill.backup(ctx)
      erase(account)
      Drill.restore_elsewhere(ctx)
      MemoryStore.fail([:put, :delete], :refused)
      MemoryStore.forget_calls()
      assert {:ok, %{replayed: 1, reopen: true}} = Restore.reconcile()
      assert Repo.get(Account, account.id) == nil
      assert gate() == {:held, :restored_copy}

      assert MemoryStore.calls() |> Enum.map(&elem(&1, 0)) |> Enum.uniq() |> Enum.sort() == [
               :get,
               :list
             ]

      assert {:error, :refused} = Register.reopen(~U[2000-01-01 00:00:00Z])
      assert gate() == {:held, :restored_copy}
      Drill.close()
    end

    test "is noticed while the node is open, which closes and stops its jobs", ctx do
      Drill.backup(ctx)
      Drill.restore_elsewhere(ctx)
      Hold.open!()
      Drill.age_head()
      refute tick().failures == 0
      assert Hold.state() == {:held, :restored_copy}
      assert Oban.whereis(Oban) == nil
      Drill.close()
    end

    test "that wrote on its own before being noticed conflicts instead of mixing two histories",
         ctx do
      Drill.backup(ctx)
      erase(Fixtures.google_account())
      outside = MemoryStore.objects()
      Drill.restore_elsewhere(ctx)
      Hold.open!()
      {:error, _} = quiet(fn -> Fixtures.google_account() |> restrict() |> Erasure.execute() end)
      assert MemoryStore.objects() == outside
      assert gate() == {:held, :register_conflict}
      Drill.close()
    end

    test "on the machine that never published some lines gets them from its memory", ctx do
      account = Fixtures.google_account()
      Drill.backup(ctx)
      MemoryStore.down()

      {:ok, started} =
        quiet(fn -> Requests.erase_from_profile(account, Fixtures.reauth(account)) end)

      Drill.restore(ctx)
      assert Repo.get!(Account, account.id).is_active
      assert gate() == {:held, :unreachable}

      MemoryStore.up()
      assert gate() == {:held, :restore_needed}
      assert {:ok, %{replayed: 1}} = Restore.reconcile()
      assert %{is_active: false} = Repo.get!(Account, account.id)
      assert request(started.reference).status == "restricted"
      assert :ok = Register.reopen(~U[2000-01-01 00:00:00Z])
      assert gate() == :open
      assert :ok = Register.sync()
      assert :ok = Register.compare()
      Drill.close()
    end

    test "of one table alone is reconciled in place", _ctx do
      account = Fixtures.google_account()
      row = Repo.get!(Account, account.id)
      done = erase(account)
      Repo.insert!(%{row | id: account.id} |> Ecto.put_meta(state: :built))
      assert gate() == {:held, :restore_needed}
      assert {:ok, %{replayed: 1, reopen: false}} = Restore.reconcile()
      assert Repo.get(Account, account.id) == nil
      assert request(done.reference).status == "executed"
      assert gate() == :open
      Drill.close()
    end
  end

  describe "operating it" do
    setup :register

    test "the key changes without writing the old lines again" do
      first = erase(Fixtures.google_account())
      old = Drill.config()[:key]
      Drill.put(key: "another-privacy-register-key-of-32-bytes")
      assert gate() == {:held, :register_foreign}
      Drill.put(previous_keys: [old])
      assert gate() == :open
      second = erase(Fixtures.google_account())
      assert :ok = Register.compare()
      {:ok, entries} = Ledger.read()

      assert Enum.map(Ledger.latest(entries), & &1["reference"]) == [
               first.reference,
               second.reference
             ]

      Drill.close()
    end

    test "the whole ledger moves to a new bucket, also if it was cut half way, and never over another" do
      done = erase(Fixtures.google_account())
      assert {:error, :register_exists} = Register.rebuild()
      before = MemoryStore.objects()
      MemoryStore.reset()
      MemoryStore.fail(:put, {:unreachable, :down}, match: key(2))
      assert {:error, {:unreachable, :down}} = Register.rebuild()
      MemoryStore.up()
      assert :ok = Register.rebuild()

      assert Map.take(MemoryStore.objects(), Enum.map(0..3, &key/1)) ==
               Map.take(before, Enum.map(0..3, &key/1))

      assert :ok = Register.compare()
      assert Ledger.coverage(done) == "recorded"

      MemoryStore.replace(another_register())
      assert {:error, {:register_foreign, _}} = Register.rebuild()
      Drill.close()
    end

    test "a register of another environment is refused, whichever side is wrong", ctx do
      Drill.reboot(ctx)
      Drill.put(environment: "staging")
      assert gate() == {:held, :register_foreign}
      Drill.close()
    end

    test "the daily comparison keeps what it found for the health check" do
      erase(Fixtures.google_account())
      assert Retention.run().ledger == :ok
      MemoryStore.drop(key(2))
      assert quiet(fn -> Retention.run() end).ledger == :register_incomplete
      assert %{status: "failing", problem: "register_incomplete"} = Register.status()
      assert Hold.open?()
      Drill.close()
    end

    test "nothing written outside names a person" do
      %{account: person} = Fixtures.populated()
      erase(person)

      for {key, body} <- MemoryStore.objects(),
          secret <- [person.id, person.email, person.name],
          do: refute(key <> body =~ secret)

      Drill.close()
    end

    test "operator tasks say what is missing instead of guessing" do
      assert_raise RuntimeError, ~r/say_first_use/, fn -> Release.init_register() end
      assert_raise RuntimeError, ~r/say_current_database/, fn -> Release.rebuild_register() end
      Drill.close()
    end
  end

  defp intents(reference) do
    {:ok, entries} = Ledger.read()
    Enum.count(entries, &(&1["phase"] == "intent" and &1["reference"] == reference))
  end

  defp finish_tasks(request),
    do:
      Repo.update_all(
        from(t in "privacy_request_tasks", where: t.request_id == type(^request.id, :binary_id)),
        set: [status: "done"]
      )

  # The first line of a register created with the same key and environment, by another database.
  defp another_register do
    line = Ledger.genesis_line()
    %{key(0) => line, "entries/canary" => "canary\n"}
  end
end
