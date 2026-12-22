defmodule StabileoRepo.Schemas.PrivacyRequestTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.Factory
  alias StabileoRepo.Schemas.{ErasedAccount, PrivacyRequest, PrivacyRequestTask}

  defp attrs(extra \\ %{}),
    do:
      Map.merge(
        %{
          reference: "ABCD-EFGH-JKMN",
          kind: "erasure",
          channel: "email",
          received_at: ~U[2026-12-18 10:00:00Z]
        },
        extra
      )

  test "inserts with the required fields and normalizes the contact address" do
    {:ok, request} =
      %PrivacyRequest{}
      |> PrivacyRequest.create_changeset(attrs(%{contact_email: " Ada@Example.Invalid "}))
      |> Repo.insert()

    saved = Repo.get!(PrivacyRequest, request.id)
    assert saved.status == "received"
    assert saved.contact_email == "ada@example.invalid"
    assert saved.review_reasons == []
    assert saved.results == %{}
  end

  for field <- [:reference, :kind, :channel, :received_at] do
    test "requires #{field}" do
      changeset =
        PrivacyRequest.create_changeset(%PrivacyRequest{}, Map.delete(attrs(), unquote(field)))

      assert %{unquote(field) => ["can't be blank"]} = errors_on(changeset)
    end
  end

  test "rejects an unknown kind or channel and a malformed reference or address" do
    changeset =
      PrivacyRequest.create_changeset(
        %PrivacyRequest{},
        attrs(%{kind: "x", channel: "fax", reference: "abc", contact_email: "no"})
      )

    errors = errors_on(changeset)
    assert errors.kind == ["is invalid"]
    assert errors.channel == ["is invalid"]
    assert errors.reference == ["has invalid format"]
    assert errors.contact_email == ["must be an email address"]
  end

  test "account_id and status are never cast from input" do
    account = Factory.insert(:account)

    changeset =
      PrivacyRequest.create_changeset(
        %PrivacyRequest{},
        attrs(%{account_id: account.id, status: "executed", user_id: account.id})
      )

    assert Ecto.Changeset.get_field(changeset, :account_id) == nil
    assert Ecto.Changeset.get_field(changeset, :status) == "received"
  end

  test "a duplicate reference is refused by the unique index" do
    {:ok, _} = %PrivacyRequest{} |> PrivacyRequest.create_changeset(attrs()) |> Repo.insert()

    assert {:error, changeset} =
             %PrivacyRequest{} |> PrivacyRequest.create_changeset(attrs()) |> Repo.insert()

    assert %{reference: ["has already been taken"]} = errors_on(changeset)
  end

  test "one open erasure per account; a closed one does not count" do
    account = Factory.insert(:account)

    insert = fn ref, status ->
      %PrivacyRequest{}
      |> PrivacyRequest.create_changeset(attrs(%{reference: ref}))
      |> Ecto.Changeset.change(account_id: account.id, status: status)
      |> Repo.insert()
    end

    assert {:ok, _} = insert.("AAAA-AAAA-AAAA", "closed")
    assert {:ok, _} = insert.("BBBB-BBBB-BBBB", "verified")
    assert {:error, changeset} = insert.("CCCC-CCCC-CCCC", "received")
    assert %{account_id: ["has already been taken"]} = errors_on(changeset)
  end

  test "tasks: required fields, known systems and one per system and action" do
    {:ok, request} =
      %PrivacyRequest{} |> PrivacyRequest.create_changeset(attrs()) |> Repo.insert()

    bad =
      PrivacyRequestTask.changeset(%PrivacyRequestTask{request_id: request.id}, %{
        system: "fax",
        action: "notify"
      })

    assert %{system: ["is invalid"]} = errors_on(bad)

    missing =
      PrivacyRequestTask.changeset(%PrivacyRequestTask{}, %{system: "meta", action: "notify"})

    assert %{request_id: ["can't be blank"]} = errors_on(missing)

    ok = fn ->
      PrivacyRequestTask.changeset(%PrivacyRequestTask{request_id: request.id}, %{
        system: "meta",
        action: "notify"
      })
      |> Repo.insert()
    end

    assert {:ok, _} = ok.()
    assert {:error, changeset} = ok.()
    assert %{request_id: ["has already been taken"]} = errors_on(changeset)
  end

  test "erased accounts keep only a SHA-256 of the id, unique" do
    id = Ecto.UUID.generate()
    hash = ErasedAccount.hash(id)
    assert hash =~ ~r/\A[0-9a-f]{64}\z/
    refute hash =~ id
    now = ~U[2026-12-22 00:00:00Z]

    insert = fn ->
      %ErasedAccount{}
      |> ErasedAccount.changeset(%{account_hash: hash, erased_at: now, expires_at: now})
      |> Repo.insert()
    end

    assert {:ok, _} = insert.()
    assert {:error, changeset} = insert.()
    assert %{account_hash: ["has already been taken"]} = errors_on(changeset)

    assert %{account_hash: ["has invalid format"]} =
             errors_on(
               ErasedAccount.changeset(%ErasedAccount{}, %{
                 account_hash: id,
                 erased_at: now,
                 expires_at: now
               })
             )
  end
end
