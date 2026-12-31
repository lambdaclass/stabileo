defmodule StabileoBilling.Audit do
  @moduledoc """
  A billing change and its audit row in one transaction (`StabileoAuth.AdminAudit`). `operation`
  answers `{:ok, result}` or `{:error, reason}`; `target` and `details` may be functions of the
  result, for rows whose id exists only once written.
  """

  alias StabileoAuth.AdminAudit

  def run(admin, action, operation, target, details) do
    AdminAudit.run(admin, action, fn -> record(operation.(), target, details) end)
  end

  defp record({:ok, result}, target, details),
    do: {:ok, result, resolve(target, result), resolve(details, result)}

  defp record({:error, reason}, _target, _details), do: {:error, reason}

  defp resolve(fun, result) when is_function(fun, 1), do: fun.(result)
  defp resolve(value, _result), do: value
end
