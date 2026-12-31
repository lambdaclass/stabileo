defmodule StabileoAuth.Admin do
  @moduledoc """
  Admin site sign-in, and the account actions admins take. A valid account
  that is not an admin gets the same answer as a wrong password.
  """

  import Ecto.Query

  alias StabileoAuth.{Accounts, AdminAccess, Geo, Institutions, Sessions}
  alias StabileoAuth.Geo.Cities
  alias StabileoRepo.{Listing, Repo}
  alias StabileoRepo.Schemas.{Account, PrivacyRequest, Project}

  @sortable [:inserted_at, :last_sign_in_at, :last_active_at, :email, :name]
  @max_days 3650
  @max_cities 500

  @doc "Password sign-in, only where `config :stabileo_auth, :admin_password_login` is true."
  def login(email, password, metadata \\ %{}) do
    if AdminAccess.password_login?(),
      do: password_login(email, password, metadata),
      else: {:error, :not_found}
  end

  defp password_login(email, password, metadata) do
    with {:ok, account} <- Accounts.authenticate(email, password),
         true <- AdminAccess.admin?(account) do
      StabileoAuth.sign_in(account, metadata, "admin")
    else
      false -> {:error, :invalid_credentials}
      {:error, :account_disabled} -> {:error, :invalid_credentials}
      {:error, reason} -> {:error, reason}
    end
  end

  def refresh(refresh_token, metadata \\ %{}) do
    StabileoAuth.refresh(refresh_token, metadata, "admin", &AdminAccess.admin?/1)
  end

  @doc "Accounts page with live session counts per row. See `StabileoRepo.Listing` for the params."
  def list_accounts(params) do
    {accounts, meta} =
      params
      |> filtered()
      |> Listing.paginate(params, @sortable, :inserted_at, default_dir: :desc)

    counts = Sessions.count_live(Enum.map(accounts, & &1.id))
    {Enum.map(accounts, &{&1, Map.get(counts, &1.id, 0)}), meta}
  end

  @doc """
  Where the accounts the list's filters select are, by country and by city, from each one's last
  address (`basis` `"last"`, falling back to the sign-up's) or its sign-up address (`"signup"`).
  """
  def locations(params) do
    {column, fallback} =
      if params["basis"] == "signup", do: {:signup_ip, :signup_ip}, else: {:last_ip, :signup_ip}

    ips =
      params
      |> filtered()
      |> select([a], coalesce(field(a, ^column), field(a, ^fallback)))
      |> Repo.all()

    places = Geo.lookup_many(ips)
    located = ips |> Enum.map(&Map.get(places, &1)) |> Enum.reject(&is_nil/1)

    %{
      basis: if(column == :signup_ip, do: "signup", else: "last"),
      total: length(ips),
      located: length(located),
      geo: Geo.status(),
      countries: tally(located, & &1.country, &%{country: &1.country}),
      cities: located |> Cities.tally() |> Enum.take(@max_cities)
    }
  end

  defp tally(places, key, shape) do
    places
    |> Enum.group_by(key)
    |> Enum.map(fn {_key, [first | _] = group} ->
      Map.put(shape.(first), :count, length(group))
    end)
    |> Enum.sort_by(&{-&1.count, &1[:country], &1[:city]})
  end

  defp filtered(params) do
    Account
    |> filter_status(params["status"])
    |> filter_activity(params)
    |> Institutions.filter(params["institution"])
    |> extension().filter(params)
    |> search(params["search"])
  end

  def get_account(id) do
    case Accounts.get_account(id) do
      nil -> {:error, :not_found}
      account -> {:ok, with_sessions(account)}
    end
  end

  def disable(%Account{id: id}, %Account{id: id}), do: {:error, :cannot_disable_self}

  def disable(%Account{} = _admin, %Account{} = account) do
    Repo.transaction(fn ->
      updated = account |> Ecto.Changeset.change(is_active: false) |> Repo.update!()
      {:ok, _count} = Sessions.revoke_all(account.id)
      with_sessions(updated)
    end)
  end

  @doc """
  Refused while an erasure of the account is open and for an account an erasure restricted, so it
  cannot come back. Under the account's lock, the same an erasure takes.
  """
  def enable(%Account{} = account) do
    Repo.transaction(fn ->
      locked = StabileoRepo.AccountLock.exclusive(account.id) || Repo.rollback(:not_found)

      if locked.restricted_at || erasure_open?(account.id),
        do: Repo.rollback(:erasure_in_progress)

      locked |> Ecto.Changeset.change(is_active: true) |> Repo.update!() |> with_sessions()
    end)
  end

  defp erasure_open?(account_id) do
    Repo.exists?(
      from(r in PrivacyRequest,
        where:
          r.account_id == ^account_id and r.kind == "erasure" and
            r.status in ^PrivacyRequest.open_statuses()
      )
    )
  end

  def force_logout(%Account{} = account) do
    {:ok, revoked} = Sessions.revoke_all(account.id)
    {:ok, with_sessions(account), revoked}
  end

  defp with_sessions(account) do
    {account, Map.get(Sessions.count_live([account.id]), account.id, 0)}
  end

  defp filter_activity(query, params) do
    query
    |> active_within(days(params["active_within"]))
    |> inactive_for(days(params["inactive_for"]))
  end

  defp active_within(query, nil), do: query
  defp active_within(query, days), do: where(query, [a], a.last_active_at >= ^days_ago(days))

  defp inactive_for(query, nil), do: query

  defp inactive_for(query, days),
    do: where(query, [a], is_nil(a.last_active_at) or a.last_active_at < ^days_ago(days))

  defp days(value) when is_binary(value) do
    case Integer.parse(value) do
      {n, ""} when n >= 1 -> min(n, @max_days)
      _ -> nil
    end
  end

  defp days(value) when is_integer(value) and value >= 1, do: min(value, @max_days)
  defp days(_value), do: nil

  defp days_ago(days),
    do: DateTime.utc_now() |> DateTime.add(-days * 86_400) |> DateTime.truncate(:second)

  defp filter_status(query, "active"), do: where(query, [a], a.is_active)
  defp filter_status(query, "disabled"), do: where(query, [a], not a.is_active)
  defp filter_status(query, _status), do: query

  defp search(query, term) when is_binary(term) and term != "" do
    pattern = "%" <> String.replace(String.trim(term), ~r/[\\%_]/, "\\\\\\0") <> "%"
    where(query, [a], ilike(a.email, ^pattern) or ilike(a.name, ^pattern))
  end

  defp search(query, _term), do: query

  def project_counts([]), do: %{}

  def project_counts(account_ids) do
    from(p in Project,
      where: p.account_id in ^account_ids and p.is_active,
      group_by: p.account_id,
      select: {p.account_id, count(p.id)}
    )
    |> Repo.all()
    |> Map.new()
  end

  @doc "What the `:admin_accounts` module (config) adds to each account's row, keyed by account id."
  def extend(account_ids, params \\ %{}), do: extension().extend(account_ids, params)

  defp extension,
    do: Application.get_env(:stabileo_auth, :admin_accounts, StabileoAuth.AdminAccounts)
end
