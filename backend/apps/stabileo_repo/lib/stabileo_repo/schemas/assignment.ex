defmodule StabileoRepo.Schemas.Assignment do
  @moduledoc "Stores the authored exercise. Student responses project its questions until reveal."

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.{Account, AssignmentAttempt}

  @type t :: %__MODULE__{}

  @reveals ~w(on_submit after_close)
  @max_exercise_bytes 262_144
  @editable [:title, :exercise, :duration_minutes, :opens_at, :closes_at, :reveal]

  schema "assignments" do
    field(:title, :string)
    field(:exercise, :map)
    field(:duration_minutes, :integer)
    field(:opens_at, :utc_datetime)
    field(:closes_at, :utc_datetime)
    field(:reveal, :string)
    field(:code, :string)

    belongs_to(:account, Account)
    has_many(:attempts, AssignmentAttempt)

    timestamps()
  end

  def reveals, do: @reveals
  def max_exercise_bytes, do: @max_exercise_bytes

  def create_changeset(assignment, attrs) do
    assignment
    |> cast(attrs, [:account_id, :code | @editable])
    |> validate_required([
      :account_id,
      :code,
      :title,
      :exercise,
      :duration_minutes,
      :opens_at,
      :reveal
    ])
    |> validate_format(:code, ~r/^[2-9A-HJ-NP-Z]{10}$/)
    |> validate_common()
    |> assoc_constraint(:account)
    |> unique_constraint(:code)
  end

  def update_changeset(assignment, attrs) do
    assignment
    |> cast(attrs, @editable)
    |> validate_required([:title, :exercise, :duration_minutes, :opens_at, :reveal])
    |> validate_common()
  end

  defp validate_common(changeset) do
    changeset
    |> update_change(:title, &String.trim/1)
    |> validate_required([:title])
    |> validate_length(:title, max: 120)
    |> validate_number(:duration_minutes, greater_than_or_equal_to: 1, less_than_or_equal_to: 600)
    |> validate_inclusion(:reveal, @reveals)
    |> validate_change(:exercise, fn :exercise, value ->
      cond do
        byte_size(Jason.encode!(value)) > @max_exercise_bytes -> [exercise: "is too large"]
        usable_exercise?(value) -> []
        true -> [exercise: "must identify an exercise or contain an authored model"]
      end
    end)
    |> validate_window()
  end

  def usable_exercise?(%{"stabileoExercise" => 1, "exercise" => %{"model" => model} = spec}) do
    names =
      case Map.get(spec, "params", %{}) do
        params when is_map(params) -> Map.get(params, "values", %{})
        _ -> nil
      end

    Enum.all?(~w(id title difficulty category), &nonblank?(spec[&1])) and
      is_map(names) and usable_model?(model, names) and
      StabileoRepo.ExerciseVariant.valid_definitions?(
        Map.get(spec, "params", %{}),
        length(model["supports"])
      ) and
      usable_questions?(spec, model) and
      (map_size(names) != 0 or StabileoRepo.ExerciseVariant.valid?(spec, 0))
  end

  def usable_exercise?(%{"stabileoExercise" => _}), do: false

  def usable_exercise?(%{"id" => id, "params" => ranges}) do
    nonblank?(id) and is_map(ranges) and
      Enum.all?(ranges, fn
        {_, [lo, hi]} -> is_number(lo) and is_number(hi) and lo <= hi
        _ -> false
      end)
  end

  def usable_exercise?(%{"id" => id}), do: nonblank?(id)
  def usable_exercise?(_), do: false

  @model_fields ~w(nodes elements supports profile fy nodalLoads distributedLoads hinges truss)

  defp usable_model?(
         %{"nodes" => [_ | _] = nodes, "elements" => [_ | _] = members, "supports" => supports} =
           model,
         names
       ) do
    n = length(nodes)
    m = length(members)

    Map.drop(model, @model_fields) == %{} and
      [
        {nodes, &point?(&1, names)},
        {members, &member?(&1, nodes)},
        {supports, &support?(&1, n)},
        {Map.get(model, "nodalLoads", []), &nodal_load?(&1, n, names)},
        {Map.get(model, "distributedLoads", []), &distributed_load?(&1, m, names)},
        {Map.get(model, "hinges", []), &hinge?(&1, m)},
        {Map.get(model, "truss", []), &index?(&1, m)}
      ]
      |> Enum.all?(fn {entries, valid?} -> rows?(entries, valid?) end)
  end

  defp usable_model?(_, _), do: false

  defp point?([x, y], names), do: coordinate?(x, names) and coordinate?(y, names)
  defp point?(_, _), do: false

  defp member?([a, b], nodes) do
    n = length(nodes)
    index?(a, n) and index?(b, n) and a != b and Enum.at(nodes, a) != Enum.at(nodes, b)
  end

  defp member?(_, _), do: false

  defp support?(%{"node" => id, "type" => type}, n),
    do: index?(id, n) and type in ~w(fixed pinned rollerX rollerY rollerZ guidedX guidedZ spring)

  defp support?(_, _), do: false

  defp nodal_load?(%{"node" => id} = row, n, names),
    do:
      index?(id, n) and Map.drop(row, ~w(node fx fy mz)) == %{} and
        Enum.any?(~w(fx fy mz), &Map.has_key?(row, &1)) and
        Enum.all?(Map.take(row, ~w(fx fy mz)), fn {_, value} -> coordinate?(value, names) end)

  defp nodal_load?(_, _, _), do: false

  defp distributed_load?(%{"element" => id, "qI" => start} = row, m, names),
    do:
      index?(id, m) and Map.drop(row, ~w(element qI qJ)) == %{} and coordinate?(start, names) and
        coordinate?(Map.get(row, "qJ", start), names)

  defp distributed_load?(_, _, _), do: false

  defp hinge?(%{"element" => id, "end" => side}, m),
    do: index?(id, m) and side in ["start", "end"]

  defp hinge?(_, _), do: false
  defp index?(value, count), do: is_integer(value) and value >= 0 and value < count
  defp rows?(rows, check), do: is_list(rows) and Enum.all?(rows, check)

  defp valid_dofs?("auto"), do: true
  defp valid_dofs?([_ | _] = dofs), do: Enum.all?(dofs, &(&1 in ~w(Rx Ry M)))
  defp valid_dofs?(_), do: false

  defp answer?(%{"kind" => "literal", "value" => value}, _), do: is_number(value)

  defp answer?(%{"kind" => "scaled", "factor" => factor, "of" => inner}, m),
    do: is_number(factor) and answer?(inner, m)

  defp answer?(%{"kind" => kind, "element" => id, "t" => t} = row, m)
       when kind in ["at", "stress"] do
    index?(id, m) and is_number(t) and t >= 0 and t <= 1 and
      if(kind == "at",
        do: row["force"] in ~w(axial shear moment),
        else: row["measure"] in ~w(sigmaMin sigmaMax tauMax vonMises)
      )
  end

  defp answer?(%{"kind" => kind, "force" => force} = row, m) when kind in ["maxAbs", "extreme"] do
    force in ~w(axial shear moment) and (kind == "maxAbs" or row["sign"] in ~w(min max)) and
      (not Map.has_key?(row, "elements") or
         (row["elements"] != [] and rows?(row["elements"], &index?(&1, m))))
  end

  defp answer?(_, _), do: false

  defp kinematic?(%{"classification" => type} = row) when type in ~w(isostatic hyperstatic) do
    degree = row["degree"]

    not Map.has_key?(row, "degree") or
      (is_integer(degree) and if(type == "isostatic", do: degree == 0, else: degree > 0))
  end

  defp kinematic?(_), do: false

  defp numeric_question?(row, prompt, members) do
    nonblank?(row[prompt]) and is_binary(row["unit"]) and answer?(row["answer"], members) and
      unit_of(row["answer"]) in [nil, row["unit"]]
  end

  defp unit_of(%{"kind" => "stress"}), do: "MPa"
  defp unit_of(%{"force" => "moment"}), do: "kN·m"
  defp unit_of(%{"force" => force}) when force in ~w(axial shear), do: "kN"
  defp unit_of(_), do: nil

  defp usable_questions?(spec, model) do
    n = length(model["nodes"])
    m = length(model["elements"])

    fields = [
      {"supports",
       fn row ->
         nonblank?(row["label"]) and index?(row["nodeIndex"], n) and
           valid_dofs?(row["dofs"])
       end},
      {"characteristics", &numeric_question?(&1, "label", m)},
      {"diagramQuestions", &numeric_question?(&1, "question", m)},
      {"diagramShapeQuestions",
       fn row ->
         row["diagram"] in ~w(N V M) and
           row["correct"] in ~w(auto zero constant linear quadratic cubic)
       end},
      {"diagramSketchQuestions",
       fn row -> row["diagram"] in ~w(N V M D) and index?(Map.get(row, "elementIndex", 0), m) end}
    ]

    Enum.all?(fields, fn {group, valid?} ->
      rows?(Map.get(spec, group, []), &(is_map(&1) and valid?.(&1)))
    end) and
      (not Map.has_key?(spec, "kinematicQuestion") or kinematic?(spec["kinematicQuestion"]))
  end

  def usable_variant?(exercise, seed) do
    usable_exercise?(exercise) and
      case exercise do
        %{"stabileoExercise" => 1, "exercise" => spec} ->
          StabileoRepo.ExerciseVariant.valid?(spec, seed)

        _ ->
          true
      end
  end

  defp coordinate?(value, names), do: StabileoRepo.ExerciseVariant.syntax?(value, names)

  defp nonblank?(value), do: is_binary(value) and String.trim(value) != ""

  defp validate_window(changeset) do
    opens_at = get_field(changeset, :opens_at)
    closes_at = get_field(changeset, :closes_at)

    cond do
      closes_at && opens_at && DateTime.compare(closes_at, opens_at) != :gt ->
        add_error(changeset, :closes_at, "must be after opens_at")

      get_field(changeset, :reveal) == "after_close" and is_nil(closes_at) ->
        add_error(changeset, :closes_at, "is required when results show after closing")

      true ->
        changeset
    end
  end

  @doc false
  def validate_json_size(changeset, field, max) do
    validate_change(changeset, field, fn ^field, value ->
      if byte_size(Jason.encode!(value)) > max, do: [{field, "is too large"}], else: []
    end)
  end
end
