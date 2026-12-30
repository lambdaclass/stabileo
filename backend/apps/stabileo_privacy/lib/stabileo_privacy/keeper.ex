defmodule StabileoPrivacy.Keeper do
  @moduledoc """
  Keeps the node and the register together. Every minute, on an open node: publishes what waits,
  moves the head, closes the node if the head shows that its database went back, and finishes the
  executions that were ordered while the register was down. A held node asks the gate again, so an
  outage of the register needs nobody once it ends.

  Failures space the attempts up to a quarter of an hour. An execution that fails for a reason of
  its own is tried five times and left to a person. Both say so at `critical`, in the health check
  and in the admin site.
  """

  use GenServer

  require Logger

  alias StabileoPrivacy.{Erasure, Gate, Ledger, Register, Retention}
  alias StabileoRepo.Hold

  @attempts 5

  def start_link(_opts), do: GenServer.start_link(__MODULE__, nil, name: __MODULE__)

  @impl true
  def init(nil) do
    Process.send_after(self(), :tick, 1_000)
    {:ok, %{failures: 0, attempts: %{}}}
  end

  @impl true
  def handle_info(:tick, state) do
    state = tick(state)
    Process.send_after(self(), :tick, delay(state.failures))
    {:noreply, state}
  end

  @doc false
  def delay(failures) do
    every = Application.get_env(:stabileo_privacy, :keeper_every, :timer.minutes(1))
    every * min(Integer.pow(2, min(failures, 4)), 15)
  end

  @doc false
  def tick(state) do
    if Hold.open?(), do: keep(state), else: ask_again(state)
  rescue
    error ->
      Logger.error("privacy register: #{Exception.message(error)}")
      %{state | failures: state.failures + 1}
  end

  defp ask_again(state) do
    if Ledger.configured?() and Gate.run() == :open, do: start_jobs()
    %{state | failures: 0}
  end

  # An open node without its jobs would look well and send, purge and publish nothing.
  defp start_jobs do
    case StabileoMarketing.Application.start_jobs() do
      {:error, reason} when not is_tuple(reason) or elem(reason, 0) != :already_started ->
        Logger.critical("privacy gate: HELD, the jobs do not start: #{inspect(reason)}")
        Hold.hold!(:jobs_not_started)

      _started ->
        Retention.start_under(StabileoPrivacy.Supervisor)
    end
  end

  defp keep(state) do
    case Register.sync() do
      :ok ->
        %{state | failures: 0, attempts: finish_orders(state.attempts)}

      {:error, reason} ->
        if Gate.went_back?(reason), do: Gate.close(reason), else: complain(reason)
        %{state | failures: state.failures + 1}
    end
  end

  defp complain(reason) do
    level = if Register.status().status == "failing", do: :critical, else: :error
    Logger.log(level, "privacy register: not up to date: #{inspect(reason)}")
  end

  defp finish_orders(attempts) do
    Map.new(Erasure.waiting(), fn request ->
      tried = Map.get(attempts, request.id, 0)
      {request.id, if(tried < @attempts, do: finish(request, tried), else: tried)}
    end)
  end

  defp finish(request, tried) do
    case Erasure.resume(request) do
      {:ok, _} ->
        Logger.notice("privacy request #{request.reference}: ordered execution finished")
        tried

      {:error, {:ledger_unavailable, _}} ->
        tried

      {:error, reason} ->
        failed(request, tried + 1, reason)
    end
  rescue
    error -> failed(request, tried + 1, error.__struct__)
  end

  defp failed(request, tried, reason) do
    level = if tried == @attempts, do: :critical, else: :error

    Logger.log(
      level,
      "privacy request #{request.reference}: attempt #{tried} of #{@attempts} to execute failed: " <>
        inspect(reason) <> if(tried == @attempts, do: ". A person has to finish it", else: "")
    )

    tried
  end
end
