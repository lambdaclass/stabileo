alias StabileoRepo.{Features, Repo}

alias StabileoRepo.Schemas.{
  Account,
  AiBalance,
  AiLedgerEntry,
  AiRequest,
  Assignment,
  AssignmentAttempt,
  BillingCustomer,
  BillingSubscription,
  BillingTransaction,
  Consent,
  Feedback,
  Project,
  SignupSource
}

import Ecto.Query

{:ok, _} = Features.set_user_login_enabled(true)
{:ok, _} = Features.set_cloud_projects_enabled(true)

now = DateTime.utc_now()
sec = DateTime.truncate(now, :second)

person = fn name, terms ->
  email = "#{name}@example.invalid"

  account =
    %{email: email, name: "Synthetic #{name}", password: StabileoRepo.DemoPassword.value()}
    |> Account.registration_changeset()
    |> Repo.insert!()
    |> Ecto.Changeset.change(google_subject: "dev-" <> email, password_hash: nil)
    |> Repo.update!()

  Repo.insert!(%Consent{account_id: account.id, kind: "terms", granted: true, version: terms})
  account
end

project = fn account, name ->
  Repo.insert!(%Project{
    account_id: account.id,
    name: name,
    app_mode: "basic",
    content: :zlib.gzip(~s({"a":1})),
    content_bytes: 7,
    node_count: 2,
    element_count: 1,
    app_version: "1.0.0"
  })
end

ai_use = fn account ->
  Repo.insert!(%AiBalance{account_id: account.id, balance_micros: 1000})
  Repo.insert!(%AiRequest{account_id: account.id, provider: "openrouter", model: "made-up"})

  Repo.insert!(%AiLedgerEntry{
    account_id: account.id,
    kind: "admin_grant",
    amount_micros: 1000,
    balance_after_micros: 1000
  })
end

current = StabileoAuth.Consents.terms_version()
profile = person.("profile", current)
project.(profile, "Puente")
ai_use.(profile)
Repo.insert!(%SignupSource{account_id: profile.id, channel: "meta", fbclid: "IwAR-made-up"})

paid = %{account_id: profile.id, provider: "paddle", mode: "test"}
Repo.insert!(struct(BillingCustomer, Map.put(paid, :external_id, "ctm_made_up")))

subscription =
  Repo.insert!(
    struct(BillingSubscription, Map.merge(paid, %{external_id: "sub_made_up", status: "active"}))
  )

Repo.insert!(
  struct(
    BillingTransaction,
    Map.merge(paid, %{
      external_id: "txn_made_up",
      kind: "subscription_first",
      status: "completed",
      currency: "USD",
      total: 2_000,
      subscription_id: subscription.id,
      external_subscription_id: "sub_made_up"
    })
  )
)

project.(person.("old-terms", "2020-01-01"), "Portico")
project.(person.("outage", current), "Cercha")
person.("bystander", current)

teacher = person.("teacher", current)
student = person.("student", current)
project.(teacher, "Aula")
ai_use.(teacher)
project.(student, "Ajeno")

exercise = %{
  "schemaVersion" => 1,
  "model" => %{"nodes" => []},
  "resolution" => %{"required" => false}
}

exam =
  Repo.insert!(%Assignment{
    account_id: teacher.id,
    title: "Parcial",
    exercise: exercise,
    duration_minutes: 60,
    opens_at: DateTime.add(sec, -3600),
    closes_at: DateTime.add(sec, 86_400),
    reveal: "on_submit",
    code: "INTEGRATED"
  })

Repo.insert!(%AssignmentAttempt{
  assignment_id: exam.id,
  account_id: student.id,
  seed: 42,
  started_at: sec,
  deadline_at: DateTime.add(sec, 3600),
  answers: %{"a" => 1}
})

for {account, message} <- [
      {teacher, "Own comment"},
      {student, "Comment of another person"},
      {nil, "Sent signed out from the teacher's address"}
    ] do
  Repo.insert!(%Feedback{
    account_id: account && account.id,
    kind: "bug",
    message: message,
    contact_email: (account || teacher).email
  })
end

6 = Repo.aggregate(from(a in Account, where: like(a.email, "%@example.invalid")), :count)
