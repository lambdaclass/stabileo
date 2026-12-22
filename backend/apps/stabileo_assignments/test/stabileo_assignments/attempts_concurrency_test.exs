defmodule StabileoAssignments.AttemptsConcurrencyTest do
  use ExUnit.Case, async: false

  import Ecto.Query

  alias Ecto.Adapters.SQL.Sandbox
  alias StabileoAssignments.{Assignments, Exams}
  alias StabileoRepo.{Factory, Features, Repo, SystemSettings}
  alias StabileoRepo.Schemas.{Account, Assignment, AssignmentAttempt}

  setup do
    Sandbox.mode(Repo, :auto)
    {:ok, _} = Features.set_assignments_enabled(true)
    owner = Factory.insert(:account)
    student = Factory.insert(:account)

    on_exit(fn ->
      Sandbox.mode(Repo, :auto)

      Repo.delete_all(
        from(t in AssignmentAttempt, where: t.account_id in ^[owner.id, student.id])
      )

      Repo.delete_all(from(a in Account, where: a.id in ^[owner.id, student.id]))
      SystemSettings.delete("assignments_enabled")
      Sandbox.mode(Repo, :manual)
    end)

    %{owner: owner, student: student}
  end

  defp race(n, fun) do
    parent = self()

    tasks =
      for i <- 1..n do
        Task.async(fn ->
          send(parent, {:ready, self()})
          receive(do: (:go -> fun.(i)))
        end)
      end

    pids = for _ <- tasks, do: receive(do: ({:ready, pid} -> pid))
    Enum.each(pids, &send(&1, :go))
    Task.await_many(tasks, 15_000)
  end

  test "starts racing for one student return one attempt and one seed", %{
    owner: owner,
    student: student
  } do
    {:ok, {assignment, _}} =
      Assignments.create(owner, %{
        "title" => "Parcial",
        "exercise" => Factory.exercise(),
        "duration_minutes" => 60,
        "reveal" => "on_submit"
      })

    results = race(8, fn _ -> Exams.start(student, assignment.code) end)

    attempts = for {:ok, {attempt, _}} <- results, do: {attempt.id, attempt.seed}
    assert length(attempts) == 8
    assert [_one] = Enum.uniq(attempts)

    assert Repo.aggregate(
             from(t in AssignmentAttempt, where: t.assignment_id == ^assignment.id),
             :count
           ) == 1
  end

  @tag :regression_1927
  test "known wrong result: #1927 concurrent saves require the acknowledged revision", %{
    owner: owner,
    student: student
  } do
    {:ok, {a, _}} =
      Assignments.create(owner, %{
        "title" => "Exam",
        "exercise" => Factory.exercise(),
        "duration_minutes" => 10,
        "reveal" => "on_submit"
      })

    {:ok, {t, _}} = Exams.start(student, a.code)

    writes =
      race(2, fn i ->
        Exams.save_answers(student, t.id, %{"revision" => 0, "answers" => %{"v" => i}})
      end)

    assert [{:ok, {saved, _}}] = Enum.filter(writes, &match?({:ok, _}, &1))
    assert {:error, :stale_revision} in writes
    assert {:error, :stale_revision} = Exams.submit(student, t.id, %{"revision" => 0})
    assert {:ok, {handed, _}} = Exams.submit(student, t.id, %{"revision" => 1})
    assert handed.answers == saved.answers
  end

  test "known wrong result: #1927 deletion counts the start it waits for", %{
    owner: owner,
    student: student
  } do
    {:ok, {a, _}} =
      Assignments.create(owner, %{
        "title" => "Exam",
        "exercise" => Factory.exercise(),
        "duration_minutes" => 10,
        "reveal" => "on_submit"
      })

    {:ok, task} =
      Repo.transaction(fn ->
        {:ok, _} = Exams.start(student, a.code)

        {:ok, _} =
          Exams.submit(
            student,
            Repo.one!(from(t in AssignmentAttempt, where: t.assignment_id == ^a.id)).id,
            %{"revision" => 0}
          )

        deleting = Task.async(fn -> Assignments.delete(owner, a.id) end)

        assert Enum.any?(1..500, fn _ ->
                 %{rows: [[waiting]]} =
                   Repo.query!(
                     "SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE pg_backend_pid() = ANY(pg_blocking_pids(pid)))"
                   )

                 unless waiting, do: Process.sleep(10)
                 waiting
               end)

        deleting
      end)

    assert {:ok, {_, %{attempts: 1, submitted: 1}}} = Task.await(task)
  end

  test "a queued save and submit cannot cross the hand-in cutoff", %{
    owner: owner,
    student: student
  } do
    for write <- [&Exams.save_answers/3, &Exams.submit/3] do
      {:ok, {a, _}} =
        Assignments.create(owner, %{
          "title" => "Exam",
          "exercise" => Factory.exercise("beam"),
          "duration_minutes" => 10,
          "reveal" => "on_submit"
        })

      {:ok, {attempt, _}} = Exams.start(student, a.code)

      {:ok, task} =
        Repo.transaction(fn ->
          deadline = DateTime.utc_now() |> DateTime.truncate(:second) |> DateTime.add(-28)

          Repo.update_all(from(t in AssignmentAttempt, where: t.id == ^attempt.id),
            set: [deadline_at: deadline]
          )

          task =
            Task.async(fn ->
              write.(student, attempt.id, %{"revision" => 0, "answers" => %{"v" => "late"}})
            end)

          assert Enum.any?(1..500, fn _ ->
                   %{rows: [[waiting]]} =
                     Repo.query!(
                       "SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE pg_backend_pid() = ANY(pg_blocking_pids(pid)))"
                     )

                   unless waiting, do: Process.sleep(10)
                   waiting
                 end)

          cutoff = DateTime.add(deadline, Exams.grace_seconds() + 1)
          Process.sleep(max(0, DateTime.diff(cutoff, DateTime.utc_now(), :millisecond) + 1))
          task
        end)

      assert {:error, :attempt_closed} = Task.await(task)
      assert {:ok, {final, _}} = Exams.get(student, attempt.id)
      assert final.answers == %{}
      assert final.submitted_at == final.deadline_at
    end
  end

  test "creates racing at the limit stop at 100", %{owner: owner} do
    now = DateTime.utc_now() |> DateTime.truncate(:second)

    Repo.insert_all(
      Assignment,
      for i <- 1..99 do
        %{
          id: Ecto.UUID.generate(),
          account_id: owner.id,
          title: "T#{i}",
          exercise: Factory.exercise(),
          duration_minutes: 10,
          opens_at: now,
          reveal: "on_submit",
          code: "RACE" <> String.pad_leading(Integer.to_string(i), 6, "0"),
          inserted_at: now,
          updated_at: now
        }
      end
    )

    results =
      race(6, fn i ->
        Assignments.create(owner, %{
          "title" => "R#{i}",
          "exercise" => Factory.exercise(),
          "duration_minutes" => 10,
          "reveal" => "on_submit"
        })
      end)

    assert Enum.count(results, &match?({:ok, _}, &1)) == 1
    assert Enum.count(results, &(&1 == {:error, :assignment_limit_reached})) == 5
    assert Repo.aggregate(from(a in Assignment, where: a.account_id == ^owner.id), :count) == 100
  end
end
