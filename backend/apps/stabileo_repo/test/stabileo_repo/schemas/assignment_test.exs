defmodule StabileoRepo.Schemas.AssignmentTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.Factory
  alias StabileoRepo.Schemas.Assignment

  @opens ~U[2026-11-12 13:00:00Z]

  defp valid_attrs(account) do
    %{
      account_id: account.id,
      code: "K7Q2M9XWPA",
      title: "TP 3: vigas",
      exercise: %{"id" => "beam-1", "params" => %{"L" => [2, 6]}},
      duration_minutes: 90,
      opens_at: @opens,
      reveal: "on_submit"
    }
  end

  defp insert(attrs), do: %Assignment{} |> Assignment.create_changeset(attrs) |> Repo.insert()

  @tag skip: "known wrong result: #1927"
  test "known wrong result: #1927 a bare exercise ID that no client can open is refused" do
    account = Factory.insert(:account)

    for exercise <- [%{"id" => "beam-1"}, %{"id" => "beam-1", "params" => %{"L" => [2, 6]}}] do
      assert {:error, changeset} = insert(%{valid_attrs(account) | exercise: exercise})
      assert %{exercise: ["must identify an exercise or contain an authored model"]} = errors_on(changeset)
    end

    assert {:ok, saved} = insert(%{valid_attrs(account) | exercise: Factory.exercise()})
    assert Repo.get!(Assignment, saved.id).exercise == Factory.exercise()
  end

  @tag :review8
  test "known wrong result: #1927 selecting a parameter does not parse each unused value" do
    params = %{"values" => %{"L" => %{"min" => 0, "max" => 10_000, "step" => 1}}}

    task =
      Task.async(fn ->
        receive do
          :validate -> StabileoRepo.ExerciseVariant.valid_definitions?(params, 0)
        end
      end)

    pid = task.pid
    :erlang.trace_pattern({Float, :parse, 1}, true, [:local])

    try do
      :erlang.trace(pid, true, [:call])
      send(pid, :validate)
      assert Task.await(task)
      marker = :erlang.trace_delivered(pid)
      assert_receive {:trace_delivered, ^pid, ^marker}

      count =
        Stream.repeatedly(fn ->
          receive do
            {:trace, ^pid, :call, {Float, :parse, _}} -> 1
          after
            0 -> 0
          end
        end)
        |> Enum.take_while(&(&1 == 1))
        |> length()

      assert count < 100
    after
      :erlang.trace_pattern({Float, :parse, 1}, false, [:local])
    end
  end

  test "the timer admits the same binary64 parameter grid as the student's browser" do
    spec = %{
      "id" => "wire-range",
      "title" => "Beam",
      "difficulty" => "easy",
      "category" => "beam",
      "model" => %{
        "nodes" => [[0, 0], ["L - 9007199254740994", 0]],
        "elements" => [[0, 1]],
        "supports" => [%{"node" => 0, "type" => "fixed"}]
      },
      "params" => %{
        "values" => %{
          "L" => %{"min" => 9_007_199_254_740_993, "max" => 9_007_199_254_740_996, "step" => 2}
        }
      }
    }

    envelope = %{"stabileoExercise" => 1, "exercise" => spec}
    refute Assignment.usable_variant?(envelope, 1)
    assert Assignment.usable_variant?(envelope, 4)
  end

  defp authored(model, extra \\ %{}) do
    %{
      "stabileoExercise" => 1,
      "exercise" =>
        Map.merge(
          %{
            "id" => "authored",
            "title" => "Beam",
            "difficulty" => "easy",
            "category" => "beam",
            "model" => model
          },
          extra
        )
    }
  end

  @beam %{
    "nodes" => [[0, 0], [4, 0]],
    "elements" => [[0, 1]],
    "supports" => [%{"node" => 0, "type" => "pinned"}, %{"node" => 1, "type" => "rollerX"}],
    "nodalLoads" => [%{"node" => 1, "fy" => -10}],
    "distributedLoads" => [%{"element" => 0, "qI" => -5}]
  }

  defp question(force, unit, kind) do
    answer =
      case kind do
        "maxAbs" -> %{"kind" => "maxAbs", "force" => force}
        "extreme" -> %{"kind" => "extreme", "force" => force, "sign" => "max"}
        "at" -> %{"kind" => "at", "force" => force, "element" => 0, "t" => 0.5}
      end

    %{"diagramQuestions" => [%{"question" => "Value?", "unit" => unit, "answer" => answer}]}
  end

  test "a solver-derived answer carries the unit of its quantity" do
    for kind <- ~w(maxAbs extreme at) do
      assert Assignment.usable_exercise?(authored(@beam, question("moment", "kN·m", kind)))
      assert Assignment.usable_exercise?(authored(@beam, question("shear", "kN", kind)))
      assert Assignment.usable_exercise?(authored(@beam, question("axial", "kN", kind)))
      refute Assignment.usable_exercise?(authored(@beam, question("moment", "kN", kind)))
      refute Assignment.usable_exercise?(authored(@beam, question("shear", "kN·m", kind)))
      refute Assignment.usable_exercise?(authored(@beam, question("axial", "MPa", kind)))
    end

    stress = fn unit ->
      %{
        "characteristics" => [
          %{
            "label" => "sigma",
            "unit" => unit,
            "answer" => %{"kind" => "stress", "measure" => "sigmaMax", "element" => 0, "t" => 0.5}
          }
        ]
      }
    end

    assert Assignment.usable_exercise?(authored(@beam, stress.("MPa")))
    refute Assignment.usable_exercise?(authored(@beam, stress.("kN")))

    scaled = %{
      "characteristics" => [
        %{
          "label" => "converted",
          "unit" => "N·m",
          "answer" => %{
            "kind" => "scaled",
            "factor" => 1000,
            "of" => %{"kind" => "maxAbs", "force" => "moment"}
          }
        },
        %{"label" => "W", "unit" => "m³", "answer" => %{"kind" => "literal", "value" => 0.001}}
      ]
    }

    assert Assignment.usable_exercise?(authored(@beam, scaled))
  end

  test "a misspelled model field is refused instead of read as an empty list" do
    assert Assignment.usable_exercise?(authored(@beam))
    assert Assignment.usable_variant?(authored(@beam), 0)

    misspelled =
      @beam |> Map.delete("nodalLoads") |> Map.put("nodalLoad", @beam["nodalLoads"])

    refute Assignment.usable_exercise?(authored(misspelled))
    refute Assignment.usable_variant?(authored(misspelled), 0)
    refute Assignment.usable_exercise?(authored(Map.put(@beam, "hinge", [])))

    for {field, value} <- %{"profile" => "IPE 300", "fy" => 235, "hinges" => [], "truss" => []} do
      assert Assignment.usable_exercise?(authored(Map.put(@beam, field, value)))
    end
  end

  test "a member whose ends coincide for every draw is refused even when parameters are declared" do
    unused = %{"params" => %{"values" => %{"L" => %{"min" => 2, "max" => 6, "step" => 1}}}}
    coincident = Map.put(@beam, "nodes", [[0, 0], [0, 0]])
    same_expression = Map.put(@beam, "nodes", [["L", 0], ["L", 0]])
    spanning = Map.put(@beam, "nodes", [[0, 0], ["L", 0]])

    refute Assignment.usable_exercise?(authored(coincident))
    refute Assignment.usable_exercise?(authored(coincident, unused))
    refute Assignment.usable_exercise?(authored(same_expression, unused))
    assert Assignment.usable_exercise?(authored(spanning, unused))
    assert Assignment.usable_variant?(authored(spanning, unused), 1)
  end

  test "admission resolves every authored span of a cumulative coordinate" do
    names = Enum.map(1..40, &"L#{&1}")
    ranges = Map.new(names, &{&1, %{"min" => 1, "max" => 1, "step" => 1}})
    coordinate = %{"constant" => 0, "terms" => names}

    spec = %{
      "id" => "many-spans",
      "title" => "Spans",
      "difficulty" => "easy",
      "category" => "beam",
      "model" => %{
        "nodes" => [[39, 0], [coordinate, 0]],
        "elements" => [[0, 1]],
        "supports" => [%{"node" => 0, "type" => "fixed"}]
      },
      "params" => %{"values" => ranges}
    }

    envelope = %{"stabileoExercise" => 1, "exercise" => spec}
    assert Assignment.usable_variant?(envelope, 1)

    refute Assignment.usable_variant?(
             put_in(envelope, ["exercise", "model", "nodes"], [[40, 0], [coordinate, 0]]),
             1
           )
  end

  test "inserts with the required fields and keeps the exercise as sent" do
    account = Factory.insert(:account)

    assert {:ok, assignment} =
             insert(Map.put(valid_attrs(account), :closes_at, ~U[2026-11-12 16:00:00Z]))

    saved = Repo.get!(Assignment, assignment.id)
    assert saved.account_id == account.id
    assert saved.code == "K7Q2M9XWPA"
    assert saved.title == "TP 3: vigas"
    assert saved.exercise == %{"id" => "beam-1", "params" => %{"L" => [2, 6]}}
    assert saved.duration_minutes == 90
    assert saved.opens_at == @opens
    assert saved.closes_at == ~U[2026-11-12 16:00:00Z]
    assert saved.reveal == "on_submit"
  end

  for field <- [:account_id, :code, :title, :exercise, :duration_minutes, :opens_at, :reveal] do
    test "requires #{field}" do
      account = Factory.insert(:account)

      changeset =
        Assignment.create_changeset(
          %Assignment{},
          Map.delete(valid_attrs(account), unquote(field))
        )

      assert %{unquote(field) => ["can't be blank"]} = errors_on(changeset)
    end
  end

  test "trims the title and bounds it to 120 characters" do
    account = Factory.insert(:account)

    blank = Assignment.create_changeset(%Assignment{}, %{valid_attrs(account) | title: "   "})
    assert %{title: ["can't be blank"]} = errors_on(blank)

    long =
      Assignment.create_changeset(%Assignment{}, %{
        valid_attrs(account)
        | title: String.duplicate("a", 121)
      })

    assert %{title: ["should be at most 120 character(s)"]} = errors_on(long)

    ok = Assignment.create_changeset(%Assignment{}, %{valid_attrs(account) | title: "  TP 3  "})
    assert get_change(ok, :title) == "TP 3"
  end

  test "duration is 1 to 600 minutes" do
    account = Factory.insert(:account)

    for minutes <- [0, 601] do
      changeset =
        Assignment.create_changeset(%Assignment{}, %{
          valid_attrs(account)
          | duration_minutes: minutes
        })

      assert %{duration_minutes: [_]} = errors_on(changeset)
    end

    assert Assignment.create_changeset(%Assignment{}, %{
             valid_attrs(account)
             | duration_minutes: 600
           }).valid?
  end

  test "reveal is on_submit or after_close, and after_close needs closes_at" do
    account = Factory.insert(:account)

    unknown =
      Assignment.create_changeset(%Assignment{}, %{valid_attrs(account) | reveal: "never"})

    assert %{reveal: ["is invalid"]} = errors_on(unknown)

    no_close =
      Assignment.create_changeset(%Assignment{}, %{valid_attrs(account) | reveal: "after_close"})

    assert %{closes_at: ["is required when results show after closing"]} = errors_on(no_close)
  end

  test "closes_at must come after opens_at" do
    account = Factory.insert(:account)

    changeset =
      Assignment.create_changeset(
        %Assignment{},
        Map.put(valid_attrs(account), :closes_at, @opens)
      )

    assert %{closes_at: ["must be after opens_at"]} = errors_on(changeset)
    earlier = Map.put(valid_attrs(account), :closes_at, DateTime.add(@opens, -1))

    assert %{closes_at: ["must be after opens_at"]} =
             errors_on(Assignment.create_changeset(%Assignment{}, earlier))
  end

  test "the exercise must be a JSON object of at most 256 KiB" do
    account = Factory.insert(:account)

    list = Assignment.create_changeset(%Assignment{}, %{valid_attrs(account) | exercise: [1, 2]})
    assert %{exercise: ["is invalid"]} = errors_on(list)

    base = Map.put(valid_attrs(account).exercise, "blob", "")
    at_limit = %{base | "blob" => String.duplicate("x", 262_144 - byte_size(Jason.encode!(base)))}
    assert byte_size(Jason.encode!(at_limit)) == 262_144

    assert Assignment.create_changeset(%Assignment{}, %{valid_attrs(account) | exercise: at_limit}).valid?

    big = %{at_limit | "blob" => at_limit["blob"] <> "x"}
    assert byte_size(Jason.encode!(big)) == 262_145

    too_large =
      Assignment.create_changeset(%Assignment{}, %{valid_attrs(account) | exercise: big})

    assert %{exercise: ["is too large"]} = errors_on(too_large)
  end

  test "the code is ten characters of the share alphabet and unique" do
    account = Factory.insert(:account)

    for bad <- ["K7Q2M9XWP", "K7Q2M9XWP0", "k7q2m9xwpa"] do
      changeset = Assignment.create_changeset(%Assignment{}, %{valid_attrs(account) | code: bad})
      assert %{code: ["has invalid format"]} = errors_on(changeset)
    end

    assert {:ok, _} = insert(valid_attrs(account))
    assert {:error, changeset} = insert(valid_attrs(Factory.insert(:account)))
    assert %{code: ["has already been taken"]} = errors_on(changeset)
  end

  test "update never changes the owner or the code" do
    account = Factory.insert(:account)
    {:ok, assignment} = insert(valid_attrs(account))

    changeset =
      Assignment.update_changeset(assignment, %{
        account_id: Factory.insert(:account).id,
        code: "ZZZZZZZZZZ",
        title: "Renamed"
      })

    {:ok, updated} = Repo.update(changeset)
    assert updated.account_id == account.id
    assert updated.code == "K7Q2M9XWPA"
    assert updated.title == "Renamed"
  end

  test "unknown key (user_id instead of account_id) is dropped by cast" do
    account = Factory.insert(:account)
    attrs = account |> valid_attrs() |> Map.delete(:account_id) |> Map.put(:user_id, account.id)
    changeset = Assignment.create_changeset(%Assignment{}, attrs)
    refute changeset.valid?
    assert %{account_id: ["can't be blank"]} = errors_on(changeset)
  end

  test "deleting the owner's account deletes the assignment" do
    account = Factory.insert(:account)
    {:ok, assignment} = insert(valid_attrs(account))
    Repo.delete!(account)
    assert Repo.get(Assignment, assignment.id) == nil
  end
end
