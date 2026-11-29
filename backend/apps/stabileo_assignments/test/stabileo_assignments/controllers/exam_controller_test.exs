defmodule StabileoAssignments.Controllers.ExamControllerTest do
  use StabileoAssignments.ConnCase, async: false

  import Ecto.Query

  alias StabileoAssignments.Assignments
  alias StabileoRepo.Features
  alias StabileoRepo.Schemas.{Assignment, AssignmentAttempt}

  @exam_keys ~w(attempt closes_at code duration_minutes now opens_at owner_name reveal status title)
  @attempt_keys ~w(answers client_score closed closes_at code deadline_at exercise id now reveal reveal_allowed revision seed started_at submitted_at title)

  setup do
    {:ok, _} = Features.set_assignments_enabled(true)
    owner = Factory.insert(:account, name: "Prof. Pérez")
    student = Factory.insert(:account, name: "Ada")

    {:ok, {assignment, _}} =
      Assignments.create(owner, %{
        "title" => "Parcial 1",
        "exercise" => Factory.exercise(),
        "duration_minutes" => 60,
        "reveal" => "on_submit"
      })

    %{assignment: assignment, token: log_in(student), student: student}
  end

  defp start(code, token), do: exam_request(:post, "/#{code}/start", %{}, token)

  defp shift(id, field, seconds) do
    Repo.update_all(from(t in AssignmentAttempt, where: t.id == ^id),
      set: [{field, DateTime.utc_now() |> DateTime.add(seconds) |> DateTime.truncate(:second)}]
    )
  end

  test "after-close answers and scores wait until the last deadline plus grace", %{
    assignment: a,
    token: token
  } do
    submitted = (start(a.code, token) |> json_body(200))["data"]["id"]
    other = log_in(Factory.insert(:account))
    outstanding = (start(a.code, other) |> json_body(200))["data"]["id"]
    path = "/attempts/#{submitted}"

    exam_request(:post, path <> "/submit", %{"revision" => 0, "client_score" => 0.5}, token)
    |> json_body(200)

    at = DateTime.utc_now() |> DateTime.truncate(:second)
    close = DateTime.add(at, -300)
    deadline = DateTime.add(close, 60)
    exercise = %{"id" => "beam-1", "private" => "marking"}

    Repo.update_all(from(x in Assignment, where: x.id == ^a.id),
      set: [
        opens_at: DateTime.add(close, -60),
        closes_at: close,
        reveal: "after_close",
        exercise: exercise
      ]
    )

    Repo.update_all(from(x in AssignmentAttempt, where: x.id == ^outstanding),
      set: [deadline_at: deadline]
    )

    for {offset, visible} <- [{29, false}, {30, false}, {31, true}] do
      server_time = DateTime.add(deadline, offset)

      conn =
        Plug.Test.conn(:get, path)
        |> put_req_header("authorization", "Bearer " <> token)
        |> put_req_header("accept", "application/json")
        |> put_private(:exam_clock, fn -> server_time end)

      data =
        (StabileoAssignments.ExamRouter.call(conn, StabileoAssignments.ExamRouter.init([]))
         |> json_body(200))["data"]

      assert data["reveal_allowed"] == visible
      assert data["exercise"] == if(visible, do: exercise, else: %{"id" => "beam-1"})
      assert data["client_score"] == if(visible, do: 0.5)
    end
  end

  @tag skip: "known wrong result: #1927"
  test "known wrong result: #1927 a key released on submit keeps the assignment on submit", %{
    assignment: a,
    token: token
  } do
    owner = log_in(Repo.get!(StabileoRepo.Schemas.Account, a.account_id))
    closes = DateTime.utc_now() |> DateTime.add(3600) |> DateTime.to_iso8601()
    switch = %{"reveal" => "after_close", "closes_at" => closes}
    id = (start(a.code, token) |> json_body(200))["data"]["id"]

    assert (request(:put, "/#{a.id}", switch, owner) |> json_body(200))["data"]["reveal"] ==
             "after_close"

    assert (request(:put, "/#{a.id}", %{"reveal" => "on_submit"}, owner) |> json_body(200))[
             "data"
           ]["reveal"] == "on_submit"

    exam_request(:post, "/attempts/#{id}/submit", %{"revision" => 0}, token) |> json_body(200)

    assert (request(:put, "/#{a.id}", switch, owner) |> json_body(409))["error"] ==
             "assignment_started"

    assert Repo.get!(Assignment, a.id).reveal == "on_submit"
  end

  test "a released after-close assignment cannot reopen or change disclosure policy", %{
    assignment: a,
    token: token
  } do
    id = (start(a.code, token) |> json_body(200))["data"]["id"]
    owner = log_in(Repo.get!(StabileoRepo.Schemas.Account, a.account_id))
    at = DateTime.utc_now() |> DateTime.truncate(:second)
    close = DateTime.add(at, -60)

    Repo.update_all(from(x in Assignment, where: x.id == ^a.id),
      set: [opens_at: DateTime.add(close, -600), closes_at: close, reveal: "after_close"]
    )

    shift(id, :deadline_at, -60)

    assert (exam_request(:get, "/attempts/#{id}", %{}, token)
            |> json_body(200))["data"]["reveal_allowed"]

    for attrs <- [
          %{"closes_at" => DateTime.to_iso8601(DateTime.add(at, 600))},
          %{"reveal" => "on_submit"}
        ] do
      assert (request(:put, "/#{a.id}", attrs, owner) |> json_body(409))["error"] ==
               "assignment_started"
    end

    assert (request(:put, "/#{a.id}", %{"title" => "Reviewed"}, owner)
            |> json_body(200))["data"]["title"] == "Reviewed"

    assert (start(a.code, log_in(Factory.insert(:account))) |> json_body(409))["error"] ==
             "assignment_closed"
  end

  test "known wrong result: #1927 a stored bare exercise ID starts no attempt", %{
    assignment: a,
    token: token
  } do
    for legacy <- [%{"id" => "beam-1"}, %{"id" => "beam-1", "params" => %{"L" => [7, 11]}}] do
      Repo.update_all(from(x in Assignment, where: x.id == ^a.id), set: [exercise: legacy])
      body = start(a.code, token) |> json_body(422)
      assert body["error"] == "validation_error"
      assert body["details"] == %{"exercise" => ["cannot be opened"]}

      assert Repo.aggregate(from(t in AssignmentAttempt, where: t.assignment_id == ^a.id), :count) ==
               0
    end

    Repo.update_all(from(x in Assignment, where: x.id == ^a.id),
      set: [exercise: Factory.exercise()]
    )

    data = (start(a.code, token) |> json_body(200))["data"]
    assert data["exercise"] == Map.put(Factory.exercise(), "questionsOnly", true)
    assert Repo.get!(AssignmentAttempt, data["id"]).assignment_id == a.id
  end

  test "GET /:code shows the public facts, never the exercise", %{assignment: a, token: token} do
    body = exam_request(:get, "/#{String.downcase(a.code)}", %{}, token) |> json_body(200)
    assert Enum.sort(Map.keys(body["data"])) == @exam_keys
    assert body["data"]["title"] == "Parcial 1"
    assert body["data"]["owner_name"] == "Prof. Pérez"
    assert body["data"]["status"] == "open"
    assert body["data"]["attempt"] == nil

    id = (start(a.code, token) |> json_body(200))["data"]["id"]
    after_start = exam_request(:get, "/#{a.code}", %{}, token) |> json_body(200)
    assert after_start["data"]["attempt"]["id"] == id

    assert Map.keys(after_start["data"]["attempt"]) |> Enum.sort() ==
             ~w(deadline_at id started_at submitted_at)
  end

  test "POST /:code/start answers the attempt with seed, deadline, clock and exercise", %{
    assignment: a,
    token: token,
    student: student
  } do
    data = (start(a.code, token) |> json_body(200))["data"]
    assert Enum.sort(Map.keys(data)) == @attempt_keys
    assert data["exercise"] == Map.put(Factory.exercise(), "questionsOnly", true)
    assert data["closed"] == false
    assert data["reveal_allowed"] == false
    assert data["answers"] == %{}

    saved = Repo.get!(AssignmentAttempt, data["id"])
    assert saved.account_id == student.id
    assert data["seed"] == saved.seed
    assert DateTime.diff(saved.deadline_at, saved.started_at, :minute) == 60

    again = (start(a.code, token) |> json_body(200))["data"]
    assert {again["id"], again["seed"]} == {data["id"], data["seed"]}
  end

  test "a writing attempt gets prompts and the revealed attempt gets its original marking key", %{
    assignment: a,
    token: token
  } do
    exercise = %{
      "id" => "beam",
      "title" => "Cantilever",
      "difficulty" => "easy",
      "category" => "beam",
      "model" => %{
        "nodes" => [[0, 0], [2, 0]],
        "elements" => [[0, 1]],
        "supports" => [%{"node" => 0, "type" => "fixed"}]
      },
      "kinematicQuestion" => %{"classification" => "hyperstatic", "degree" => 2},
      "diagramShapeQuestions" => [%{"diagram" => "M", "correct" => "quadratic"}],
      "characteristics" => [
        %{"label" => "stress", "unit" => "MPa", "answer" => %{"kind" => "literal", "value" => 7}}
      ],
      "diagramQuestions" => [
        %{"question" => "M?", "unit" => "kNm", "answer" => %{"kind" => "literal", "value" => 4}}
      ],
      "supports" => [%{"label" => "A", "nodeIndex" => 0, "dofs" => "auto", "answer" => 12}],
      "diagramSketchQuestions" => [%{"diagram" => "M", "elementIndex" => 0, "answer" => 42}],
      "authoredFrom" => %{"private" => true}
    }

    envelope = %{"stabileoExercise" => 1, "exercise" => exercise}
    Repo.update_all(from(x in Assignment, where: x.id == ^a.id), set: [exercise: envelope])
    writing = (start(a.code, token) |> json_body(200))["data"]
    visible = writing["exercise"]["exercise"]
    assert visible["kinematicQuestion"] == %{}
    assert visible["diagramShapeQuestions"] == [%{"diagram" => "M"}]
    assert visible["characteristics"] == [%{"label" => "stress", "unit" => "MPa"}]
    assert visible["diagramQuestions"] == [%{"question" => "M?", "unit" => "kNm"}]
    assert visible["supports"] == [%{"label" => "A", "nodeIndex" => 0, "dofs" => "auto"}]
    assert visible["diagramSketchQuestions"] == [%{"diagram" => "M", "elementIndex" => 0}]
    refute Map.has_key?(visible, "authoredFrom")
    path = "/attempts/#{writing["id"]}"

    assert (exam_request(:get, path, %{}, token) |> json_body(200))["data"]["exercise"] ==
             writing["exercise"]

    closed =
      (exam_request(:post, path <> "/submit", %{"answers" => %{}, "revision" => 0}, token)
       |> json_body(200))["data"]

    assert closed["reveal_allowed"]
    assert closed["exercise"] == envelope
  end

  test "known wrong result: #1927 only answer objects may replace an autosave", %{
    assignment: a,
    token: token
  } do
    id = (start(a.code, token) |> json_body(200))["data"]["id"]
    path = "/attempts/#{id}"
    answers = %{"r" => "kept"}

    exam_request(:put, path <> "/answers", %{"answers" => answers, "revision" => 0}, token)
    |> json_body(200)

    for {method, suffix} <- [{:put, "/answers"}, {:post, "/submit"}],
        bad <- ["", " ", nil, [], 0, false] do
      exam_request(method, path <> suffix, %{"answers" => bad, "revision" => 1}, token)
      |> json_body(422)

      saved = Repo.get!(AssignmentAttempt, id)
      assert {saved.answers, saved.revision, saved.submitted_at} == {answers, 1, nil}
    end

    assert (exam_request(:post, path <> "/submit", %{"revision" => 1}, token)
            |> json_body(200))["data"]["answers"] == answers
  end

  test "409 assignment_not_open before opens_at and assignment_closed after closes_at", %{
    assignment: a,
    token: token
  } do
    Repo.update_all(from(x in Assignment, where: x.id == ^a.id),
      set: [opens_at: DateTime.utc_now() |> DateTime.add(3600) |> DateTime.truncate(:second)]
    )

    assert start(a.code, token) |> json_body(409) |> Map.get("error") == "assignment_not_open"

    Repo.update_all(from(x in Assignment, where: x.id == ^a.id),
      set: [
        opens_at: ~U[2026-01-01 00:00:00Z],
        closes_at: DateTime.utc_now() |> DateTime.add(-60) |> DateTime.truncate(:second)
      ]
    )

    assert start(a.code, token) |> json_body(409) |> Map.get("error") == "assignment_closed"
    assert Repo.aggregate(AssignmentAttempt, :count) == 0
  end

  test "PUT answers, then submit, then both are attempt_submitted", %{assignment: a, token: token} do
    id = (start(a.code, token) |> json_body(200))["data"]["id"]

    saved =
      exam_request(
        :put,
        "/attempts/#{id}/answers",
        %{"revision" => 0, "answers" => %{"r1" => "12"}},
        token
      )
      |> json_body(200)

    assert saved["data"]["answers"] == %{"r1" => "12"}

    stale =
      exam_request(
        :put,
        "/attempts/#{id}/answers",
        %{"revision" => 0, "answers" => %{"r1" => "99"}},
        token
      )
      |> json_body(409)

    assert stale["error"] == "stale_revision"
    assert Repo.get!(AssignmentAttempt, id).answers == %{"r1" => "12"}

    submitted =
      exam_request(
        :post,
        "/attempts/#{id}/submit",
        %{"revision" => 1, "client_score" => 0.5},
        token
      )
      |> json_body(200)

    assert submitted["data"]["submitted_at"]
    assert submitted["data"]["closed"] == true
    assert submitted["data"]["reveal_allowed"] == true
    assert submitted["data"]["answers"] == %{"r1" => "12"}

    again = exam_request(:post, "/attempts/#{id}/submit", %{}, token) |> json_body(409)
    assert again["error"] == "attempt_submitted"

    late =
      exam_request(
        :put,
        "/attempts/#{id}/answers",
        %{"revision" => 0, "answers" => %{"r1" => "x"}},
        token
      )
      |> json_body(409)

    assert late["error"] == "attempt_submitted"
    saved = Repo.get!(AssignmentAttempt, id)
    assert saved.answers == %{"r1" => "12"}
    assert saved.client_score == 0.5
  end

  test "past the deadline and grace: 409 attempt_closed, the autosave stays, the attempt reads closed",
       %{assignment: a, token: token} do
    id = (start(a.code, token) |> json_body(200))["data"]["id"]

    exam_request(
      :put,
      "/attempts/#{id}/answers",
      %{"revision" => 0, "answers" => %{"r1" => "kept"}},
      token
    )
    |> json_body(200)

    shift(id, :deadline_at, -31)

    for {method, suffix} <- [{:put, "answers"}, {:post, "submit"}] do
      body =
        exam_request(
          method,
          "/attempts/#{id}/#{suffix}",
          %{"revision" => 1, "answers" => %{"r1" => "late"}},
          token
        )
        |> json_body(409)

      assert body["error"] == "attempt_closed"
      saved = Repo.get!(AssignmentAttempt, id)
      assert {saved.revision, saved.answers, saved.submitted_at} == {1, %{"r1" => "kept"}, nil}
    end

    read = exam_request(:get, "/attempts/#{id}", %{}, token) |> json_body(200)
    assert read["data"]["closed"] == true
    assert read["data"]["reveal_allowed"] == true
    assert read["data"]["submitted_at"] == read["data"]["deadline_at"]
  end

  test "the first student read after grace reports the deadline as the hand-in", %{
    assignment: a,
    token: token
  } do
    id = (start(a.code, token) |> json_body(200))["data"]["id"]
    shift(id, :deadline_at, -31)
    summary = (exam_request(:get, "/#{a.code}", %{}, token) |> json_body(200))["data"]["attempt"]
    assert summary["submitted_at"] == summary["deadline_at"]
    detail = (exam_request(:get, "/attempts/#{id}", %{}, token) |> json_body(200))["data"]
    assert detail["submitted_at"] == summary["deadline_at"]
    assert detail["closed"] and detail["reveal_allowed"]
  end

  test "student writes return the time after the acknowledged write", %{
    assignment: a,
    token: token
  } do
    handler = {__MODULE__, make_ref()}
    prefix = Repo.config()[:telemetry_prefix]

    :ok =
      :telemetry.attach(handler, prefix ++ [:query], &__MODULE__.delay_write_response/4, self())

    on_exit(fn -> :telemetry.detach(handler) end)

    started = (start(a.code, token) |> json_body(200))["data"]
    assert_response_clock(started)
    id = started["id"]

    for {method, suffix, revision} <- [{:put, "answers", 0}, {:post, "submit", 1}] do
      data =
        exam_request(
          method,
          "/attempts/#{id}/#{suffix}",
          %{"revision" => revision, "answers" => %{}},
          token
        )
        |> json_body(200)

      assert_response_clock(data["data"])
    end
  end

  def delay_write_response(_event, _measurements, metadata, pid) do
    if self() == pid and metadata[:source] == "assignment_attempts" and
         String.starts_with?(metadata.query, ["INSERT", "UPDATE"]) do
      Process.sleep(1_010)
      send(pid, {:written_at, DateTime.utc_now() |> DateTime.truncate(:second)})
    end
  end

  defp assert_response_clock(data) do
    assert_received {:written_at, written_at}
    {:ok, reported, 0} = DateTime.from_iso8601(data["now"])
    assert DateTime.compare(reported, written_at) != :lt
  end

  test "422 with the failing field", %{assignment: a, token: token} do
    id = (start(a.code, token) |> json_body(200))["data"]["id"]

    missing = exam_request(:put, "/attempts/#{id}/answers", %{}, token) |> json_body(422)
    assert missing["details"] == %{"answers" => ["can't be blank"]}

    score =
      exam_request(
        :post,
        "/attempts/#{id}/submit",
        %{"revision" => 0, "client_score" => 2},
        token
      )
      |> json_body(422)

    assert score["error"] == "validation_error"
    assert [_] = score["details"]["client_score"]
    assert Repo.get!(AssignmentAttempt, id).submitted_at == nil
  end

  test "404 for an unknown code and for another account's attempt", %{assignment: a, token: token} do
    assert exam_request(:get, "/ZZZZZZZZZZ", %{}, token) |> json_body(404) |> Map.get("error") ==
             "not_found"

    assert start("ZZZZZZZZZZ", token) |> json_body(404) |> Map.get("error") == "not_found"

    id = (start(a.code, token) |> json_body(200))["data"]["id"]
    other = log_in(Factory.insert(:account))

    for {method, path, params} <- [
          {:get, "/attempts/#{id}", %{}},
          {:put, "/attempts/#{id}/answers", %{"revision" => 0, "answers" => %{"r1" => "theirs"}}},
          {:post, "/attempts/#{id}/submit", %{}}
        ] do
      assert exam_request(method, path, params, other) |> json_body(404) |> Map.get("error") ==
               "not_found"

      persisted = Repo.get!(AssignmentAttempt, id)
      assert {persisted.revision, persisted.answers, persisted.submitted_at} == {0, %{}, nil}
    end

    saved = Repo.get!(AssignmentAttempt, id)
    assert saved.answers == %{}
    assert saved.submitted_at == nil
  end

  test "403 assignments_disabled while the flag is off", %{assignment: a, token: token} do
    id = (start(a.code, token) |> json_body(200))["data"]["id"]
    {:ok, _} = Features.set_assignments_enabled(false)

    for {method, path} <- [
          {:get, "/#{a.code}"},
          {:post, "/#{a.code}/start"},
          {:get, "/attempts/#{id}"},
          {:put, "/attempts/#{id}/answers"},
          {:post, "/attempts/#{id}/submit"}
        ] do
      body =
        exam_request(method, path, %{"revision" => 0, "answers" => %{}}, token) |> json_body(403)

      assert body["error"] == "assignments_disabled"
    end
  end

  test "401 without a token", %{assignment: a} do
    assert exam_request(:get, "/#{a.code}") |> json_body(401) |> Map.get("error") ==
             "missing_token"

    assert start(a.code, nil) |> json_body(401) |> Map.get("error") == "missing_token"
  end

  test "expression overflow refuses start and literal underflow permits a valid beam", %{
    assignment: a,
    token: token
  } do
    spec = %{
      "id" => "extreme-literal",
      "title" => "Beam",
      "difficulty" => "easy",
      "category" => "beam",
      "model" => %{
        "nodes" => [[0, 0], [1, 0]],
        "elements" => [[0, 1]],
        "supports" => [%{"node" => 0, "type" => "fixed"}],
        "nodalLoads" => [%{"node" => 1, "fy" => "1e999"}]
      }
    }

    exercise = %{"stabileoExercise" => 1, "exercise" => spec}
    refute Assignment.usable_exercise?(exercise)
    Repo.update_all(from(x in Assignment, where: x.id == ^a.id), set: [exercise: exercise])
    assert (start(a.code, token) |> json_body(422))["details"]["exercise"]
    refute Repo.exists?(from(t in AssignmentAttempt, where: t.assignment_id == ^a.id))

    finite =
      put_in(exercise, ["exercise", "model", "nodalLoads"], [%{"node" => 1, "fy" => "1e-999 - 1"}])

    assert Assignment.usable_exercise?(finite)
    Repo.update_all(from(x in Assignment, where: x.id == ^a.id), set: [exercise: finite])
    assert start(a.code, token).status == 200
  end

  test "a timer is never allocated to coincident nodes or an undefined load in the assigned draw",
       %{assignment: a, token: token} do
    model = %{
      "nodes" => [[0, 0], ["L-L", 0]],
      "elements" => [[0, 1]],
      "supports" => [%{"node" => 0, "type" => "fixed"}]
    }

    spec = %{
      "id" => "draw",
      "title" => "Beam",
      "difficulty" => "easy",
      "category" => "beam",
      "model" => model,
      "params" => %{
        "values" => %{
          "L" => %{"min" => 0.1, "max" => 0.5, "step" => 0.1},
          "W" => %{"min" => 1, "max" => 3, "step" => 1}
        }
      }
    }

    envelope = fn spec -> %{"stabileoExercise" => 1, "exercise" => spec} end

    put = fn spec ->
      Repo.update_all(from(x in Assignment, where: x.id == ^a.id),
        set: [exercise: envelope.(spec)]
      )
    end

    valid = put_in(spec, ["model", "nodes"], [[0, 0], ["L", "W"]])

    for broken <- [
          spec,
          put_in(valid, ["model", "nodalLoads"], [%{"node" => 1, "fy" => "1 / (L-L)"}])
        ] do
      put.(broken)
      assert (start(a.code, token) |> json_body(422))["details"]["exercise"]
      refute Repo.exists?(from(t in AssignmentAttempt, where: t.assignment_id == ^a.id))
    end

    partial = envelope.(put_in(spec, ["model", "nodes"], [[0, 0], ["L - 0.2", "W - 1"]]))
    refute Assignment.usable_variant?(partial, 0)
    assert Assignment.usable_variant?(partial, 1)
    assert Assignment.usable_variant?(partial, 4_294_967_295)
    put.(valid)
    assert start(a.code, token).status in [200, 201]
  end

  test "publication and start refuse malformed parameters, symbols and question groups", %{
    assignment: a,
    token: token
  } do
    model = %{
      "nodes" => [[0, 0], ["L", 0]],
      "elements" => [[0, 1]],
      "supports" => [%{"node" => 0, "type" => "fixed"}]
    }

    spec = %{
      "id" => "symbolic",
      "title" => "Beam",
      "category" => "statics",
      "difficulty" => "easy",
      "model" => model,
      "params" => %{"values" => %{"L" => %{"min" => 4, "step" => 1, "max" => 6}}}
    }

    invalid_models = [
      Map.put(model, "nodalLoads", [%{"node" => 1, "Fy" => -10}]),
      %{model | "nodes" => [[0, 0], ["LL", 0]]},
      Map.put(model, "nodalLoads", [%{"node" => 1, "fy" => "-LL"}]),
      Map.put(model, "distributedLoads", [%{"element" => 0, "qI" => "1+*L"}])
    ]

    invalid_specs =
      [
        put_in(spec, ["params", "values", "L", "step"], 0),
        put_in(spec, ["params", "values", "L", "max"], 3),
        put_in(spec, ["params", "supportChoices"], [%{"support" => 1, "types" => ["fixed"]}]),
        put_in(spec, ["params", "supportChoices"], [%{"support" => 0, "types" => ["typo"]}])
      ] ++
        Enum.map(invalid_models, &Map.put(spec, "model", &1)) ++
        for {key, row} <- [
              {"supports", %{"label" => "A", "nodeIndex" => 2, "dofs" => ["Ry"]}},
              {"characteristics", %{"unit" => "kN"}},
              {"diagramQuestions", %{"unit" => "kN"}},
              {"diagramShapeQuestions", %{"diagram" => "X"}},
              {"diagramShapeQuestions", %{"diagram" => "M", "correct" => 42}},
              {"diagramQuestions",
               %{
                 "question" => "Moment?",
                 "unit" => "kNm",
                 "answer" => %{"kind" => "at", "element" => 1, "t" => 0, "force" => "moment"}
               }},
              {"characteristics",
               %{
                 "label" => "Peak",
                 "unit" => "kN",
                 "answer" => %{"kind" => "literal", "value" => "2"}
               }},
              {"diagramSketchQuestions", %{"diagram" => "M", "elementIndex" => 1}}
            ],
            value <- [false, [nil], [row]],
            do: Map.put(spec, key, value)

    invalid = Enum.map(invalid_specs, &%{"stabileoExercise" => 1, "exercise" => &1})

    for exercise <-
          invalid ++
            [
              %{"id" => "old", "params" => %{"L" => [7, "11"]}},
              %{"id" => "old", "params" => %{"L" => [11, 7]}}
            ] do
      refute Assignment.usable_exercise?(exercise)
      Repo.update_all(from(x in Assignment, where: x.id == ^a.id), set: [exercise: exercise])
      assert (start(a.code, token) |> json_body(422))["details"]["exercise"]
      refute Repo.exists?(from(t in AssignmentAttempt, where: t.assignment_id == ^a.id))
    end

    valid = put_in(spec, ["model", "nodes"], [[0, 0], ["1e-2 * (L + 2) / +3", 0]])
    valid = put_in(valid, ["model", "nodalLoads"], [%{"node" => 1, "fy" => 0}])
    envelope = %{"stabileoExercise" => 1, "exercise" => valid}
    assert Assignment.usable_exercise?(envelope)
    assert Assignment.usable_variant?(envelope, 0)
  end

  test "each student read persists the final hand-in before exposing it", %{
    assignment: a,
    token: token
  } do
    id = (start(a.code, token) |> json_body(200))["data"]["id"]

    for {method, path} <- [
          {:get, "/#{a.code}"},
          {:get, "/attempts/#{id}"},
          {:post, "/#{a.code}/start"}
        ] do
      shift(id, :deadline_at, -31)
      Repo.update_all(from(t in AssignmentAttempt, where: t.id == ^id), set: [submitted_at: nil])
      body = exam_request(method, path, %{}, token) |> json_body(200)
      data = body["data"]["attempt"] || body["data"]
      persisted = Repo.get!(AssignmentAttempt, id)
      assert persisted.submitted_at == persisted.deadline_at
      assert data["submitted_at"] == DateTime.to_iso8601(persisted.submitted_at)
    end
  end
end
