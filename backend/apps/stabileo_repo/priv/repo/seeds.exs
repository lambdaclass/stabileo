alias StabileoRepo.{DemoPassword, Repo}
alias StabileoRepo.Schemas.{Account, AdminAllowedEmail, AiBalance, AiLedgerEntry}

demo_accounts = [
  %{
    email: "admin@stabileo.com",
    name: "Stabileo Admin",
    company: "Stabileo",
    job_title: "Staff",
    country: "AR",
    locale: "es"
  },
  %{
    email: "demo@stabileo.com",
    name: "Demo Engineer",
    company: "Stabileo",
    job_title: "Structural engineer",
    country: "AR",
    locale: "es"
  },
  %{
    email: "demo-en@stabileo.com",
    name: "Demo Engineer (EN)",
    company: "Stabileo",
    job_title: "Structural engineer",
    country: "US",
    locale: "en"
  }
]

for attrs <- demo_accounts do
  unless Repo.get_by(Account, email: attrs.email) do
    attrs
    |> Map.put(:password, DemoPassword.value())
    |> Account.registration_changeset()
    |> Repo.insert!()
    |> Account.profile_changeset(attrs)
    |> Repo.update!()
  end
end

demo_ai_balance_micros = 5_000_000

for %{email: email} <- demo_accounts do
  account = Repo.get_by!(Account, email: email)

  unless Repo.get_by(AiBalance, account_id: account.id, mode: "live") do
    Repo.insert!(%AiBalance{account_id: account.id, balance_micros: demo_ai_balance_micros})

    %AiLedgerEntry{}
    |> AiLedgerEntry.changeset(%{
      account_id: account.id,
      kind: "admin_grant",
      amount_micros: demo_ai_balance_micros,
      balance_after_micros: demo_ai_balance_micros,
      note: "Demo balance"
    })
    |> Repo.insert!()
  end
end

unless Repo.get_by(AdminAllowedEmail, email: "admin@stabileo.com") do
  Repo.insert!(%AdminAllowedEmail{email: "admin@stabileo.com", is_active: true})
end

"admin@stabileo.com"
|> then(&Repo.get_by!(AdminAllowedEmail, email: &1))
|> AdminAllowedEmail.billing_role_changeset("manager")
|> Repo.update!()

if Code.ensure_loaded?(StabileoBilling.Catalog) do
  :ok = StabileoBilling.Catalog.ensure_sandbox_catalog()
  {:ok, _} = StabileoRepo.Features.set_billing_enabled(true)
end

{:ok, _} = StabileoRepo.Features.set_ai_markup_percent(50)
