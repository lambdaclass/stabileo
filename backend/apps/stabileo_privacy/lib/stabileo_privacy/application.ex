defmodule StabileoPrivacy.Application do
  @moduledoc false

  use Application

  @impl true
  def start(_type, _args) do
    if Application.get_env(:stabileo_privacy, :gate, false), do: StabileoPrivacy.Gate.check!()

    children =
      if Application.get_env(:stabileo_privacy, :retention, true),
        do: [StabileoPrivacy.Retention],
        else: []

    Supervisor.start_link(children, strategy: :one_for_one, name: StabileoPrivacy.Supervisor)
  end
end
