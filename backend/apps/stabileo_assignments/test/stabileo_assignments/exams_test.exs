defmodule StabileoAssignments.ExamsTest do
  use StabileoRepo.DataCase, async: true

  import Ecto.Query

  alias StabileoAssignments.{Assignments, Exams}
  alias StabileoRepo.{Factory, Features}
  alias StabileoRepo.Schemas.{Account, AssignmentAttempt}

  @opens ~U[2026-11-12 13:00:00Z]
  @closes ~U[2026-11-12 16:00:00Z]

  setup do
    {:ok, _} = Features.set_assignments_enabled(true)
    owner = Factory.insert(:account, name: "Prof. Pérez")
    %{owner: owner, student: Factory.insert(:account, name: "Ada")}
  end

  defp assignment(owner, overrides \\ %{}) do
    {:ok, {assignment, _}} =
      Assignments.create(
        owner,
        Map.merge(
          %{
            "title" => "TP 3",
            "exercise" => %{"id" => "beam-1"},
            "duration_minutes" => 90,
            "opens_at" => "2026-11-12T13:00:00Z",
            "closes_at" => "2026-11-12T16:00:00Z",
            "reveal" => "on_submit"
          },
          overrides
        ),
        @opens
      )

    assignment
  end

  defp at(minutes), do: DateTime.add(@opens, minutes, :minute)

  @tag skip: "known wrong result: #1927"
  @tag :review8
  test "known wrong result: #1927 the response serializes the latest committed answers", %{
    owner: owner,
    student: student
  } do
    a = assignment(owner)
    {:ok, {original, _} = row} = Exams.start(student, a.code, @opens)

    {:ok, {submitted, _}} =
      Exams.submit(student, original.id, %{"revision" => 0, "answers" => %{"r" => 2}}, at(1))

    assert {:ok, data} = Exams.student_response(row, fn -> at(2) end)
    assert data.revision == submitted.revision
    assert data.answers == submitted.answers
    assert data.closed and data.reveal_allowed
  end

  @tag skip: "known wrong result: #1927"
  @tag :review8
  test "known wrong result: #1927 the response clock finalizes the hand-in after grace", %{
    owner: owner,
    student: student
  } do
    a = assignment(owner)
    {:ok, {attempt, _} = row} = Exams.start(student, a.code, @opens)

    assert {:ok, open} =
             Exams.student_response(row, fn -> DateTime.add(attempt.deadline_at, 30) end)

    refute open.closed

    assert {:ok, closed} =
             Exams.student_response(row, fn -> DateTime.add(attempt.deadline_at, 31) end)

    assert closed.closed and closed.reveal_allowed
    assert closed.revision == open.revision + 1
    assert Repo.reload!(attempt).submitted_at == attempt.deadline_at
  end

  for kind <- [:nodal, :distributed, :deterministic] do
    @tag skip: "known wrong result: #1927"
    @tag :review8
    test "known wrong result: #1927 #{kind} validation precedes publication and start", %{
      owner: owner,
      student: student
    } do
      model = %{
        "nodes" => [[0, 0], [1, 0]],
        "elements" => [[0, 1]],
        "supports" => [%{"node" => 0, "type" => "fixed"}],
        "nodalLoads" => [%{"node" => 1, "fx" => 2, "fy" => -10}],
        "distributedLoads" => [%{"element" => 0, "qI" => 10, "qJ" => 0}]
      }

      envelope = fn m ->
        %{
          "stabileoExercise" => 1,
          "exercise" => %{
            "id" => "beam",
            "title" => "Beam",
            "difficulty" => "easy",
            "category" => "statics",
            "model" => m
          }
        }
      end

      invalid =
        case unquote(kind) do
          :nodal ->
            %{model | "nodalLoads" => [%{"node" => 1, "fx" => 2, "Fy" => -10}]}

          :distributed ->
            %{model | "distributedLoads" => [%{"element" => 0, "qI" => 10, "qj" => 0}]}

          :deterministic ->
            %{model | "nodes" => [[0, 0], ["1-1", 0]]}
        end

      a = assignment(owner, %{"exercise" => envelope.(model)})

      assert {:error, %Ecto.Changeset{}} =
               Assignments.update(owner, a.id, %{"exercise" => envelope.(invalid)})

      Repo.update_all(from(row in StabileoRepo.Schemas.Assignment, where: row.id == ^a.id),
        set: [exercise: envelope.(invalid)]
      )

      assert {:error, _} = Exams.start(student, a.code, @opens)
      refute Repo.exists?(from(t in AssignmentAttempt, where: t.assignment_id == ^a.id))
    end
  end

  describe "exam" do
    test "public facts and my attempt, found case-insensitively", %{
      owner: owner,
      student: student
    } do
      a = assignment(owner)
      assert {:ok, {found, found_owner, nil}} = Exams.exam(student, String.downcase(a.code))
      assert found.id == a.id
      assert found_owner.name == "Prof. Pérez"

      {:ok, {attempt, _}} = Exams.start(student, a.code, at(5))
      assert {:ok, {_, _, %AssignmentAttempt{id: id}}} = Exams.exam(student, a.code)
      assert id == attempt.id
    end

    test "unknown code, and a disabled owner's code, are not found", %{
      owner: owner,
      student: student
    } do
      a = assignment(owner)
      assert {:error, :not_found} = Exams.exam(student, "ZZZZZZZZZZ")
      Repo.update_all(from(x in Account, where: x.id == ^owner.id), set: [is_active: false])
      assert {:error, :not_found} = Exams.exam(student, a.code)
      assert {:error, :not_found} = Exams.start(student, a.code, at(5))
    end

    test "status follows the window", %{owner: owner} do
      a = assignment(owner)
      assert Exams.status(a, at(-1)) == "upcoming"
      assert Exams.status(a, at(0)) == "open"
      assert Exams.status(a, @closes) == "closed"
      assert Exams.status(%{a | closes_at: nil}, at(100_000)) == "open"
    end
  end

  @tag :regression_1927
  test "known wrong result: #1927 deadlines finalize the saved answers without a student request",
       %{owner: owner, student: student} do
    a = assignment(owner)
    {:ok, {t, _}} = Exams.start(student, a.code, @opens)

    {:ok, _} =
      Exams.save_answers(student, t.id, %{"answers" => %{"v" => 3}, "revision" => 0}, @opens)

    Assignments.purge_expired(DateTime.add(t.deadline_at, 30))
    refute Repo.get!(AssignmentAttempt, t.id).submitted_at
    Assignments.purge_expired(DateTime.add(t.deadline_at, 31))
    saved = Repo.get!(AssignmentAttempt, t.id)
    assert saved.submitted_at == t.deadline_at
    assert saved.answers == %{"v" => 3}
    assert {:ok, {_, %{submitted: 1}}} = Assignments.get(owner, a.id)
  end

  @tag :regression_1927
  test "known wrong result: #1927 retention preserves the entire writing window", %{
    owner: owner,
    student: student
  } do
    a = assignment(owner, %{"closes_at" => nil})

    Repo.update_all(from(row in StabileoRepo.Schemas.Assignment, where: row.id == ^a.id),
      set: [inserted_at: DateTime.add(@opens, -365, :day)]
    )

    {:ok, {t, _}} = Exams.start(student, a.code, @opens)
    assert Assignments.purge_expired(DateTime.add(t.deadline_at, 30)) == 0
    assert Assignments.purge_expired(DateTime.add(t.deadline_at, 31)) == 1
  end

  @tag :regression_1927
  test "known wrong result: #1927 score visibility follows the release window", %{
    owner: owner,
    student: student
  } do
    a = assignment(owner, %{"reveal" => "after_close"})
    {:ok, {t, _}} = Exams.start(student, a.code, @opens)
    {:ok, row} = Exams.submit(student, t.id, %{"revision" => 0, "client_score" => 1}, @opens)
    refute StabileoAssignments.AssignmentJSON.attempt(row, @closes).client_score

    assert StabileoAssignments.AssignmentJSON.attempt(row, DateTime.add(@closes, 31)).client_score ==
             1

    refute Map.has_key?(
             StabileoAssignments.AssignmentJSON.owner_attempt({elem(row, 0), student}),
             :client_score
           )
  end

  describe "start" do
    test "creates the attempt with a server seed and the deadline from the duration", %{
      owner: owner,
      student: student
    } do
      a = assignment(owner)
      assert {:ok, {attempt, assignment}} = Exams.start(student, a.code, at(5))
      assert assignment.exercise == %{"id" => "beam-1"}

      saved = Repo.get!(AssignmentAttempt, attempt.id)
      assert saved.account_id == student.id
      assert saved.assignment_id == a.id
      assert saved.started_at == at(5)
      assert saved.deadline_at == at(95)
      assert saved.seed in 0..4_294_967_295
      assert saved.answers == %{}
    end

    test "the deadline is closes_at when the duration would pass it", %{
      owner: owner,
      student: student
    } do
      a = assignment(owner)
      assert {:ok, {attempt, _}} = Exams.start(student, a.code, at(150))
      assert attempt.deadline_at == @closes
    end

    test "a second start returns the same attempt, even after closing", %{
      owner: owner,
      student: student
    } do
      a = assignment(owner)
      {:ok, {first, _}} = Exams.start(student, a.code, at(5))
      assert {:ok, {again, _}} = Exams.start(student, a.code, at(10))
      assert {again.id, again.seed, again.started_at} == {first.id, first.seed, first.started_at}
      assert {:ok, {late, _}} = Exams.start(student, a.code, at(500))
      assert late.id == first.id
      assert Repo.aggregate(AssignmentAttempt, :count) == 1
    end

    test "refuses before opens_at and after closes_at", %{owner: owner, student: student} do
      a = assignment(owner)
      assert {:error, :assignment_not_open} = Exams.start(student, a.code, at(-1))
      assert {:error, :assignment_closed} = Exams.start(student, a.code, @closes)
      assert Repo.aggregate(AssignmentAttempt, :count) == 0
    end

    test "editing the duration later does not move a started deadline", %{
      owner: owner,
      student: student
    } do
      a = assignment(owner)
      {:ok, {attempt, _}} = Exams.start(student, a.code, at(5))

      {:ok, _} =
        Assignments.update(owner, a.id, %{
          "duration_minutes" => 10,
          "closes_at" => "2026-11-12T13:30:00Z"
        })

      assert Repo.get!(AssignmentAttempt, attempt.id).deadline_at == at(95)
    end
  end

  describe "save_answers" do
    setup %{owner: owner, student: student} do
      a = assignment(owner)
      {:ok, {attempt, _}} = Exams.start(student, a.code, at(0))
      %{attempt: attempt}
    end

    test "stores the answers until the deadline plus the grace", %{
      student: student,
      attempt: attempt
    } do
      assert {:ok, {saved, _}} =
               Exams.save_answers(
                 student,
                 attempt.id,
                 %{"revision" => 0, "answers" => %{"r1" => "12"}},
                 DateTime.add(at(90), 30)
               )

      assert saved.answers == %{"r1" => "12"}
      assert Repo.get!(AssignmentAttempt, attempt.id).answers == %{"r1" => "12"}

      assert {:error, :attempt_closed} =
               Exams.save_answers(
                 student,
                 attempt.id,
                 %{"revision" => 0, "answers" => %{"r1" => "99"}},
                 DateTime.add(at(90), 31)
               )

      assert Repo.get!(AssignmentAttempt, attempt.id).answers == %{"r1" => "12"}
    end

    test "422 without answers or with a non-object", %{student: student, attempt: attempt} do
      assert {:error, {:validation, %{answers: ["can't be blank"]}}} =
               Exams.save_answers(student, attempt.id, %{}, at(1))

      assert {:error, changeset} =
               Exams.save_answers(
                 student,
                 attempt.id,
                 %{"revision" => 0, "answers" => [1]},
                 at(1)
               )

      assert %{answers: ["is invalid"]} = errors_on(changeset)
    end

    test "another account's attempt is not found", %{attempt: attempt} do
      assert {:error, :not_found} =
               Exams.save_answers(
                 Factory.insert(:account),
                 attempt.id,
                 %{"revision" => 0, "answers" => %{}},
                 at(1)
               )
    end
  end

  describe "submit" do
    setup %{owner: owner, student: student} do
      a = assignment(owner)
      {:ok, {attempt, _}} = Exams.start(student, a.code, at(0))

      {:ok, _} =
        Exams.save_answers(
          student,
          attempt.id,
          %{"revision" => 0, "answers" => %{"r1" => "autosaved"}},
          at(1)
        )

      %{attempt: attempt}
    end

    test "without answers submits the last autosave", %{student: student, attempt: attempt} do
      assert {:ok, {saved, _}} =
               Exams.submit(
                 student,
                 attempt.id,
                 %{"revision" => 1, "client_score" => 0.25},
                 at(2)
               )

      saved = Repo.get!(AssignmentAttempt, saved.id)
      assert saved.answers == %{"r1" => "autosaved"}
      assert saved.client_score == 0.25
      assert saved.submitted_at == at(2)
    end

    test "once: a second submit or autosave is attempt_submitted", %{
      student: student,
      attempt: attempt
    } do
      {:ok, _} =
        Exams.submit(
          student,
          attempt.id,
          %{"revision" => 1, "answers" => %{"r1" => "final"}},
          at(2)
        )

      assert {:error, :attempt_submitted} =
               Exams.submit(
                 student,
                 attempt.id,
                 %{"revision" => 0, "answers" => %{"r1" => "again"}},
                 at(3)
               )

      assert {:error, :attempt_submitted} =
               Exams.save_answers(
                 student,
                 attempt.id,
                 %{"revision" => 0, "answers" => %{"r1" => "again"}},
                 at(3)
               )

      saved = Repo.get!(AssignmentAttempt, attempt.id)
      assert saved.answers == %{"r1" => "final"}
      assert saved.submitted_at == at(2)
    end

    test "after the grace it is attempt_closed and the autosave stays", %{
      student: student,
      attempt: attempt
    } do
      assert {:error, :attempt_closed} =
               Exams.submit(
                 student,
                 attempt.id,
                 %{"revision" => 0, "answers" => %{"r1" => "late"}},
                 at(92)
               )

      saved = Repo.get!(AssignmentAttempt, attempt.id)
      assert saved.answers == %{"r1" => "autosaved"}
      assert saved.submitted_at == nil
    end

    test "422 on a score outside 0 to 1", %{student: student, attempt: attempt} do
      assert {:error, changeset} =
               Exams.submit(student, attempt.id, %{"revision" => 1, "client_score" => 3}, at(2))

      assert %{client_score: [_]} = errors_on(changeset)
      assert Repo.get!(AssignmentAttempt, attempt.id).submitted_at == nil
    end

    test "flag off", %{student: student, attempt: attempt} do
      {:ok, _} = Features.set_assignments_enabled(false)
      assert {:error, :assignments_disabled} = Exams.submit(student, attempt.id, %{}, at(2))
      assert {:error, :assignments_disabled} = Exams.get(student, attempt.id)
    end
  end

  describe "closed? and reveal_allowed?" do
    test "on_submit: once submitted, or once the deadline and grace pass", %{
      owner: owner,
      student: student
    } do
      a = assignment(owner)
      {:ok, {attempt, _}} = Exams.start(student, a.code, at(0))
      refute Exams.reveal_allowed?(a, attempt, at(60))
      refute Exams.closed?(attempt, DateTime.add(at(90), 30))
      assert Exams.reveal_allowed?(a, attempt, DateTime.add(at(90), 31))

      {:ok, {submitted, _}} = Exams.submit(student, attempt.id, %{"revision" => 0}, at(10))
      assert Exams.closed?(submitted, at(10))
      assert Exams.reveal_allowed?(a, submitted, at(10))
    end

    test "after_close: only once closes_at and the grace pass, submitted or not", %{
      owner: owner,
      student: student
    } do
      a = assignment(owner, %{"reveal" => "after_close"})
      {:ok, {attempt, _}} = Exams.start(student, a.code, at(0))
      {:ok, {submitted, _}} = Exams.submit(student, attempt.id, %{"revision" => 0}, at(10))
      refute Exams.reveal_allowed?(a, submitted, at(11))
      refute Exams.reveal_allowed?(a, submitted, DateTime.add(@closes, 30))
      assert Exams.reveal_allowed?(a, submitted, DateTime.add(@closes, 31))
    end

    test "after_close: an earlier closes_at waits for attempts already running", %{
      owner: owner,
      student: student
    } do
      a = assignment(owner, %{"reveal" => "after_close"})
      {:ok, {attempt, _}} = Exams.start(student, a.code, at(0))
      {:ok, {submitted, _}} = Exams.submit(student, attempt.id, %{"revision" => 0}, at(10))
      late = Factory.insert(:account, name: "Bea")
      {:ok, {running, _}} = Exams.start(late, a.code, at(60))
      assert running.deadline_at == at(150)

      moved = at(70)

      Repo.update_all(from(x in StabileoRepo.Schemas.Assignment, where: x.id == ^a.id),
        set: [closes_at: moved]
      )

      a = Repo.reload!(a)
      refute Exams.reveal_allowed?(a, submitted, DateTime.add(moved, 31))
      refute Exams.reveal_allowed?(a, submitted, DateTime.add(at(150), 30))
      assert Exams.reveal_allowed?(a, submitted, DateTime.add(at(150), 31))

      {:ok, _} = Exams.submit(late, running.id, %{"revision" => 0}, at(80))
      assert Exams.reveal_allowed?(a, submitted, DateTime.add(moved, 31))
    end
  end
end
