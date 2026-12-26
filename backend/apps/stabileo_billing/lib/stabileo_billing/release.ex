defmodule StabileoBilling.Release do
  @moduledoc """
  Release tasks for billing, run with `bin/stabileo eval`. A deployment gets its first billing
  manager with `bin/stabileo eval 'StabileoBilling.Release.grant_role("you@lambdaclass.com", "manager")'`
  (the email must already be on the admin allowlist), and the sandbox's illustrative catalog with
  `bin/stabileo eval 'StabileoBilling.Release.sandbox_catalog()'`, refused outside test mode.
  """

  def grant_role(email, role) do
    {:ok, _} = Application.ensure_all_started(:stabileo_billing)
    row = StabileoBilling.Access.grant!(email, role)
    IO.puts("#{row.email} has the billing role #{row.billing_role}")
  end

  def sandbox_catalog do
    {:ok, _} = Application.ensure_all_started(:stabileo_billing)

    if StabileoBilling.mode() == "test" do
      :ok = StabileoBilling.Catalog.ensure_sandbox_catalog()
      IO.puts("sandbox catalog in place")
    else
      raise "the sandbox catalog is only for test mode"
    end
  end
end
