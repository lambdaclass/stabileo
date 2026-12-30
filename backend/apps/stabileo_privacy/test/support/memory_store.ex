defmodule StabileoPrivacy.MemoryStore do
  @moduledoc """
  The register's storage in memory, with the promises asked of the real one (conditional writes,
  entries that cannot be replaced or deleted) and the failures it may have: `fail/2` makes the next
  calls of an operation answer that, or, with `:after`, answer a timeout having done it.
  """

  @behaviour StabileoPrivacy.Store

  use Agent

  def start_link(_opts), do: Agent.start_link(&empty/0, name: __MODULE__)

  defp empty, do: %{objects: %{}, faults: %{}, locked: true, calls: []}

  def reset, do: Agent.update(__MODULE__, fn _ -> empty() end)
  def objects, do: Agent.get(__MODULE__, & &1.objects)
  def calls, do: Agent.get(__MODULE__, &Enum.reverse(&1.calls))
  def forget_calls, do: Agent.update(__MODULE__, &%{&1 | calls: []})
  def unlock, do: Agent.update(__MODULE__, &%{&1 | locked: false})
  def replace(objects), do: Agent.update(__MODULE__, &%{&1 | objects: objects})
  def update(key, fun), do: replace(Map.update!(objects(), key, fun))
  def drop(key), do: objects() |> Map.delete(key) |> replace()

  def down, do: fail([:put, :get, :list, :delete], {:unreachable, :down})
  def up, do: Agent.update(__MODULE__, &%{&1 | faults: %{}})

  @doc "`match` narrows it to the keys that contain it; `times` to that many calls."
  def fail(operations, fault, opts \\ []) do
    rule = {fault, opts[:match] || "", opts[:times] || :always}

    Agent.update(__MODULE__, fn state ->
      %{state | faults: Map.merge(state.faults, Map.new(List.wrap(operations), &{&1, rule}))}
    end)
  end

  @impl true
  def put(key, body, opts), do: call(:put, key, &write(&1, key, body, opts[:if]))

  @impl true
  def get(key) do
    call(:get, key, fn state ->
      case state.objects do
        %{^key => body} -> {{:ok, body, md5(body)}, state}
        _ -> {{:error, :not_found}, state}
      end
    end)
  end

  @impl true
  def list(prefix) do
    call(:list, prefix, fn state ->
      found =
        for {key, body} <- state.objects,
            String.starts_with?(key, prefix),
            do: %{key: key, md5: md5(body)}

      {{:ok, found}, state}
    end)
  end

  @impl true
  def delete(key) do
    call(:delete, key, fn state ->
      if locked?(state, key),
        do: {{:error, :refused}, state},
        else: {:ok, %{state | objects: Map.delete(state.objects, key)}}
    end)
  end

  defp write(state, key, body, condition) do
    there = state.objects[key]

    cond do
      locked?(state, key) ->
        {{:error, :refused}, state}

      condition == :absent and there != nil ->
        {{:error, :exists}, state}

      match?({:tag, _}, condition) and condition != {:tag, there && md5(there)} ->
        {{:error, :exists}, state}

      true ->
        {:ok, %{state | objects: Map.put(state.objects, key, body)}}
    end
  end

  defp locked?(state, key),
    do: state.locked and String.starts_with?(key, "entries/") and Map.has_key?(state.objects, key)

  defp call(operation, key, fun) do
    Agent.get_and_update(__MODULE__, fn state ->
      state = %{state | calls: [{operation, key} | state.calls]}

      case state.faults[operation] do
        {fault, match, times} when times == :always or times > 0 ->
          if key =~ match,
            do: failed(state, operation, {fault, match, times}, fun),
            else: fun.(state)

        _ ->
          fun.(state)
      end
    end)
  end

  defp failed(state, operation, {fault, match, times}, fun) do
    left = if times == :always, do: :always, else: times - 1
    state = put_in(state.faults[operation], {fault, match, left})

    case fault do
      :after -> {{:error, {:unreachable, :timeout}}, state |> fun.() |> elem(1)}
      fault -> {{:error, fault}, state}
    end
  end

  defp md5(body), do: :crypto.hash(:md5, body) |> Base.encode16(case: :lower)
end
