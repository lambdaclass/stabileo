defmodule StabileoAuth.Annotations do
  @moduledoc "What admins note about an account, one row per account; never the account's own fields."

  import Ecto.Query

  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.{Account, AccountAnnotation, Institution}

  def for_accounts([]), do: %{}

  def for_accounts(account_ids) do
    from(n in AccountAnnotation, where: n.account_id in ^account_ids)
    |> Repo.all()
    |> Map.new(&{&1.account_id, &1})
  end

  @doc """
  Replaces the given fields and leaves the others as they are, in one statement, so two admins
  saving different fields at once both keep theirs. A blank field clears it. An institution must
  exist and be active.
  """
  def put(%Account{} = account, attrs, %Account{} = admin) do
    attrs = Map.take(attrs, Enum.map(AccountAnnotation.fields(), &Atom.to_string/1))

    given = for {field, _value} <- attrs, do: String.to_existing_atom(field)

    with :ok <- institution_ok(attrs["institution_id"]) do
      %AccountAnnotation{account_id: account.id}
      |> AccountAnnotation.changeset(attrs)
      |> Ecto.Changeset.put_change(:updated_by_id, admin.id)
      |> Repo.insert(
        on_conflict: {:replace, given ++ [:updated_by_id, :updated_at]},
        conflict_target: :account_id,
        returning: true
      )
    end
  end

  defp institution_ok(nil), do: :ok
  defp institution_ok(""), do: :ok

  defp institution_ok(id) do
    with {:ok, uuid} <- Ecto.UUID.cast(id),
         %Institution{is_active: true} <- Repo.get(Institution, uuid) do
      :ok
    else
      _ -> {:error, {:validation, %{institution_id: ["does not exist"]}}}
    end
  end

  def json(nil), do: nil

  def json(%AccountAnnotation{} = n) do
    Map.take(n, [:name, :company, :job_title, :country, :institution_id, :notes, :updated_at])
  end
end
