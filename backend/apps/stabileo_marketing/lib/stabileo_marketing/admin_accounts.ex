defmodule StabileoMarketing.AdminAccounts do
  @moduledoc false

  @behaviour StabileoAuth.AdminAccounts

  import Ecto.Query

  alias StabileoMarketing.{Days, Lifecycle}
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{AccountMilestone, SignupSource}

  @channels ~w(google meta search social referral email direct other)
  @source_fields ~w(channel paid placement utm_source utm_medium utm_campaign utm_content utm_term referrer landing_path trigger first_seen_at inserted_at)a

  @impl true
  def filter(query, params), do: query |> by_channel(params) |> by_category(params)

  defp by_channel(query, %{"channel" => channel}) when channel in @channels do
    where(
      query,
      [a],
      a.id in subquery(from(s in SignupSource, where: s.channel == ^channel, select: s.account_id))
    )
  end

  defp by_channel(query, %{"channel" => "unknown"}),
    do: where(query, [a], a.id not in subquery(from(s in SignupSource, select: s.account_id)))

  defp by_channel(query, _params), do: query

  # An unreadable definition falls back to the default: the list still answers.
  defp by_category(query, %{"category" => category} = params) when is_binary(category) do
    if category in Lifecycle.categories() do
      ids = for {id, ^category} <- Lifecycle.categories_on(Days.today(), definition(params)), do: id
      where(query, [a], a.id in ^ids)
    else
      query
    end
  end

  defp by_category(query, _params), do: query

  defp definition(params) do
    case Lifecycle.definition(params) do
      {:ok, definition} -> definition
      {:error, _} -> Lifecycle.default()
    end
  end

  @impl true
  def extend([], _params), do: %{}

  def extend(account_ids, params) do
    categories = Lifecycle.categories_on(Days.today(), definition(params), account_ids)

    sources =
      from(s in SignupSource, where: s.account_id in ^account_ids)
      |> Repo.all()
      |> Map.new(&{&1.account_id, Map.take(&1, @source_fields)})

    milestones =
      from(m in AccountMilestone,
        where: m.account_id in ^account_ids,
        select: {m.account_id, m.kind, m.occurred_at}
      )
      |> Repo.all()
      |> Enum.group_by(&elem(&1, 0), &{elem(&1, 1), elem(&1, 2)})
      |> Map.new(fn {id, kinds} -> {id, Map.new(kinds)} end)

    Map.new(account_ids, fn id ->
      {id, %{signup_source: Map.get(sources, id), milestones: Map.get(milestones, id, %{}), category: Map.get(categories, id)}}
    end)
  end
end
