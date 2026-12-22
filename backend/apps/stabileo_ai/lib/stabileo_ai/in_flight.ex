defmodule StabileoAi.InFlight do
  @moduledoc """
  The processes running each account's request. A process joins before its row is written and
  leaves after it is closed, so under the account's lock a row marked started whose account has
  nobody here was left behind by a process that died.
  """

  @registry __MODULE__.Registry
  @stop {__MODULE__, :stop}
  @poll_ms 25

  def child_spec(_opts), do: Registry.child_spec(keys: :duplicate, name: @registry)

  def run(account_id, fun) do
    {:ok, _owner} = Registry.register(@registry, account_id, nil)

    try do
      fun.()
    after
      Registry.unregister(@registry, account_id)
      drop_stops()
    end
  end

  def running?(account_id), do: Registry.lookup(@registry, account_id) != []

  @doc "What a running process receives when it is asked to stop."
  def stop_message, do: @stop

  @doc "Asks the account's processes to stop and waits up to `wait_ms` for them to leave."
  def stop(account_id, wait_ms) do
    for {pid, _value} <- Registry.lookup(@registry, account_id), do: send(pid, @stop)
    await(account_id, System.monotonic_time(:millisecond) + wait_ms)
  end

  defp await(account_id, deadline) do
    cond do
      not running?(account_id) ->
        :ok

      System.monotonic_time(:millisecond) >= deadline ->
        :timeout

      true ->
        Process.sleep(@poll_ms)
        await(account_id, deadline)
    end
  end

  defp drop_stops do
    receive do
      @stop -> drop_stops()
    after
      0 -> :ok
    end
  end
end
