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
    Enum.all?(~w(id title difficulty category), &nonblank?(spec[&1])) and usable_model?(model)
  end

  def usable_exercise?(%{"stabileoExercise" => _}), do: false
  def usable_exercise?(%{"id" => id}), do: nonblank?(id)
  def usable_exercise?(_), do: false

  defp usable_model?(
         %{"nodes" => [_ | _] = nodes, "elements" => [_ | _] = members, "supports" => supports} =
           model
       ) do
    n = length(nodes)
    m = length(members)

    [
      {nodes, &point?/1},
      {members, &member?(&1, n)},
      {supports, &support?(&1, n)},
      {Map.get(model, "nodalLoads", []), &nodal_load?(&1, n)},
      {Map.get(model, "distributedLoads", []), &distributed_load?(&1, m)},
      {Map.get(model, "hinges", []), &hinge?(&1, m)},
      {Map.get(model, "truss", []), &index?(&1, m)}
    ]
    |> Enum.all?(fn {entries, valid?} -> rows?(entries, valid?) end)
  end

  defp usable_model?(_), do: false

  defp point?([x, y]), do: coordinate?(x) and coordinate?(y)
  defp point?(_), do: false
  defp member?([a, b], n), do: index?(a, n) and index?(b, n) and a != b
  defp member?(_, _), do: false

  defp support?(%{"node" => id, "type" => type}, n),
    do: index?(id, n) and type in ~w(fixed pinned rollerX rollerY rollerZ guidedX guidedZ spring)

  defp support?(_, _), do: false

  defp nodal_load?(%{"node" => id} = row, n),
    do:
      index?(id, n) and
        Enum.all?(Map.take(row, ~w(fx fy mz)), fn {_, value} -> coordinate?(value) end)

  defp nodal_load?(_, _), do: false

  defp distributed_load?(%{"element" => id, "qI" => start} = row, m),
    do: index?(id, m) and coordinate?(start) and coordinate?(Map.get(row, "qJ", start))

  defp distributed_load?(_, _), do: false

  defp hinge?(%{"element" => id, "end" => side}, m),
    do: index?(id, m) and side in ["start", "end"]

  defp hinge?(_, _), do: false
  defp index?(value, count), do: is_integer(value) and value >= 0 and value < count
  defp rows?(rows, check), do: is_list(rows) and Enum.all?(rows, check)
  defp coordinate?(value), do: is_number(value) or nonblank?(value)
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
