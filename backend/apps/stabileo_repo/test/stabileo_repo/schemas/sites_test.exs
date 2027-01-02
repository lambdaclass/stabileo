defmodule StabileoRepo.Schemas.SitesTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.Factory
  alias StabileoRepo.Schemas.{Site, SiteEvent, SiteInvitation, SiteMember, SiteParty}

  setup do
    account = Factory.insert(:account)
    site = Repo.insert!(%Site{account_id: account.id, name: "Norte"})
    party = Repo.insert!(%SiteParty{site_id: site.id, name: "Estudio", role: "direction"})
    %{account: account, site: site, party: party}
  end

  defp attrs(SiteParty, c), do: %{site_id: c.site.id, name: "Lab", role: "laboratory"}
  defp attrs(Site, c), do: %{account_id: c.account.id, name: "Sur"}

  defp attrs(SiteMember, c),
    do: %{site_id: c.site.id, party_id: c.party.id, account_id: c.account.id, access: "writer"}

  defp attrs(SiteEvent, c),
    do: %{
      site_id: c.site.id,
      party_id: c.party.id,
      account_id: c.account.id,
      action: "site_opened"
    }

  defp attrs(SiteInvitation, c),
    do: %{
      site_id: c.site.id,
      party_id: c.party.id,
      invited_by_id: c.account.id,
      access: "writer",
      email_hash: "h",
      email_hint: "a…@b",
      token_hash: "t",
      expires_at: ~U[2027-02-01 00:00:00Z]
    }

  test "each required field is asked for by its name", context do
    for schema <- [Site, SiteParty, SiteMember, SiteEvent, SiteInvitation] do
      attrs = attrs(schema, context)
      assert {schema, true} == {schema, schema.create_changeset(struct(schema), attrs).valid?}

      for field <- Map.keys(attrs) do
        changeset = schema.create_changeset(struct(schema), Map.delete(attrs, field))
        assert {schema, %{field => ["can't be blank"]}} == {schema, errors_on(changeset)}
      end
    end
  end

  test "an unknown key for the account is dropped, not taken", context do
    for schema <- [Site, SiteMember, SiteEvent] do
      {id, attrs} = Map.pop(attrs(schema, context), :account_id)
      changeset = schema.create_changeset(struct(schema), Map.put(attrs, :user_id, id))
      assert %{account_id: ["can't be blank"]} = errors_on(changeset)
    end
  end

  test "lengths, lists and the country are checked", context do
    bad = fn schema, over ->
      errors_on(schema.create_changeset(struct(schema), Map.merge(attrs(schema, context), over)))
    end

    assert %{name: [_]} = bad.(Site, %{name: String.duplicate("a", 201)})
    assert %{country: ["has invalid format"]} = bad.(Site, %{country: "Arg"})
    assert %{role: ["is invalid"]} = bad.(SiteParty, %{role: "boss"})
    assert %{access: ["is invalid"]} = bad.(SiteMember, %{access: "king"})
    assert %{access: ["is invalid"]} = bad.(SiteInvitation, %{access: "king"})
    assert %{action: ["is invalid"]} = bad.(SiteEvent, %{action: "sang"})
  end

  test "an account acts once in a site while it is active", context do
    insert = fn ->
      %SiteMember{} |> SiteMember.create_changeset(attrs(SiteMember, context)) |> Repo.insert()
    end

    assert {:ok, member} = insert.()
    assert {:error, changeset} = insert.()
    assert %{account_id: ["has already been taken"]} = errors_on(changeset)
    member |> SiteMember.remove_changeset() |> Repo.update!()
    assert {:ok, _} = insert.()
  end
end
