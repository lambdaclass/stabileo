defmodule StabileoPrivacy.Fixtures do
  @moduledoc "Synthetic people and data for privacy tests. Every address is at example.invalid."

  import Ecto.Query, only: [from: 2]

  alias StabileoRepo.{Factory, Repo}

  alias StabileoRepo.Schemas.{
    Account,
    AccountActiveDay,
    AccountAnnotation,
    AccountMilestone,
    AdminAction,
    AiBalance,
    AiCreditAllocation,
    AiCreditHold,
    AiCreditHoldEvent,
    AiCreditLot,
    AiLedgerEntry,
    AiPayment,
    AiRequest,
    AiScheduledGrant,
    AiSpendLimit,
    AiSpendQuote,
    Assignment,
    AssignmentAttempt,
    AutoresearchSubmission,
    BillingCustomer,
    BillingOrder,
    BillingSubscription,
    BillingTransaction,
    Feedback,
    Project,
    SignupSource,
    UsageEvent
  }

  def email(prefix \\ "person"),
    do: "#{prefix}-#{System.unique_integer([:positive])}@example.invalid"

  def google_account(attrs \\ %{}) do
    attrs = Map.new(attrs)
    subject = Map.get(attrs, :google_subject, "sub-#{System.unique_integer([:positive])}")

    Factory.insert(
      :account,
      Map.merge(%{email: email(), name: "Synthetic Person"}, Map.delete(attrs, :google_subject))
    )
    |> Ecto.Changeset.change(
      google_subject: subject,
      password_hash: nil,
      given_name: "Synthetic",
      family_name: "Person",
      picture_url: "https://example.invalid/p.png",
      signup_ip: "192.0.2.10",
      last_ip: "192.0.2.11",
      company: "Example SA",
      job_title: "Engineer",
      country: "IT"
    )
    |> Repo.update!()
  end

  @doc "An erasure request about `account`, registered by mail and verified, ready to restrict."
  def verified_erasure(%Account{} = account) do
    {:ok, request} =
      StabileoPrivacy.Requests.register(%{
        "kind" => "erasure",
        "account_id" => account.id,
        "contact_email" => account.email
      })

    {:ok, request} =
      StabileoPrivacy.Requests.verify(
        request,
        "registered_mailbox",
        "Answered from the account's address"
      )

    request
  end

  @doc "What `UserOAuth.verify_reauth/3` answers, with a fresh code hash."
  def reauth(%Account{} = account) do
    code = "reauth-code-#{System.unique_integer([:positive])}"

    %{
      account_id: account.id,
      sub: account.google_subject,
      auth_time: System.os_time(:second),
      code_hash: :crypto.hash(:sha256, code) |> Base.encode16(case: :lower)
    }
  end

  @doc "An account holding one row of every kind the erasure covers."
  def populated(attrs \\ %{}) do
    account = google_account(attrs)
    {:ok, _} = StabileoAuth.Consents.record(account, "terms", true, %{ip_address: "192.0.2.12"})
    {:ok, _} = StabileoAuth.Consents.record(account, "usage_analytics", true)
    {:ok, _} = StabileoAuth.Sessions.create_session(account, %{ip_address: "192.0.2.13"})
    active = project(account, "Puente")

    inactive =
      project(account, "Borrado") |> Ecto.Changeset.change(is_active: false) |> Repo.update!()

    Repo.insert!(%SignupSource{
      account_id: account.id,
      channel: "meta",
      utm_campaign: "c1",
      fbclid: "IwAR-1"
    })

    Repo.insert!(%AccountMilestone{
      account_id: account.id,
      kind: "first_save",
      occurred_at: now()
    })

    Repo.insert!(%AccountActiveDay{account_id: account.id, day: Date.utc_today()})
    Repo.insert!(%AccountAnnotation{account_id: account.id, notes: "met at a fair"})

    ai_use(account)

    feedback =
      Repo.insert!(%Feedback{
        account_id: account.id,
        kind: "idea",
        message: "More sections",
        contact_email: account.email,
        page: "/app",
        user_agent: "UA",
        model_link: "https://stabileo.com/app#m"
      })

    %{account: account, projects: [active, inactive], feedback: feedback}
  end

  @doc "A granted balance, one charged request and a checkout that expired."
  def ai_use(account) do
    Repo.insert!(%AiBalance{account_id: account.id, balance_micros: 900})

    request =
      Repo.insert!(%AiRequest{
        account_id: account.id,
        provider: "openrouter",
        model: "anthropic/claude-opus-5.5",
        status: "completed",
        provider_request_id: "gen-#{System.unique_integer([:positive])}"
      })

    for {kind, amount, left, request_id} <- [
          {"admin_grant", 1000, 1000, nil},
          {"usage", -100, 900, request.id}
        ],
        do:
          Repo.insert!(%AiLedgerEntry{
            account_id: account.id,
            kind: kind,
            amount_micros: amount,
            balance_after_micros: left,
            ai_request_id: request_id
          })

    ai_payment(account, "expired")
  end

  def ai_payment(account, status) do
    Repo.insert!(%AiPayment{
      account_id: account.id,
      source: "stripe",
      external_id: "cs_#{System.unique_integer([:positive])}",
      amount_cents: 1000,
      status: status
    })
  end

  @doc "A live Paddle Sandbox subscription, its payment, and one row in every table credits and billing hang from an account."
  def billing(account) do
    n = System.unique_integer([:positive])
    owned = %{account_id: account.id, mode: "test"}
    paddle = Map.merge(owned, %{provider: "paddle"})

    Repo.insert!(
      struct(BillingCustomer, Map.merge(paddle, %{external_id: "ctm_#{n}", email: account.email}))
    )

    subscription =
      Repo.insert!(
        struct(
          BillingSubscription,
          Map.merge(paddle, %{external_id: "sub_#{n}", status: "active"})
        )
      )

    order =
      Repo.insert!(
        struct(
          BillingOrder,
          Map.merge(paddle, %{kind: "subscription", status: "open", external_id: "txn_open_#{n}"})
        )
      )

    transaction =
      Repo.insert!(
        struct(
          BillingTransaction,
          Map.merge(paddle, %{
            external_id: "txn_#{n}",
            kind: "subscription_first",
            status: "completed",
            currency: "USD",
            total: 2_000,
            subscription_id: subscription.id,
            external_subscription_id: subscription.external_id
          })
        )
      )

    entry =
      Repo.insert!(
        struct(
          AiLedgerEntry,
          Map.merge(owned, %{
            kind: "subscription_grant",
            amount_micros: 10,
            balance_after_micros: 10
          })
        )
      )

    lot =
      Repo.insert!(
        struct(
          AiCreditLot,
          Map.merge(owned, %{origin: "subscription", granted_micros: 10, remaining_micros: 10})
        )
      )

    Repo.insert!(%AiCreditAllocation{
      account_id: account.id,
      ledger_entry_id: entry.id,
      lot_id: lot.id,
      amount_micros: 10
    })

    Repo.insert!(
      struct(
        AiScheduledGrant,
        Map.merge(owned, %{
          kind: "subscription_grant",
          amount_micros: 10,
          starts_at: DateTime.utc_now(),
          lot_origin: "subscription",
          lot_source_type: "billing_period",
          lot_source_id: "next-#{n}",
          source: "billing:paddle",
          external_id: "txn_next_#{n}"
        })
      )
    )

    later = DateTime.add(DateTime.utc_now(), 900)

    quote =
      Repo.insert!(
        struct(
          AiSpendQuote,
          Map.merge(owned, %{
            operation: "chat",
            tier: "standard",
            model: "m",
            micros: 5,
            needs_confirmation: false,
            source: "assumed",
            expires_at: later
          })
        )
      )

    hold =
      Repo.insert!(
        struct(
          AiCreditHold,
          Map.merge(owned, %{
            operation: "chat",
            idempotency_key: "key-#{n}",
            reserved_micros: 5,
            quote_id: quote.id,
            expires_at: later
          })
        )
      )

    Repo.insert!(
      struct(
        AiCreditHoldEvent,
        Map.merge(owned, %{hold_id: hold.id, kind: "reserved", micros: 5})
      )
    )

    Repo.insert!(struct(AiSpendLimit, Map.merge(owned, %{monthly_cap_micros: 100})))

    %{subscription: subscription, order: order, transaction: transaction, customer: "ctm_#{n}"}
  end

  def project(account, name) do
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

  def assignment(owner, attrs \\ %{}) do
    Repo.insert!(
      struct(
        Assignment,
        Map.merge(
          %{
            account_id: owner.id,
            title: "Parcial",
            exercise: Factory.exercise(),
            duration_minutes: 60,
            opens_at: DateTime.add(now(), -3600),
            closes_at: DateTime.add(now(), 86_400),
            reveal: "on_submit",
            code:
              "C#{System.unique_integer([:positive])}"
              |> String.pad_trailing(10, "X")
              |> String.slice(0, 10)
          },
          Map.new(attrs)
        )
      )
    )
  end

  def attempt(assignment, student) do
    Repo.insert!(%AssignmentAttempt{
      assignment_id: assignment.id,
      account_id: student.id,
      seed: 42,
      started_at: now(),
      deadline_at: DateTime.add(now(), 3600),
      answers: %{"a" => 1}
    })
  end

  def audit(admin, action, target_type, target_id, details \\ %{}) do
    Repo.insert!(%AdminAction{
      admin_id: admin.id,
      action: action,
      target_type: target_type,
      target_id: to_string(target_id),
      details: details
    })
  end

  def research_form(contact_email) do
    Repo.insert!(%AutoresearchSubmission{
      target: "x",
      contact_email: contact_email,
      inputs: "i",
      expected_vs_actual: "e"
    })
  end

  def usage_event(install_id) do
    Repo.insert!(%UsageEvent{
      install_id: install_id,
      name: "solve",
      props: %{},
      occurred_at: now()
    })
  end

  @meta "StabileoMarketing.Workers.MetaConversionSender"
  @tiktok "StabileoMarketing.Workers.TikTokConversionSender"
  @x "StabileoMarketing.Workers.XConversionSender"

  def meta_job(%Account{} = account, state, extra_events \\ []) do
    ids = StabileoPrivacy.ConversionJobs.identifiers(account.id, account.email)

    event = %{
      "event_name" => "CompleteRegistration",
      "event_id" => ids.account,
      "user_data" => %{
        "em" => ids.email,
        "external_id" => ids.account,
        "client_ip_address" => "192.0.2.20"
      }
    }

    job(@meta, %{"events" => [event | extra_events]}, state)
  end

  def tiktok_job(%Account{} = account, state) do
    ids = StabileoPrivacy.ConversionJobs.identifiers(account.id, account.email)

    event = %{
      "event" => "FirstSave",
      "event_id" => "first_save-" <> ids.account,
      "user" => %{"email" => ids.email, "ip" => "192.0.2.21"}
    }

    job(@tiktok, %{"events" => [event]}, state)
  end

  def x_job(%Account{} = account, state, others \\ []) do
    ids = StabileoPrivacy.ConversionJobs.identifiers(account.id, account.email)

    conversion = %{
      "conversion_id" => ids.account,
      "identifiers" => [%{"hashed_email" => ids.email, "ip_address" => "192.0.2.22"}]
    }

    job(@x, %{"conversions" => [conversion | others]}, state)
  end

  def other_meta_event do
    ids = StabileoPrivacy.ConversionJobs.identifiers(Ecto.UUID.generate(), email("other"))

    %{
      "event_name" => "CompleteRegistration",
      "event_id" => ids.account,
      "user_data" => %{"em" => ids.email}
    }
  end

  @doc "The single event of a job made here, to put it in another's batch."
  def event(%Oban.Job{args: %{"events" => [event | _]}}), do: event
  def event(%Oban.Job{args: %{"conversions" => [event | _]}}), do: event

  def set_job(%Oban.Job{id: id}, fields),
    do: Repo.update_all(from(j in Oban.Job, where: j.id == ^id), set: fields)

  defp job(worker, args, state) do
    job =
      Oban.Job.new(args, worker: worker, queue: "ad_conversions")
      |> Repo.insert!()

    {1, _} =
      Repo.update_all(
        from(j in Oban.Job, where: j.id == ^job.id),
        set: [
          state: state,
          errors: [
            %{
              "error" => "timeout talking to 192.0.2.20",
              "attempt" => 1,
              "at" => "2026-12-22T00:00:00Z"
            }
          ]
        ]
      )

    Repo.get!(Oban.Job, job.id)
  end

  def now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
