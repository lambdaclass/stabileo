defmodule StabileoAssignments.AssignmentJSON do
  @moduledoc false

  alias StabileoAssignments.Exams

  def assignment({assignment, counts}) do
    %{
      id: assignment.id,
      code: assignment.code,
      title: assignment.title,
      duration_minutes: assignment.duration_minutes,
      opens_at: assignment.opens_at,
      closes_at: assignment.closes_at,
      reveal: assignment.reveal,
      attempt_count: counts.attempts,
      submitted_count: counts.submitted,
      inserted_at: assignment.inserted_at,
      updated_at: assignment.updated_at
    }
  end

  def full({assignment, _counts} = row),
    do: Map.put(assignment(row), :exercise, assignment.exercise)

  def owner_attempt({attempt, student}) do
    %{
      id: attempt.id,
      student: %{id: student.id, name: student.name, email: student.email},
      seed: attempt.seed,
      started_at: attempt.started_at,
      deadline_at: attempt.deadline_at,
      submitted_at: attempt.submitted_at,
      answers: attempt.answers
    }
  end

  def exam({assignment, owner, attempt}, now) do
    %{
      code: assignment.code,
      title: assignment.title,
      owner_name: owner.name,
      duration_minutes: assignment.duration_minutes,
      opens_at: assignment.opens_at,
      closes_at: assignment.closes_at,
      reveal: assignment.reveal,
      status: Exams.status(assignment, now),
      attempt: attempt && student_times(attempt),
      now: now
    }
  end

  defp student_times(attempt) do
    %{
      id: attempt.id,
      started_at: attempt.started_at,
      deadline_at: attempt.deadline_at,
      submitted_at: attempt.submitted_at
    }
  end

  def attempt({attempt, assignment}, now) do
    reveal = not is_nil(attempt.submitted_at) and Exams.reveal_allowed?(assignment, attempt, now)

    %{
      id: attempt.id,
      code: assignment.code,
      title: assignment.title,
      seed: attempt.seed,
      started_at: attempt.started_at,
      deadline_at: attempt.deadline_at,
      submitted_at: student_times(attempt).submitted_at,
      answers: attempt.answers,
      revision: attempt.revision,
      client_score: if(reveal, do: attempt.client_score),
      closed: not is_nil(attempt.submitted_at),
      reveal: assignment.reveal,
      closes_at: assignment.closes_at,
      reveal_allowed: reveal,
      exercise: if(reveal, do: assignment.exercise, else: questions(assignment.exercise)),
      now: now
    }
  end

  defp questions(%{"stabileoExercise" => 1, "exercise" => spec}) when is_map(spec) do
    fields =
      ~w(id title description difficulty category solverType model params sectionData freeBody)

    prompts =
      spec
      |> Map.take(fields)
      |> question_rows(spec, "supports", ~w(label nodeIndex dofs))
      |> question_rows(spec, "diagramSketchQuestions", ~w(diagram elementIndex))
      |> question_rows(spec, "characteristics", ~w(label unit))
      |> question_rows(spec, "diagramQuestions", ~w(question unit))
      |> question_rows(spec, "diagramShapeQuestions", ~w(diagram))

    prompts =
      if is_map(spec["kinematicQuestion"]),
        do: Map.put(prompts, "kinematicQuestion", %{}),
        else: prompts

    %{"stabileoExercise" => 1, "questionsOnly" => true, "exercise" => prompts}
  end

  defp questions(%{"id" => id, "params" => params}) when is_map(params) do
    ranges =
      for {name, [lo, hi]} <- params,
          is_number(lo) and is_number(hi),
          into: %{},
          do: {name, [lo, hi]}

    %{"id" => id, "params" => ranges}
  end

  defp questions(legacy) when is_map(legacy), do: Map.take(legacy, ["id"])
  defp questions(_), do: %{}

  defp question_rows(prompts, spec, key, fields) do
    case spec[key] do
      rows when is_list(rows) ->
        Map.put(prompts, key, for(row <- rows, is_map(row), do: Map.take(row, fields)))

      _ ->
        prompts
    end
  end
end
