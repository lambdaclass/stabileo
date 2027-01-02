defmodule StabileoSites.People do
  @moduledoc """
  The parties of a site, who acts for them, and how others are let in. The account that opened the
  site always manages it, so no change can leave a site with nobody to run it.
  """

  import Ecto.Query

  alias StabileoRepo.{Listing, Repo}
  alias StabileoRepo.Schemas.{Account, Site, SiteDocument, SiteInvitation, SiteMember, SiteParty}
  alias StabileoSites.{Access, Events}
  alias StabileoSites.Access.Scope

  @max_parties 200
  @max_members 500
  @invitation_days 7

  def parties(account, site_id, params) do
    with {:ok, scope} <- Access.scope(account, site_id) do
      query = from(p in SiteParty, where: p.site_id == ^scope.site.id and p.is_active)
      {:ok, Listing.paginate(query, params, [:name, :role, :inserted_at], :name)}
    end
  end

  def add_party(account, site_id, params) do
    managed(account, site_id, fn scope ->
      with :ok <- room_for_party(scope),
           {:ok, party} <-
             %SiteParty{}
             |> SiteParty.create_changeset(
               params
               |> Map.take(~w(name role))
               |> Map.put("site_id", scope.site.id)
             )
             |> Repo.insert() do
        Events.add!(scope, "party_added", party.id, %{name: party.name, role: party.role})
        {:ok, party}
      end
    end)
  end

  def update_party(account, site_id, party_id, params) do
    managed(account, site_id, fn scope ->
      with {:ok, party} <- fetch(SiteParty, scope, party_id),
           {:ok, updated} <- party |> SiteParty.update_changeset(params) |> Repo.update() do
        Events.add!(scope, "party_changed", party.id, %{name: updated.name, role: updated.role})
        {:ok, updated}
      end
    end)
  end

  def remove_party(account, site_id, party_id) do
    managed(account, site_id, fn scope ->
      with {:ok, party} <- fetch(SiteParty, scope, party_id),
           :ok <- unused(party),
           {:ok, removed} <- party |> SiteParty.remove_changeset() |> Repo.update() do
        Events.add!(scope, "party_removed", party.id, %{name: party.name})
        {:ok, removed}
      end
    end)
  end

  defp unused(party) do
    members = from(m in SiteMember, where: m.party_id == ^party.id and m.is_active)
    invited = from(i in pending(), where: i.party_id == ^party.id)

    papers =
      from(d in SiteDocument,
        where:
          d.party_id == ^party.id or d.from_party_id == ^party.id or d.to_party_id == ^party.id
      )

    if Enum.any?([members, invited, papers], &Repo.exists?/1),
      do: {:error, :party_in_use},
      else: :ok
  end

  def members(account, site_id, params) do
    with {:ok, scope} <- Access.scope(account, site_id) do
      query =
        from(m in SiteMember,
          where: m.site_id == ^scope.site.id and m.is_active,
          preload: [:party, :account]
        )

      {rows, meta} = Listing.paginate(query, params, [:inserted_at, :access], :inserted_at)
      {:ok, {rows, meta, Access.can?(scope, :manage)}}
    end
  end

  def update_member(account, site_id, member_id, params) do
    managed(account, site_id, fn scope ->
      with {:ok, member} <- fetch(SiteMember, scope, member_id),
           {:ok, party_id} <- party_id(scope, params["party_id"] || member.party_id),
           attrs = %{party_id: party_id, access: params["access"] || member.access},
           :ok <- opener_stays(scope, member, attrs.access),
           {:ok, updated} <- member |> SiteMember.update_changeset(attrs) |> Repo.update() do
        Events.add!(scope, "member_changed", member.id, attrs)
        {:ok, Repo.preload(updated, [:party, :account], force: true)}
      end
    end)
  end

  @doc "A manager takes anyone out; anyone takes themselves out."
  def remove_member(account, site_id, member_id) do
    with {:ok, scope} <- Access.scope(account, site_id),
         {:ok, id} <- Access.cast_id(member_id),
         :ok <- may_remove(scope, id) do
      locked(scope, fn -> take_out(scope, id) end)
    end
  end

  defp may_remove(%Scope{member: %{id: id}}, id), do: :ok
  defp may_remove(scope, _id), do: Access.authorize(scope, :manage)

  defp take_out(scope, id) do
    with {:ok, member} <- fetch(SiteMember, scope, id),
         :ok <- opener_stays(scope, member, nil),
         {:ok, removed} <- member |> SiteMember.remove_changeset() |> Repo.update() do
      Events.add!(scope, "member_removed", member.id)
      {:ok, Repo.preload(removed, [:party, :account])}
    end
  end

  def invitations(account, site_id, params) do
    with {:ok, scope} <- Access.scope(account, site_id),
         :ok <- Access.authorize(scope, :manage) do
      query = from(i in pending(), where: i.site_id == ^scope.site.id, preload: [:party])
      {:ok, Listing.paginate(query, params, [:inserted_at, :expires_at], :inserted_at)}
    end
  end

  @doc "The link's token is in the answer and nowhere else: only its hash is kept."
  def invite(account, site_id, params) do
    managed(account, site_id, fn scope ->
      with {:ok, email} <- email(params["email"]),
           {:ok, party_id} <- party_id(scope, params["party_id"]),
           :ok <- room_for_one_more(scope),
           :ok <- not_in(scope, email) do
        clear_expired(scope, email)
        insert_invitation(scope, email, party_id, params["access"])
      end
    end)
  end

  defp insert_invitation(scope, email, party_id, access) do
    token = :crypto.strong_rand_bytes(32) |> Base.url_encode64(padding: false)

    attrs = %{
      site_id: scope.site.id,
      party_id: party_id,
      invited_by_id: scope.account.id,
      access: access,
      email_hash: hash(email),
      email_hint: hint(email),
      token_hash: hash(token),
      expires_at: DateTime.add(now(), @invitation_days, :day)
    }

    with {:ok, invitation} <-
           %SiteInvitation{} |> SiteInvitation.create_changeset(attrs) |> Repo.insert() do
      Events.add!(scope, "invitation_sent", invitation.id, %{access: access, party_id: party_id})
      {:ok, {Repo.preload(invitation, :party), token}}
    end
  end

  def revoke(account, site_id, invitation_id) do
    managed(account, site_id, fn scope ->
      with {:ok, id} <- Access.cast_id(invitation_id),
           %SiteInvitation{} = invitation <-
             Repo.one(from(i in pending(), where: i.id == ^id and i.site_id == ^scope.site.id)),
           {:ok, revoked} <- invitation |> SiteInvitation.revoke_changeset() |> Repo.update() do
        Events.add!(scope, "invitation_revoked", invitation.id)
        {:ok, Repo.preload(revoked, :party)}
      else
        nil -> {:error, :not_found}
        error -> error
      end
    end)
  end

  @doc """
  Lets the account in. The link only works for the address it was sent to, once; whoever is already
  in gets their place back, so opening the link twice is not an error.
  """
  def accept(%Account{} = account, token) when is_binary(token) do
    with :ok <- Access.enabled() do
      Repo.transaction(fn ->
        token |> hash() |> by_token() |> let_in(account) |> or_rollback()
      end)
    end
  end

  def accept(%Account{}, _token), do: {:error, :not_found}

  defp let_in(nil, _account), do: {:error, :not_found}

  defp let_in(invitation, account) do
    with :ok <- same_address(account, invitation) do
      case Access.scope(account, invitation.site_id) do
        {:ok, scope} -> {:ok, scope}
        {:error, :not_found} -> join_new(account, invitation)
      end
    end
  end

  defp by_token(token_hash) do
    Repo.one(
      from(i in SiteInvitation,
        join: s in Site,
        on: s.id == i.site_id and s.is_active,
        where: i.token_hash == ^token_hash and i.is_active,
        lock: "FOR UPDATE OF s0"
      )
    )
  end

  defp join_new(_account, %{accepted_at: at}) when at != nil, do: {:error, :invitation_used}

  defp join_new(account, invitation) do
    attrs = %{
      site_id: invitation.site_id,
      party_id: invitation.party_id,
      account_id: account.id,
      access: invitation.access
    }

    with :ok <- in_time(invitation),
         {:ok, member} <- %SiteMember{} |> SiteMember.create_changeset(attrs) |> Repo.insert(),
         {:ok, _used} <- invitation |> SiteInvitation.accept_changeset(now()) |> Repo.update(),
         {:ok, scope} <- Access.scope(account, invitation.site_id) do
      Events.add!(scope, "member_joined", member.id, %{invitation_id: invitation.id})
      {:ok, scope}
    end
  end

  defp same_address(account, invitation) do
    if Plug.Crypto.secure_compare(hash(normal(account.email)), invitation.email_hash),
      do: :ok,
      else: {:error, :invitation_for_another_address}
  end

  defp in_time(invitation) do
    if DateTime.compare(now(), invitation.expires_at) == :lt,
      do: :ok,
      else: {:error, :invitation_expired}
  end

  defp managed(account, site_id, fun) do
    with {:ok, scope} <- Access.scope(account, site_id),
         :ok <- Access.authorize(scope, :manage) do
      locked(scope, fn -> fun.(scope) end)
    end
  end

  # The manager may have lost that place while waiting for the lock.
  defp locked(scope, fun) do
    Repo.transaction(fn ->
      Repo.one!(from(s in Site, where: s.id == ^scope.site.id, lock: "FOR UPDATE", select: s.id))

      with {:ok, now} <- Access.scope(scope.account, scope.site.id),
           true <- now.member.access == scope.member.access do
        fun.()
      else
        false -> {:error, :forbidden}
        error -> error
      end
      |> or_rollback()
    end)
  end

  defp or_rollback({:ok, value}), do: value
  defp or_rollback({:error, reason}), do: Repo.rollback(reason)

  defp opener_stays(_scope, _member, "manager"), do: :ok

  defp opener_stays(%{site: %{account_id: id}}, %{account_id: id}, _access),
    do: {:error, :opener_stays}

  defp opener_stays(_scope, _member, _access), do: :ok

  defp fetch(schema, scope, id) do
    with {:ok, uuid} <- Access.cast_id(id),
         %{is_active: true} = row <- Repo.get_by(schema, id: uuid, site_id: scope.site.id) do
      {:ok, row}
    else
      _ -> {:error, :not_found}
    end
  end

  defp party_id(scope, id) do
    case fetch(SiteParty, scope, id) do
      {:ok, party} -> {:ok, party.id}
      _ -> {:error, {:validation, %{party_id: ["does not exist"]}}}
    end
  end

  defp room_for_party(scope) do
    parties = from(p in SiteParty, where: p.site_id == ^scope.site.id and p.is_active)

    if Repo.aggregate(parties, :count) < @max_parties,
      do: :ok,
      else: {:error, :party_limit_reached}
  end

  defp room_for_one_more(scope) do
    members = from(m in SiteMember, where: m.site_id == ^scope.site.id and m.is_active)
    invited = from(i in pending(), where: i.site_id == ^scope.site.id)

    if Repo.aggregate(members, :count) + Repo.aggregate(invited, :count) < @max_members,
      do: :ok,
      else: {:error, :member_limit_reached}
  end

  defp not_in(scope, email) do
    member =
      from(m in SiteMember,
        join: a in assoc(m, :account),
        where: m.site_id == ^scope.site.id and m.is_active and a.email == ^email
      )

    if Repo.exists?(member),
      do: {:error, {:validation, %{email: ["is already in the site"]}}},
      else: :ok
  end

  defp pending do
    from(i in SiteInvitation,
      where: i.is_active and is_nil(i.accepted_at) and i.expires_at > ^now()
    )
  end

  defp clear_expired(scope, email) do
    Repo.update_all(
      from(i in SiteInvitation,
        where:
          i.site_id == ^scope.site.id and i.email_hash == ^hash(email) and i.is_active and
            is_nil(i.accepted_at) and i.expires_at <= ^now()
      ),
      set: [is_active: false]
    )
  end

  defp email(value) when is_binary(value) do
    email = normal(value)

    if String.length(email) <= 160 and email =~ ~r/\A[^\s@]+@[^\s@]+\.[^\s@]+\z/,
      do: {:ok, email},
      else: {:error, {:validation, %{email: ["is invalid"]}}}
  end

  defp email(_value), do: {:error, {:validation, %{email: ["can't be blank"]}}}

  defp normal(email), do: email |> String.trim() |> String.downcase()

  defp hint(email) do
    [name, domain] = String.split(email, "@", parts: 2)
    String.first(name) <> "…@" <> domain
  end

  defp hash(value), do: :crypto.hash(:sha256, value)
  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)
end
