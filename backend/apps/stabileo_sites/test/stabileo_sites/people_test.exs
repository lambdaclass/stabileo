defmodule StabileoSites.PeopleTest do
  use StabileoRepo.DataCase, async: true

  import StabileoSites.SiteCase

  alias StabileoRepo.{Factory, Features}
  alias StabileoRepo.Schemas.{SiteInvitation, SiteMember, SiteParty}
  alias StabileoSites.{People, Sites}

  setup do
    {:ok, _} = Features.set_sites_enabled(true)
    scope = open_site(Factory.insert(:account))
    %{scope: scope, boss: scope.account, id: scope.site.id}
  end

  defp invite(boss, id, party_id, email, access \\ "writer"),
    do: People.invite(boss, id, %{"email" => email, "party_id" => party_id, "access" => access})

  defp past(invitation),
    do:
      invitation
      |> Ecto.Changeset.change(expires_at: ~U[2026-01-01 00:00:00Z])
      |> Repo.update!()

  test "parties are added, renamed and taken out; one in use stays", %{
    boss: boss,
    id: id,
    scope: scope
  } do
    {:ok, party} = People.add_party(boss, id, %{"name" => "Hormigones SA", "role" => "builder"})
    {:ok, _} = People.update_party(boss, id, party.id, %{"name" => "Hormigones SRL"})
    assert Repo.get!(SiteParty, party.id).name == "Hormigones SRL"

    {:ok, {invitation, _}} = invite(boss, id, party.id, "ana@example.com")
    assert {:error, :party_in_use} = People.remove_party(boss, id, party.id)
    {:ok, _} = People.revoke(boss, id, invitation.id)
    assert {:ok, _} = People.remove_party(boss, id, party.id)
    refute Repo.get!(SiteParty, party.id).is_active
    assert {:error, :not_found} = People.update_party(boss, id, party.id, %{"name" => "X"})
    assert {:error, :party_in_use} = People.remove_party(boss, id, scope.party.id)

    assert {:error, changeset} = People.add_party(boss, id, %{"name" => "A", "role" => "boss"})
    assert %{role: ["is invalid"]} = errors_on(changeset)
  end

  test "an invitation keeps neither the link nor the address", %{boss: boss, id: id, scope: scope} do
    {:ok, {invitation, token}} = invite(boss, id, scope.party.id, " Ana.Paz@Example.com ")
    saved = Repo.get!(SiteInvitation, invitation.id)

    assert saved.email_hint == "a…@example.com"
    assert saved.token_hash == :crypto.hash(:sha256, token)
    refute inspect(Map.from_struct(saved), limit: :infinity) =~ "paz"
    refute saved.token_hash == token
  end

  test "a link lets in the person it was for, once, with the party and level it said", %{
    boss: boss,
    id: id
  } do
    ana = Factory.insert(:account)
    {:ok, party} = People.add_party(boss, id, %{"name" => "Lab", "role" => "laboratory"})
    {:ok, {invitation, token}} = invite(boss, id, party.id, String.upcase(ana.email))

    assert {:error, :invitation_for_another_address} =
             People.accept(Factory.insert(:account), token)

    assert {:ok, joined} = People.accept(ana, token)
    assert {joined.party.id, joined.member.access} == {party.id, "writer"}
    assert Repo.get!(SiteInvitation, invitation.id).accepted_at

    assert {:ok, again} = People.accept(ana, token)
    assert again.member.id == joined.member.id

    {:ok, _} = People.remove_member(boss, id, joined.member.id)
    assert {:error, :invitation_used} = People.accept(ana, token)
    assert {:error, :not_found} = Sites.get(ana, id)
  end

  test "a link that expired, was revoked or never was lets nobody in", %{
    boss: boss,
    id: id,
    scope: scope
  } do
    ana = Factory.insert(:account)
    {:ok, {invitation, token}} = invite(boss, id, scope.party.id, ana.email)
    past(invitation)
    assert {:error, :invitation_expired} = People.accept(ana, token)
    assert {:ok, {[], %{total: 0}}} = People.invitations(boss, id, %{})

    assert {:ok, {second, token}} = invite(boss, id, scope.party.id, ana.email)
    {:ok, _} = People.revoke(boss, id, second.id)
    assert {:error, :not_found} = People.accept(ana, token)
    assert {:error, :not_found} = People.accept(ana, "nope")
    assert {:error, :not_found} = People.accept(ana, nil)
    assert Repo.aggregate(SiteMember, :count) == 1
  end

  test "a link of a closed site lets nobody in", %{boss: boss, id: id, scope: scope} do
    ana = Factory.insert(:account)
    {:ok, {_, token}} = invite(boss, id, scope.party.id, ana.email)
    {:ok, _} = Sites.close(boss, id)
    assert {:error, :not_found} = People.accept(ana, token)
  end

  test "nobody is invited twice, nor when already in, nor to a party of another site", %{
    boss: boss,
    id: id,
    scope: scope
  } do
    other = open_site(Factory.insert(:account))
    {:ok, _} = invite(boss, id, scope.party.id, "ana@example.com")
    assert {:error, changeset} = invite(boss, id, scope.party.id, "ANA@example.com")
    assert %{email: ["was already invited"]} = errors_on(changeset)

    assert {:error, {:validation, %{email: ["is already in the site"]}}} =
             invite(boss, id, scope.party.id, boss.email)

    assert {:error, {:validation, %{party_id: ["does not exist"]}}} =
             invite(boss, id, other.party.id, "b@example.com")

    assert {:error, {:validation, %{email: ["is invalid"]}}} =
             invite(boss, id, scope.party.id, "b")

    assert {:error, changeset} = invite(boss, id, scope.party.id, "b@example.com", "king")
    assert %{access: ["is invalid"]} = errors_on(changeset)
  end

  test "the base itself refuses a member whose party is of another site", %{id: id} do
    other = open_site(Factory.insert(:account))

    assert {:error, changeset} =
             %SiteMember{}
             |> SiteMember.create_changeset(%{
               site_id: id,
               party_id: other.party.id,
               account_id: Factory.insert(:account).id,
               access: "writer"
             })
             |> Repo.insert()

    assert %{party_id: ["does not exist"]} = errors_on(changeset)
  end

  test "who opened the site always manages it", %{boss: boss, id: id, scope: scope} do
    manager = enter(scope, "builder", "manager")

    for who <- [boss, manager.account] do
      assert {:error, :opener_stays} = People.remove_member(who, id, scope.member.id)

      assert {:error, :opener_stays} =
               People.update_member(who, id, scope.member.id, %{"access" => "reader"})
    end

    assert Repo.get!(SiteMember, scope.member.id).access == "manager"

    assert {:ok, %{party: %{role: "builder"}}} =
             People.update_member(boss, id, scope.member.id, %{"party_id" => manager.party.id})
  end

  test "writers and readers change nobody, and anyone but the opener may leave", %{
    boss: boss,
    id: id,
    scope: scope
  } do
    for level <- ~w(writer reader) do
      person = enter(scope, "subcontractor", level)
      other = enter(scope, "laboratory", "reader")

      assert {:error, :forbidden} =
               People.add_party(person.account, id, %{"name" => "A", "role" => "owner"})

      assert {:error, :forbidden} = People.invitations(person.account, id, %{})
      assert {:error, :forbidden} = invite(person.account, id, scope.party.id, "x@example.com")
      assert {:error, :forbidden} = People.remove_member(person.account, id, other.member.id)

      assert {:error, :forbidden} =
               People.update_member(person.account, id, person.member.id, %{"access" => "manager"})

      assert {:ok, _} = People.remove_member(person.account, id, person.member.id)
      assert {:error, :not_found} = People.members(person.account, id, %{})
    end

    assert {:ok, {_, %{total: 3}, true}} = People.members(boss, id, %{})
  end

  test "people who were invited and have not come yet count for the limit", %{
    boss: boss,
    id: id,
    scope: scope
  } do
    now = DateTime.utc_now() |> DateTime.truncate(:second)

    rows =
      for i <- 1..498 do
        %{
          id: Ecto.UUID.generate(),
          site_id: id,
          party_id: scope.party.id,
          invited_by_id: boss.id,
          access: "reader",
          email_hash: "email #{i}",
          email_hint: "x",
          token_hash: "token #{i}",
          expires_at: DateTime.add(now, 1, :day),
          inserted_at: now,
          updated_at: now
        }
      end

    Repo.insert_all(SiteInvitation, rows)
    assert {:ok, _} = invite(boss, id, scope.party.id, "last@example.com")

    assert {:error, :member_limit_reached} =
             invite(boss, id, scope.party.id, "one-more@example.com")
  end

  test "someone of another site sees and changes nothing here", %{id: id, scope: scope} do
    stranger = open_site(Factory.insert(:account)).account

    for result <- [
          People.parties(stranger, id, %{}),
          People.members(stranger, id, %{}),
          People.invitations(stranger, id, %{}),
          People.add_party(stranger, id, %{"name" => "A", "role" => "owner"}),
          People.remove_party(stranger, id, scope.party.id),
          People.remove_member(stranger, id, scope.member.id),
          invite(stranger, id, scope.party.id, "x@example.com")
        ] do
      assert result == {:error, :not_found}
    end
  end

  test "a member of one site cannot be reached through another", %{id: id, scope: scope} do
    other = open_site(Factory.insert(:account))

    assert {:error, :not_found} =
             People.update_member(other.account, other.site.id, scope.member.id, %{
               "access" => "reader"
             })

    assert {:error, :not_found} =
             People.update_party(other.account, other.site.id, scope.party.id, %{"name" => "X"})

    assert {:error, :not_found} = People.update_member(scope.account, id, "nope", %{})

    {:ok, {invitation, _}} = invite(scope.account, id, scope.party.id, "ana@example.com")
    assert {:error, :not_found} = People.revoke(other.account, other.site.id, invitation.id)
    assert Repo.get!(SiteInvitation, invitation.id).is_active
  end
end
