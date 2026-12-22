defmodule StabileoPrivacy.ErasureConcurrencyTest do
  use ExUnit.Case, async: false

  import Ecto.Query

  alias Ecto.Adapters.SQL.Sandbox
  alias StabileoPrivacy.{Erasure, Fixtures, Requests}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, AssignmentAttempt, ErasedAccount, PrivacyRequest}

  setup do
    Sandbox.mode(Repo, :auto)

    on_exit(fn ->
      Sandbox.mode(Repo, :auto)
      Repo.delete_all(PrivacyRequest)
      Repo.delete_all(from(a in Account, where: like(a.email, "%@example.invalid")))
      Repo.delete_all(ErasedAccount)
      Sandbox.mode(Repo, :manual)
    end)

    :ok
  end

  defp track(accounts), do: accounts

  defp race(funs) do
    parent = self()

    tasks =
      for fun <- funs do
        Task.async(fn ->
          send(parent, {:ready, self()})
          receive(do: (:go -> fun.()))
        end)
      end

    pids = for _ <- tasks, do: receive(do: ({:ready, pid} -> pid))
    Enum.each(pids, &send(&1, :go))
    Task.await_many(tasks, 15_000)
  end

  test "eight profile requests at once leave one open erasure" do
    [account] = track([Fixtures.google_account()])

    results = race(for _ <- 1..8, do: fn -> Requests.create_profile_erasure(account) end)

    references = for {:ok, r} <- results, do: r.reference
    assert length(references) == 8
    assert [_one] = Enum.uniq(references)

    assert Repo.aggregate(from(r in PrivacyRequest, where: r.account_id == ^account.id), :count) ==
             1
  end

  test "an attempt racing the execution is either counted and kept, or refused; never deleted unseen" do
    for _round <- 1..5 do
      [teacher, student] = track([Fixtures.google_account(), Fixtures.google_account()])
      assignment = Fixtures.assignment(teacher)
      {:ok, request} = Requests.create_profile_erasure(teacher)
      {:ok, request} = Erasure.restrict(request)

      [executed, inserted] =
        race([
          fn -> Erasure.execute(request) end,
          fn ->
            try do
              {:ok, Fixtures.attempt(assignment, student)}
            rescue
              error in [Ecto.ConstraintError, Postgrex.Error] -> {:error, error}
            end
          end
        ])

      assert {:ok, done} = executed

      case inserted do
        {:ok, attempt} ->
          assert done.status == "needs_review"
          assert Repo.get(AssignmentAttempt, attempt.id)
          assert Repo.get(Account, teacher.id)

        {:error, _} ->
          assert done.status == "executed"
          assert Repo.get(Account, teacher.id) == nil
      end
    end
  end

  test "a project saved while the erasure runs either commits before it, and is erased, or fails" do
    [account] = track([Fixtures.google_account()])
    {:ok, request} = Requests.create_profile_erasure(account)
    {:ok, request} = Erasure.restrict(request)

    [executed, saved] =
      race([
        fn -> Erasure.execute(request) end,
        fn ->
          try do
            {:ok, Fixtures.project(account, "Late")}
          rescue
            error in [Ecto.ConstraintError, Postgrex.Error] -> {:error, error}
          end
        end
      ])

    assert {:ok, %{status: "executed"}} = executed
    assert Repo.get(Account, account.id) == nil

    case saved do
      {:ok, project} -> assert Repo.get(StabileoRepo.Schemas.Project, project.id) == nil
      {:error, _} -> :ok
    end
  end
end
