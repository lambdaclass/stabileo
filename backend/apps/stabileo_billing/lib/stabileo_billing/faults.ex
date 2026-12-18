defmodule StabileoBilling.Faults do
  @moduledoc """
  Points where tests make billing fail on purpose, to prove a crash between the payment and the
  credit loses nothing. Outside tests no fault is ever configured and `check/1` answers `:ok`.
  """

  def check(point) do
    case Application.get_env(:stabileo_billing, :faults, %{}) do
      %{^point => :raise} -> raise "billing fault injected at #{point}"
      _ -> :ok
    end
  end
end
