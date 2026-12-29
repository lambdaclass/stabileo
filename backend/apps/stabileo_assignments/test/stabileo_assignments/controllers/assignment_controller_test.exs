defmodule StabileoAssignments.Controllers.AssignmentControllerTest do
  use StabileoAssignments.ConnCase, async: false

  alias StabileoAssignments.Exams
  alias StabileoRepo.Features
  alias StabileoRepo.Schemas.{Assignment, AssignmentAttempt}

  @keys ~w(attempt_count closes_at code duration_minutes id inserted_at opens_at reveal submitted_count title updated_at)
  @attempt_keys ~w(answers deadline_at id seed started_at student submitted_at)

  setup do
    {:ok, _} = Features.set_assignments_enabled(true)
    owner = Factory.insert(:account, name: "Prof. Pérez")
    %{owner: owner, token: log_in(owner)}
  end

  defp body(overrides \\ %{}) do
    Map.merge(
      %{
        "title" => "TP 3: vigas",
        "exercise" => Factory.exercise(),
        "duration_minutes" => 90,
        "closes_at" => DateTime.utc_now() |> DateTime.add(3, :day) |> DateTime.to_iso8601(),
        "reveal" => "after_close"
      },
      overrides
    )
  end

  defp create(token, overrides \\ %{}),
    do: request(:post, "/", body(overrides), token) |> json_body(201) |> Map.fetch!("data")

  test "owner lists resume at the immutable row id", %{token: token} do
    existing = for _ <- 1..3, do: create(token)["id"]

    page = fn cursor ->
      request(:get, "/", %{"limit" => 1, "cursor" => cursor}, token) |> json_body(200)
    end

    first = page.("start")
    assert [row] = first["data"]
    assert row["id"] == Enum.min(existing)
    assert first["meta"]["next_cursor"] == row["id"]
    added = create(token)["id"]

    seen =
      Stream.unfold(Map.fetch!(first["meta"], "next_cursor"), fn
        nil ->
          nil

        cursor ->
          response = page.(cursor)

          case response["data"] do
            [] -> nil
            [entry] -> {entry["id"], Map.fetch!(response["meta"], "next_cursor")}
          end
      end)
      |> Enum.take(4)

    assert seen == Enum.sort(Enum.filter([added | existing], &(&1 > row["id"])))
  end

  test "a cursor page counts the rows remaining after its cursor", %{token: token} do
    ids = Enum.sort(for _ <- 1..3, do: create(token)["id"])

    meta = fn cursor ->
      request(:get, "/", %{"limit" => 2, "cursor" => cursor}, token)
      |> json_body(200)
      |> Map.fetch!("meta")
    end

    first = meta.("start")
    assert {first["total"], first["remaining"], first["next_cursor"]} == {3, 3, Enum.at(ids, 1)}
    last = meta.(first["next_cursor"])
    assert {last["total"], last["remaining"], last["next_cursor"]} == {3, 1, nil}
  end

  test "an attempt started between owner pages cannot displace existing attempts", %{token: token} do
    assignment = create(token)

    start = fn ->
      {:ok, {attempt, _assignment}} = Exams.start(Factory.insert(:account), assignment["code"])
      attempt.id
    end

    existing = for _ <- 1..3, do: start.()

    page = fn cursor ->
      request(:get, "/#{assignment["id"]}/attempts", %{"limit" => 1, "cursor" => cursor}, token)
      |> json_body(200)
    end

    first = page.("start")
    assert [row] = first["data"]
    assert row["id"] == Enum.min(existing)
    assert first["meta"]["next_cursor"] == row["id"]
    added = start.()

    rest =
      Stream.unfold(Map.fetch!(first["meta"], "next_cursor"), fn
        nil ->
          nil

        cursor ->
          response = page.(cursor)

          case response["data"] do
            [] -> nil
            [entry] -> {entry["id"], Map.fetch!(response["meta"], "next_cursor")}
          end
      end)
      |> Enum.take(4)

    assert rest == Enum.sort(Enum.filter([added | existing], &(&1 > row["id"])))
  end

  test "POST / creates and answers the assignment with its exercise", %{
    owner: owner,
    token: token
  } do
    data = create(token)
    assert Enum.sort(Map.keys(data)) == Enum.sort(["exercise" | @keys])
    assert data["title"] == "TP 3: vigas"
    assert data["exercise"] == Factory.exercise()
    assert data["code"] =~ ~r/^[2-9A-HJ-NP-Z]{10}$/
    assert data["attempt_count"] == 0
    assert data["reveal"] == "after_close"
    assert Repo.get!(Assignment, data["id"]).account_id == owner.id
  end

  test "GET / lists mine with counts and the limit; GET /:id adds the exercise", %{token: token} do
    data = create(token)
    create(log_in(Factory.insert(:account)))

    list = request(:get, "/", %{}, token) |> json_body(200)
    assert [row] = list["data"]
    assert Enum.sort(Map.keys(row)) == @keys
    assert list["meta"]["total"] == 1
    assert list["meta"]["max_assignments"] == 100

    show = request(:get, "/#{data["id"]}", %{}, token) |> json_body(200)
    assert show["data"]["exercise"]["exercise"]["id"] == "beam-1"
  end

  test "PUT /:id updates; 409 assignment_started on the exercise once started", %{token: token} do
    data = create(token)

    updated =
      request(:put, "/#{data["id"]}", %{"title" => "Recuperatorio"}, token) |> json_body(200)

    assert updated["data"]["title"] == "Recuperatorio"

    {:ok, _} = Exams.start(Factory.insert(:account), data["code"])

    body =
      request(:put, "/#{data["id"]}", %{"exercise" => %{"id" => "other"}}, token)
      |> json_body(409)

    assert body["error"] == "assignment_started"
    assert Repo.get!(Assignment, data["id"]).exercise["exercise"]["id"] == "beam-1"
  end

  test "DELETE /:id removes it and its attempts", %{token: token} do
    data = create(token)
    {:ok, {attempt, _}} = Exams.start(Factory.insert(:account), data["code"])

    deleted = request(:delete, "/#{data["id"]}", %{}, token) |> json_body(200)
    assert deleted["data"]["id"] == data["id"]
    assert deleted["data"]["attempt_count"] == 1
    assert Repo.get(Assignment, data["id"]) == nil
    assert Repo.get(AssignmentAttempt, attempt.id) == nil
  end

  test "GET /:id/attempts lists student identities, seeds and answers for independent grading", %{
    token: token
  } do
    data = create(token)
    student = Factory.insert(:account, name: "Ada", email: "ada-ctrl@example.com")
    {:ok, {attempt, _}} = Exams.start(student, data["code"])

    {:ok, _} =
      Exams.submit(student, attempt.id, %{
        "revision" => 0,
        "answers" => %{"r1" => "12"},
        "client_score" => 0.5
      })

    denied = request(:get, "/#{data["id"]}/attempts", %{}, log_in(student)) |> json_body(404)
    assert denied["error"] == "not_found"

    body = request(:get, "/#{data["id"]}/attempts", %{}, token) |> json_body(200)
    assert [row] = body["data"]
    assert Enum.sort(Map.keys(row)) == @attempt_keys

    assert row["student"] == %{
             "id" => student.id,
             "name" => "Ada",
             "email" => "ada-ctrl@example.com"
           }

    assert row["seed"] == attempt.seed
    assert row["answers"] == %{"r1" => "12"}
    refute Map.has_key?(row, "client_score")
    assert row["submitted_at"]
    assert body["meta"]["total"] == 1
  end

  test "a false opening is rejected on create and update", %{token: token} do
    invalid = %{"opens_at" => false}

    assert request(:post, "/", body(invalid), token)
           |> json_body(422)
           |> get_in(["details", "opens_at"])

    id = create(token, %{"opens_at" => nil})["id"]

    assert request(:put, "/#{id}", invalid, token)
           |> json_body(422)
           |> get_in(["details", "opens_at"])
  end

  test "a title can use the full grapheme limit with joined emoji", %{token: token} do
    title = String.duplicate("👩‍👩‍👧‍👦", 120)
    id = create(token, %{"title" => title})["id"]
    assert Repo.get!(Assignment, id).title == title

    assert request(:put, "/#{id}", %{"title" => title <> "a"}, token)
           |> json_body(422)
           |> get_in(["details", "title"])
  end

  test "update and delete count expired hand-ins on their first owner read", %{token: token} do
    for method <- [:put, :delete] do
      data = create(token)
      {:ok, {attempt, _}} = Exams.start(Factory.insert(:account), data["code"])
      deadline = DateTime.utc_now() |> DateTime.add(-60) |> DateTime.truncate(:second)
      attempt |> Ecto.Changeset.change(deadline_at: deadline) |> Repo.update!()
      row = request(method, "/#{data["id"]}", %{"title" => "Revised"}, token) |> json_body(200)
      assert row["data"]["submitted_count"] == 1
    end
  end

  test "rejects missing exercises and malformed authored envelopes before publication", %{
    token: token
  } do
    id = create(token)["id"]

    for invalid <- [
          %{},
          %{"id" => " "},
          %{"stabileoExercise" => 1, "exercise" => %{}},
          %{"stabileoExercise" => 1, "exercise" => %{"id" => "incomplete", "model" => %{}}}
        ] do
      for {method, path, attrs} <- [
            {:post, "/", body(%{"exercise" => invalid})},
            {:put, "/#{id}", %{"exercise" => invalid}}
          ] do
        result = request(method, path, attrs, token) |> json_body(422)
        assert [_ | _] = result["details"]["exercise"]
      end
    end
  end

  test "a published model must connect pairs of coordinates by valid indices", %{token: token} do
    model = %{
      "nodes" => [[0, 0], [2, 0]],
      "elements" => [[0, 1]],
      "supports" => [%{"node" => 0, "type" => "fixed"}]
    }

    spec = %{"id" => "a", "title" => "Beam", "difficulty" => "easy", "category" => "statics"}
    envelope = fn m -> %{"stabileoExercise" => 1, "exercise" => Map.put(spec, "model", m)} end
    valid = body(%{"exercise" => envelope.(model)})
    id = (request(:post, "/", valid, token) |> json_body(201))["data"]["id"]

    for broken <- [
          %{model | "nodes" => [%{"x" => 0}, [2, 0]]},
          %{model | "elements" => [[0, 2]]},
          %{model | "elements" => [[0, 0]]}
        ] do
      attrs = %{"exercise" => envelope.(broken)}
      assert (request(:put, "/#{id}", attrs, token) |> json_body(422))["details"]["exercise"]
      assert (request(:post, "/", body(attrs), token) |> json_body(422))["details"]["exercise"]
    end
  end

  test "publishes a span whose coordinate is drawn from the assignment parameters", %{
    token: token
  } do
    spec = %{
      "id" => "span",
      "title" => "Span",
      "category" => "statics",
      "difficulty" => "easy",
      "params" => %{"values" => %{"L" => %{"min" => 3, "max" => 5, "step" => 1}}},
      "model" => %{
        "nodes" => [[0, 0], ["L", 0]],
        "elements" => [[0, 1]],
        "supports" => [%{"node" => 0, "type" => "fixed"}]
      }
    }

    exercise = %{"stabileoExercise" => 1, "exercise" => spec}

    assert (request(:post, "/", body(%{"exercise" => exercise}), token)
            |> json_body(201))["data"]["exercise"] == exercise
  end

  test "refuses missing support arrays and out-of-model references in authored actions", %{
    token: token
  } do
    spec = %{"id" => "a", "title" => "Beam", "difficulty" => "easy", "category" => "statics"}
    model = %{"nodes" => [[0, 0], [2, 0]], "elements" => [[0, 1]]}

    for invalid <- [
          model,
          Map.put(model, "supports", [%{"node" => 2, "type" => "fixed"}]),
          Map.merge(model, %{"supports" => [], "nodalLoads" => [%{"node" => -1, "fy" => 1}]}),
          Map.merge(model, %{
            "supports" => [],
            "distributedLoads" => [%{"element" => 1, "qI" => 1}]
          })
        ] do
      envelope = %{"stabileoExercise" => 1, "exercise" => Map.put(spec, "model", invalid)}

      assert (request(:post, "/", body(%{"exercise" => envelope}), token)
              |> json_body(422))["details"]["exercise"]
    end
  end

  test "422 with the failing field", %{token: token} do
    body =
      request(:post, "/", body(%{"title" => " ", "closes_at" => nil}), token) |> json_body(422)

    assert body["error"] == "validation_error"
    assert body["details"]["title"] == ["can't be blank"]
    assert body["details"]["closes_at"] == ["is required when results show after closing"]
    assert Repo.aggregate(Assignment, :count) == 0
  end

  test "another account's assignment is a 404 on every route", %{token: token} do
    id = create(token)["id"]
    other = log_in(Factory.insert(:account))

    for {method, path, params} <- [
          {:get, "/#{id}", %{}},
          {:put, "/#{id}", %{"title" => "Mine now"}},
          {:delete, "/#{id}", %{}},
          {:get, "/#{id}/attempts", %{}}
        ] do
      body = request(method, path, params, other) |> json_body(404)
      assert body["error"] == "not_found"
    end

    assert request(:get, "/not-a-uuid", %{}, token) |> json_body(404) |> Map.get("error") ==
             "not_found"

    assert Repo.get!(Assignment, id).title == "TP 3: vigas"
  end

  test "403 assignments_disabled while the flag is off", %{token: token} do
    id = create(token)["id"]
    {:ok, _} = Features.set_assignments_enabled(false)

    for {method, path} <- [{:get, "/"}, {:post, "/"}, {:get, "/#{id}"}, {:delete, "/#{id}"}] do
      body =
        request(method, path, if(method == :get, do: %{}, else: body()), token) |> json_body(403)

      assert body["error"] == "assignments_disabled"
    end

    assert Repo.get(Assignment, id)
  end

  test "401 without a token" do
    body = request(:get, "/") |> json_body(401)
    assert body["error"] == "missing_token"
  end

  describe "rate limit" do
    setup do
      Application.put_env(:stabileo_utils, :rate_limit, true)
      StabileoUtils.RateLimit.reset()

      on_exit(fn ->
        Application.put_env(:stabileo_utils, :rate_limit, false)
        StabileoUtils.RateLimit.reset()
      end)
    end

    test "429 past 60 requests a minute from one account; another account goes on", %{
      token: token
    } do
      for _ <- 1..60, do: request(:get, "/", %{}, token) |> json_body(200)

      assert request(:get, "/", %{}, token) |> json_body(429) |> Map.get("error") ==
               "rate_limited"

      request(:get, "/", %{}, log_in(Factory.insert(:account))) |> json_body(200)
    end
  end
end
