defmodule StabileoInsights.FeedbackInboxTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoInsights.FeedbackInbox
  alias StabileoRepo.Factory
  alias StabileoRepo.Schemas.{AdminAction, Feedback}

  test "create keeps the sender only when given, and never takes the account from input" do
    account = Factory.insert(:account)
    other = Factory.insert(:account)

    {:ok, signed} =
      FeedbackInbox.create(
        %{"kind" => "bug", "message" => "x", "account_id" => other.id},
        account,
        %{user_agent: "ua"}
      )

    {:ok, anonymous} =
      FeedbackInbox.create(
        %{"kind" => "idea", "message" => "y", "account_id" => other.id},
        nil,
        %{}
      )

    assert Repo.get!(Feedback, signed.id).account_id == account.id
    assert Repo.get!(Feedback, signed.id).user_agent == "ua"
    assert Repo.get!(Feedback, anonymous.id).account_id == nil
  end

  test "set_status updates, records the action, and answers not_found or the failing field" do
    admin = Factory.insert(:account)
    {:ok, feedback} = FeedbackInbox.create(%{"kind" => "bug", "message" => "x"}, nil, %{})

    assert {:ok, updated} = FeedbackInbox.set_status(admin, feedback.id, "done")
    assert Repo.get!(Feedback, feedback.id).status == "done"
    assert updated.status == "done"
    assert [%{action: "feedback.status", details: %{"status" => "done"}}] = Repo.all(AdminAction)

    assert {:error, changeset} = FeedbackInbox.set_status(admin, feedback.id, "lost")
    assert %{status: ["is invalid"]} = errors_on(changeset)
    assert {:error, :not_found} = FeedbackInbox.set_status(admin, Ecto.UUID.generate(), "done")
    assert {:error, :not_found} = FeedbackInbox.set_status(admin, "nope", "done")
  end

  test "list filters by status and searches the message" do
    {:ok, _} =
      FeedbackInbox.create(
        %{"kind" => "bug", "message" => "Momento con signo invertido"},
        nil,
        %{}
      )

    {:ok, idea} =
      FeedbackInbox.create(%{"kind" => "idea", "message" => "Exportar a IFC"}, nil, %{})

    {:ok, _} = FeedbackInbox.set_status(Factory.insert(:account), idea.id, "read")

    {rows, meta} = FeedbackInbox.list(%{"status" => "new"})
    assert meta.total == 1
    assert [%{kind: "bug"}] = rows

    {rows, _} = FeedbackInbox.list(%{"search" => "ifc"})
    assert [%{kind: "idea"}] = rows
  end

  test "list filters by sender, and an id that is not one matches nothing" do
    account = Factory.insert(:account)
    {:ok, mine} = FeedbackInbox.create(%{"kind" => "bug", "message" => "a"}, account, %{})
    {:ok, _} = FeedbackInbox.create(%{"kind" => "bug", "message" => "b"}, nil, %{})

    {rows, meta} = FeedbackInbox.list(%{"account_id" => account.id})
    assert meta.total == 1
    assert [%{id: id}] = rows
    assert id == mine.id

    {rows, _} = FeedbackInbox.list(%{"account_id" => "nope"})
    assert rows == []
  end

  describe "a request for AI balance" do
    test "is kept once per account until an admin closes it" do
      account = Factory.insert(:account)
      attrs = %{"kind" => "ai_tokens", "message" => "Para probar", "model_link" => "x"}

      assert {:ok, first} = FeedbackInbox.create(attrs, account, %{})
      assert first.kind == "ai_tokens"
      assert first.account_id == account.id
      assert first.model_link == nil

      assert {:ok, again} = FeedbackInbox.create(%{attrs | "message" => "otra vez"}, account, %{})
      assert again.id == first.id
      assert Repo.get!(Feedback, first.id).message == "Para probar"

      {:ok, _} = FeedbackInbox.set_status(Factory.insert(:account), first.id, "read")
      assert {:ok, %{id: id}} = FeedbackInbox.create(attrs, account, %{})
      assert id == first.id

      {:ok, _} = FeedbackInbox.set_status(Factory.insert(:account), first.id, "done")
      assert {:ok, next} = FeedbackInbox.create(attrs, account, %{})
      assert next.id != first.id
      assert Repo.aggregate(Feedback, :count) == 2
    end

    test "needs an account" do
      assert {:error, changeset} =
               FeedbackInbox.create(%{"kind" => "ai_tokens", "message" => "m"}, nil, %{})

      assert %{account_id: ["can't be blank"]} = errors_on(changeset)
      assert Repo.aggregate(Feedback, :count) == 0
    end

    test "cannot be reopened while the account has another open one" do
      admin = Factory.insert(:account)
      account = Factory.insert(:account)
      attrs = %{"kind" => "ai_tokens", "message" => "m"}

      {:ok, first} = FeedbackInbox.create(attrs, account, %{})
      {:ok, _} = FeedbackInbox.set_status(admin, first.id, "done")
      {:ok, _second} = FeedbackInbox.create(attrs, account, %{})

      assert {:error, changeset} = FeedbackInbox.set_status(admin, first.id, "new")
      assert %{account_id: ["already has an open AI balance request"]} = errors_on(changeset)
      assert Repo.get!(Feedback, first.id).status == "done"
    end

    test "the index keeps one open request even when the check is skipped" do
      account = Factory.insert(:account)
      attrs = %{account_id: account.id, kind: "ai_tokens", message: "m"}

      Repo.insert!(Feedback.create_changeset(%Feedback{}, attrs))

      assert {:error, changeset} = Repo.insert(Feedback.create_changeset(%Feedback{}, attrs))
      assert %{account_id: ["already has an open AI balance request"]} = errors_on(changeset)
    end
  end
end
