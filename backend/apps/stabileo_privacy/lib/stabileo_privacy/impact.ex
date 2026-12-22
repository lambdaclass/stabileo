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
    Assignment,
    AssignmentAttempt,
    AutoresearchSubmission,
    Consent,
    Feedback,
    Project,
    Session,
    SignupSource,
    UsageEvent
  }

  @row_blocking ~w(third_party_attempts attempts_in_other_assignments)

  def row_blocking, do: @row_blocking

  @doc """
  Options: `install_id` (the requesting browser's own usage id) and `actor_id` (who would
  execute, so an admin cannot erase themselves).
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
    research_downloads = research_downloads(project_ids)
    install_id = valid_install_id(opts[:install_id])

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
      cat("feedback_same_email_other_sender", feedback_same_email(account), "review"),
      cat("research_forms_same_email", research_forms(account.email), "review"),
      cat("audit_entries", audit_count(account.id, project_ids, feedback_ids), "redact"),
      cat("allowlist_inactive", allowlist.inactive, "delete"),
      cat("conversion_jobs", length(jobs.own), "cancel_or_redact"),
      cat("conversion_jobs_shared", length(jobs.shared), "review"),
      cat(
        "usage_events_this_browser",
        usage_events(install_id),
        if(install_id, do: "delete", else: "not_linkable")
      )
    ]

    counts = Map.new(categories, &{&1.key, &1.count})

    %{
      account: %{
        exists: true,
        active: account.is_active,
        admin: AdminAccess.admin?(account),
        google: is_binary(account.google_subject)
      },
      categories: Enum.reject(categories, &(&1.count == 0 and &1.action == "review")),
      blockers: blockers(account, allowlist, opts[:actor_id]),
      reviews: reviews(counts),
      external: external(jobs, research_downloads),
      warnings: warnings(assignment_ids)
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

  defp feedback_same_email(%Account{id: id, email: email}) do
    count(
      from(f in Feedback,
        where: f.contact_email == ^email and (is_nil(f.account_id) or f.account_id != ^id)
      )
    )
  end

  defp research_forms(email),
    do:
      count(
        from(s in AutoresearchSubmission, where: fragment("lower(?)", s.contact_email) == ^email)
      )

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

  @doc "A browser's `install_id` as `StabileoInsights.Usage` stores it; anything else is ignored."
  def valid_install_id(id) when is_binary(id) do
    if id =~ ~r/\A[A-Za-z0-9-]{8,64}\z/ and not String.starts_with?(id, "v-"), do: id
  end

  def valid_install_id(_id), do: nil

  defp usage_events(nil), do: 0
  defp usage_events(id), do: count(from(e in UsageEvent, where: e.install_id == ^id))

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
      {"feedback_same_email", counts["feedback_same_email_other_sender"]},
      {"research_form_same_email", counts["research_forms_same_email"]},
      {"shared_conversion_job", counts["conversion_jobs_shared"]}
    ]
    |> Enum.filter(fn {_code, n} -> n > 0 end)
    |> Enum.map(&elem(&1, 0))
  end

  defp external(jobs, research_downloads) do
    by_state = ConversionJobs.summary(jobs).own

    ads =
      for {platform, states} <- by_state,
          sent = Map.get(states, "completed", 0) + Map.get(states, "executing", 0),
          sent > 0,
          do: %{system: platform, action: "notify", count: sent}

    research =
      if research_downloads > 0,
        do: [%{system: "research_copies", action: "delete", count: research_downloads}],
        else: []

    ads ++
      research ++
      [
        %{system: "mailbox", action: "verify", count: nil},
        %{system: "backups", action: "verify", count: nil},
        %{system: "server_logs", action: "verify", count: nil}
      ]
  end

  defp warnings(assignment_ids) do
    now = DateTime.utc_now()

    open =
      count(
        from(a in Assignment,
          where: a.id in ^assignment_ids and (is_nil(a.closes_at) or a.closes_at > ^now)
        )
      )

    if open > 0, do: ["open_assignments_hidden_when_restricted"], else: []
  end
end
