defmodule StabileoPrivacy.Impact do
  @moduledoc """
  What an erasure of one account would touch, counted without writing anything or calling
  anyone. Execution runs it again under its locks, so the numbers it acts on are current.
  """

  import Ecto.Query

  alias StabileoAuth.AdminAccess
  alias StabileoPrivacy.ConversionJobs
  alias StabileoRepo.Repo

  alias StabileoRepo.Schemas.{
    Account,
    AccountActiveDay,
    AccountAnnotation,
    AccountMilestone,
    AdminAction,
    AdminAllowedEmail,
    AiLedgerEntry,
    AiPayment,
    AiRequest,
    Assignment,
    AssignmentAttempt,
    AutoresearchSubmission,
    Consent,
    Feedback,
    Project,
    Session,
    SignupSource
  }

  @row_blocking ~w(third_party_attempts attempts_in_other_assignments ai_purchases)

  @decisions %{
    "third_party_attempts" => ~w(pseudonymize),
    "attempts_in_other_assignments" => ~w(erase keep),
    "ai_purchases" => ~w(erase keep),
    "feedback_same_email" => ~w(erase keep),
    "research_form_same_email" => ~w(erase keep),
    "conversion_identity_conflict" => ~w(scrub keep)
  }

  @bases ~w(same_person_confirmed different_person academic_record legal_obligation third_party_rights no_evidence other)

  def row_blocking, do: @row_blocking

  @doc "The typed justifications a review decision records; free text goes in a note that is purged later."
  def bases, do: @bases

  @doc "The decisions an admin may take on each review, one review per reason."
  def decisions, do: @decisions

  @by_item ~w(feedback_same_email research_form_same_email conversion_identity_conflict)

  @doc "The reviews decided element by element: sharing the address proves nothing about a group."
  def by_item, do: @by_item

  @doc """
  What there is to decide on for one of `by_item/0`, each element with an id. A comment sent from
  another account is that account's and is not among them.
  """
  def items(%Account{} = account, "feedback_same_email") do
    from(f in feedback_unattributed(account.email),
      order_by: f.inserted_at,
      select: %{
        id: f.id,
        at: f.inserted_at,
        kind: f.kind,
        excerpt: fragment("left(?, 240)", f.message)
      }
    )
    |> Repo.all()
  end

  def items(%Account{} = account, "research_form_same_email") do
    from(s in research_forms_query(account.email),
      order_by: s.inserted_at,
      select: %{
        id: s.id,
        at: s.inserted_at,
        kind: s.category,
        excerpt: fragment("left(?, 240)", s.target)
      }
    )
    |> Repo.all()
  end

  def items(%Account{} = account, "conversion_identity_conflict"),
    do: ConversionJobs.conflict_items(account.id, account.email)

  def items(_account, _code), do: []

  @doc "Purchases that moved money or still may: an accounting record someone has to decide on."
  def purchases(account_id),
    do:
      from(p in AiPayment,
        where: p.account_id == ^account_id and p.status not in ~w(failed expired)
      )

  defp feedback_unattributed(email),
    do: from(f in Feedback, where: f.contact_email == ^email and is_nil(f.account_id))

  defp research_forms_query(email),
    do:
      from(s in AutoresearchSubmission,
        where: fragment("lower(btrim(?))", s.contact_email) == ^email
      )

  @doc """
  Option `actor_id`: who would execute, so an admin cannot erase themselves. Usage events of
  browsers are not counted: they carry a random browser id and no account, a browser can be
  shared, and the id proves nobody's identity.
  """
  def compute(%Account{} = account, opts \\ []) do
    project_ids = ids(from(p in Project, where: p.account_id == ^account.id))
    feedback_ids = ids(from(f in Feedback, where: f.account_id == ^account.id))
    assignment_ids = ids(from(a in Assignment, where: a.account_id == ^account.id))

    shared_assignment_ids =
      Repo.all(
        from(a in AssignmentAttempt,
          where: a.assignment_id in ^assignment_ids and a.account_id != ^account.id,
          distinct: true,
          select: a.assignment_id
        )
      )

    jobs = ConversionJobs.find(account.id, account.email)
    allowlist = allowlist(account.email)
    billing = StabileoBilling.Erasure.impact(account.id)
    research_downloads = research_downloads(project_ids)

    categories = [
      cat("profile", 1, "delete"),
      cat("sessions", count(from(s in Session, where: s.account_id == ^account.id)), "delete"),
      cat("consents", count(from(c in Consent, where: c.account_id == ^account.id)), "delete"),
      cat(
        "projects_active",
        count(from(p in Project, where: p.account_id == ^account.id and p.is_active)),
        "delete"
      ),
      cat(
        "projects_inactive",
        count(from(p in Project, where: p.account_id == ^account.id and not p.is_active)),
        "delete"
      ),
      cat(
        "signup_source",
        count(from(s in SignupSource, where: s.account_id == ^account.id)),
        "delete"
      ),
      cat(
        "milestones",
        count(from(m in AccountMilestone, where: m.account_id == ^account.id)),
        "delete"
      ),
      cat(
        "active_days",
        count(from(d in AccountActiveDay, where: d.account_id == ^account.id)),
        "delete"
      ),
      cat(
        "annotation",
        count(from(n in AccountAnnotation, where: n.account_id == ^account.id)),
        "delete"
      ),
      cat(
        "ai_requests",
        count(from(r in AiRequest, where: r.account_id == ^account.id)),
        "delete"
      ),
      cat(
        "ai_balance_entries",
        count(from(e in AiLedgerEntry, where: e.account_id == ^account.id)),
        "delete"
      ),
      cat("ai_purchases", count(purchases(account.id)), "review"),
      cat("subscriptions", billing.subscriptions, "end"),
      cat("payments", billing.payments, "unlink"),
      cat("feedback", length(feedback_ids), "delete"),
      cat("assignments", length(assignment_ids) - length(shared_assignment_ids), "delete"),
      cat("assignments_with_other_students", length(shared_assignment_ids), "review"),
      cat(
        "other_students_attempts",
        count(
          from(a in AssignmentAttempt,
            where: a.assignment_id in ^shared_assignment_ids and a.account_id != ^account.id
          )
        ),
        "review"
      ),
      cat("own_attempts_in_other_assignments", own_attempts_elsewhere(account.id), "review"),
      cat(
        "feedback_same_email_other_sender",
        count(feedback_unattributed(account.email)),
        "review"
      ),
      cat("feedback_same_email_other_account", feedback_of_others(account), "keep"),
      cat("research_forms_same_email", count(research_forms_query(account.email)), "review"),
      cat("audit_entries", audit_count(account.id, project_ids, feedback_ids), "redact"),
      cat("allowlist_inactive", allowlist.inactive, "delete"),
      cat("conversion_jobs", length(jobs.own), "cancel_or_redact"),
      cat("conversion_jobs_mixed", length(jobs.mixed), "remove_own_events"),
      cat("conversion_jobs_conflict", length(jobs.conflict), "review")
    ]

    counts = Map.new(categories, &{&1.key, &1.count})

    %{
      account: %{
        exists: true,
        active: account.is_active,
        admin: AdminAccess.admin?(account),
        google: is_binary(account.google_subject)
      },
      categories: Enum.reject(categories, &(&1.count == 0 and &1.action in ~w(review keep))),
      blockers: blockers(account, allowlist, opts[:actor_id]),
      reviews: reviews(counts),
      external: external(jobs, research_downloads, counts["ai_purchases"], billing),
      warnings: warnings(assignment_ids, billing)
    }
  end

  def none do
    %{
      account: %{exists: false, active: false, admin: false, google: false},
      categories: [],
      blockers: [],
      reviews: [],
      external: [],
      warnings: []
    }
  end

  def row_blocked?(%{reviews: reviews}), do: Enum.any?(reviews, &(&1 in @row_blocking))

  defp cat(key, count, action), do: %{key: key, count: count, action: action}

  defp ids(query), do: query |> select([r], r.id) |> Repo.all()

  defp count(query), do: Repo.aggregate(query, :count)

  defp own_attempts_elsewhere(account_id) do
    count(
      from(t in AssignmentAttempt,
        join: a in Assignment,
        on: a.id == t.assignment_id,
        where: t.account_id == ^account_id and a.account_id != ^account_id
      )
    )
  end

  defp feedback_of_others(%Account{id: id, email: email}),
    do: count(from(f in Feedback, where: f.contact_email == ^email and f.account_id != ^id))

  defp audit_count(account_id, project_ids, feedback_ids),
    do: count(audit_query(account_id, project_ids, feedback_ids))

  @doc "The audit rows that name the account, one of its projects or one of its comments."
  def audit_query(account_id, project_ids, feedback_ids) do
    project_ids = Enum.map(project_ids, &to_string/1)
    feedback_ids = Enum.map(feedback_ids, &to_string/1)

    from(a in AdminAction,
      where:
        (a.target_type == "account" and a.target_id == ^to_string(account_id)) or
          (a.target_type == "project" and a.target_id in ^project_ids) or
          (a.target_type == "feedback" and a.target_id in ^feedback_ids)
    )
  end

  defp research_downloads([]), do: 0

  defp research_downloads(project_ids) do
    ids = Enum.map(project_ids, &to_string/1)

    count(
      from(a in AdminAction,
        where:
          a.action == "project.research_download" and a.target_type == "project" and
            a.target_id in ^ids
      )
    )
  end

  defp allowlist(email) do
    rows = Repo.all(from(e in AdminAllowedEmail, where: e.email == ^email))
    %{active: Enum.count(rows, & &1.is_active), inactive: Enum.count(rows, &(not &1.is_active))}
  end

  defp blockers(account, allowlist, actor_id) do
    [
      if(AdminAccess.admin?(account), do: "admin_account"),
      if(allowlist.active > 0, do: "admin_access"),
      if(actor_id == account.id, do: "self")
    ]
    |> Enum.reject(&is_nil/1)
    |> Enum.uniq()
  end

  defp reviews(counts) do
    [
      {"third_party_attempts", counts["other_students_attempts"]},
      {"attempts_in_other_assignments", counts["own_attempts_in_other_assignments"]},
      {"ai_purchases", counts["ai_purchases"]},
      {"feedback_same_email", counts["feedback_same_email_other_sender"]},
      {"research_form_same_email", counts["research_forms_same_email"]},
      {"conversion_identity_conflict", counts["conversion_jobs_conflict"]}
    ]
    |> Enum.filter(fn {_code, n} -> n > 0 end)
    |> Enum.map(&elem(&1, 0))
  end

  defp external(jobs, research_downloads, purchases, billing) do
    by_state = ConversionJobs.summary(jobs).own

    ads =
      for platform <- ~w(meta tiktok x) do
        states = Map.get(by_state, platform, %{})
        accepted = Map.get(states, "completed", 0)
        flying = Map.get(states, "executing", 0)

        if accepted > 0,
          do: %{system: platform, action: "notify", count: accepted, in_flight: flying},
          else: %{system: platform, action: "verify", count: 0, in_flight: flying}
      end

    research =
      if research_downloads > 0,
        do: [%{system: "research_copies", action: "delete", count: research_downloads}],
        else: []

    payments =
      if purchases > 0 or billing.customers != [],
        do: [
          %{
            system: "payment_processor",
            action: "verify",
            count: purchases + billing.payments,
            customers: billing.customers
          }
        ],
        else: []

    ads ++
      research ++
      payments ++
      for system <- ~w(google_ads ai_provider mailbox backups server_logs),
          do: %{system: system, action: "verify", count: nil}
  end

  defp warnings(assignment_ids, billing) do
    now = DateTime.utc_now()

    open =
      count(
        from(a in Assignment,
          where: a.id in ^assignment_ids and (is_nil(a.closes_at) or a.closes_at > ^now)
        )
      )

    [
      if(open > 0, do: "open_assignments_continue_for_started_attempts"),
      if(billing.subscriptions > 0, do: "subscription_ends_now")
    ]
    |> Enum.reject(&is_nil/1)
  end
end
