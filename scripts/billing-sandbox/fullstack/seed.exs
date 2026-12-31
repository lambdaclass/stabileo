# Synthetic accounts, already signed in, for the full stack test (run.sh). Dev and simulator only.
alias StabileoRepo.{DemoPassword, Features, Repo}
alias StabileoRepo.Schemas.Account

:dev = Mix.env()
"simulated" = Application.fetch_env!(:stabileo_billing, :config)[:provider]

run = System.fetch_env!("FULLSTACK_RUN")

people =
  for name <-
        ~w(buyer twice decline packs refund lost panel tabs crash partial late ends erased beside),
      into: %{} do
    account =
      %{
        email: "fs-#{run}-#{name}@example.com",
        name: "Full stack #{name}",
        locale: "es",
        password: DemoPassword.value()
      }
      |> Account.registration_changeset()
      |> Ecto.Changeset.put_change(:google_subject, "dev-fs-#{run}-#{name}@example.com")
      |> Repo.insert!()

    {:ok, _} = StabileoAuth.Consents.record_sign_up(account, %{}, %{})
    {:ok, api} = StabileoAuth.sign_in(account, %{}, "app")
    {:ok, page} = StabileoAuth.sign_in(account, %{}, "app")
    {:ok, other} = StabileoAuth.sign_in(account, %{}, "app")

    {name,
     %{
       id: account.id,
       email: account.email,
       access: api.access_token,
       refresh: page.refresh_token,
       refresh2: other.refresh_token
     }}
  end

{:ok, _} = Features.set_user_login_enabled(true)
{:ok, _} = Features.set_ai_service_enabled(true)
{:ok, _} = Features.set_billing_enabled(true)
{:ok, _} = Features.set_ai_credit_policy(%{}, "test")
StabileoBilling.Release.grant_role("admin@stabileo.com", "manager")

File.write!(System.fetch_env!("FULLSTACK_PEOPLE"), Jason.encode!(people))
