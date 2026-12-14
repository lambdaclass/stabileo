defmodule StabileoAuth.Accounts do
  @moduledoc false

  import Ecto.Query, only: [from: 2]

  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.Account

  def get_account(id) do
    case Ecto.UUID.cast(id) do
      {:ok, uuid} -> Repo.get(Account, uuid)
      :error -> nil
    end
  end

  def get_account_by_email(email) when is_binary(email) do
    Repo.get_by(Account, email: email |> String.trim() |> String.downcase())
  end

  def get_account_by_email(_email), do: nil

  def register(attrs) do
    attrs
    |> Account.registration_changeset()
    |> Repo.insert()
  end

  @doc """
  Hashes exactly once whether or not the email exists, so timing does not tell
  an unknown email from a wrong password. A disabled account is reported only
  to a caller who knows its password.
  """
  def authenticate(email, password) do
    account = get_account_by_email(email)

    case {Account.valid_password?(account, password), account} do
      {true, %Account{is_active: true}} -> {:ok, account}
      {true, %Account{is_active: false}} -> {:error, :account_disabled}
      _ -> {:error, :invalid_credentials}
    end
  end

  def record_sign_in(%Account{} = account) do
    account
    |> Account.sign_in_changeset()
    |> Repo.update()
  end

  @doc "Each session handed out marks the account active, from that session's address."
  def touch_activity(account_id, ip_address) do
    now = DateTime.utc_now() |> DateTime.truncate(:second)

    set =
      if ip_address, do: [last_active_at: now, last_ip: ip_address], else: [last_active_at: now]

    {count, _} = Repo.update_all(from(a in Account, where: a.id == ^account_id), set: set)
    if count == 1, do: :ok, else: {:error, :not_found}
  end

  def update_google_profile(%Account{} = account, claims) do
    account
    |> Account.google_profile_changeset(claims)
    |> Repo.update()
  end

  def update_profile(%Account{} = account, attrs) do
    account
    |> Account.profile_changeset(attrs)
    |> Repo.update()
  end
end
