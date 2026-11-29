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
      is_map(names) and usable_model?(model, names) and usable_questions?(spec, model)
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

  defp usable_model?(
         %{"nodes" => [_ | _] = nodes, "elements" => [_ | _] = members, "supports" => supports} =
           model,
         names
       ) do
    n = length(nodes)
    m = length(members)

    [
      {nodes, &point?(&1, names)},
      {members, &member?(&1, n)},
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
  defp member?([a, b], n), do: index?(a, n) and index?(b, n) and a != b
  defp member?(_, _), do: false

  defp support?(%{"node" => id, "type" => type}, n),
    do: index?(id, n) and type in ~w(fixed pinned rollerX rollerY rollerZ guidedX guidedZ spring)

  defp support?(_, _), do: false

  defp nodal_load?(%{"node" => id} = row, n, names),
    do:
      index?(id, n) and
        Enum.all?(Map.take(row, ~w(fx fy mz)), fn {_, value} -> coordinate?(value, names) end)

  defp nodal_load?(_, _, _), do: false

  defp distributed_load?(%{"element" => id, "qI" => start} = row, m, names),
    do:
      index?(id, m) and coordinate?(start, names) and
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

  defp usable_questions?(spec, model) do
    n = length(model["nodes"])
    m = length(model["elements"])

    fields = [
      {"supports",
       fn row ->
         nonblank?(row["label"]) and index?(row["nodeIndex"], n) and
           valid_dofs?(row["dofs"])
       end},
      {"characteristics", fn row -> nonblank?(row["label"]) and is_binary(row["unit"]) end},
      {"diagramQuestions", fn row -> nonblank?(row["question"]) and is_binary(row["unit"]) end},
      {"diagramShapeQuestions", fn row -> row["diagram"] in ~w(N V M) end},
      {"diagramSketchQuestions",
       fn row -> row["diagram"] in ~w(N V M D) and index?(Map.get(row, "elementIndex", 0), m) end}
    ]

    Enum.all?(fields, fn {group, valid?} ->
      rows?(Map.get(spec, group, []), &(is_map(&1) and valid?.(&1)))
    end) and (not Map.has_key?(spec, "kinematicQuestion") or is_map(spec["kinematicQuestion"]))
  end

  defp coordinate?(value, _) when is_number(value), do: true

  defp coordinate?(value, names) when is_binary(value) and byte_size(value) <= 200 do
    expr?(String.trim_leading(value, " "), names, :operand, 0)
  end

  defp coordinate?(_, _), do: false

  defp expr?("", _, state, depth), do: state == :operator and depth == 0
  defp expr?(<<" ", rest::binary>>, names, state, depth), do: expr?(rest, names, state, depth)

  defp expr?(<<"(", rest::binary>>, names, :operand, depth),
    do: expr?(rest, names, :operand, depth + 1)

  defp expr?(<<")", rest::binary>>, names, :operator, depth) when depth > 0,
    do: expr?(rest, names, :operator, depth - 1)

  defp expr?(<<op, rest::binary>>, names, :operand, depth) when op in [?+, ?-],
    do: expr?(rest, names, :operand, depth)

  defp expr?(<<op, rest::binary>>, names, :operator, depth) when op in [?+, ?-, ?*, ?/],
    do: expr?(rest, names, :operand, depth)

  defp expr?(text, names, :operand, depth) do
    case Regex.run(~r/\A(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|\A[A-Za-z_][A-Za-z_0-9]*/, text) do
      [token] ->
        <<first, _::binary>> = token

        (first in ?0..?9 or first == ?. or Map.has_key?(names, token)) and
          expr?(
            binary_part(text, byte_size(token), byte_size(text) - byte_size(token)),
            names,
            :operator,
            depth
          )

      _ ->
        false
    end
  end

  defp expr?(_, _, _, _), do: false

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
