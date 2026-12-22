defmodule StabileoRepo.Schemas.Account do
  @moduledoc """
  A person's identity: one email, one account. Holds credentials and the
  profile. `google_subject` is Google's stable id for the person (the `sub`
  claim); an account opened with Google has no password.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  @type t :: %__MODULE__{}

  @locales ~w(es en pt de fr tr hu it zh nl ru id ja vi ko pl)
  @profile_fields [:name, :company, :job_title, :country, :locale]

  schema "accounts" do
    field(:email, :string)
    field(:password, :string, virtual: true, redact: true)
    field(:password_hash, :string, redact: true)
    field(:google_subject, :string)
    field(:name, :string)
    field(:company, :string)
    field(:job_title, :string)
    field(:country, :string)
    field(:locale, :string, default: "es")
    field(:email_verified_at, :utc_datetime)
    field(:last_sign_in_at, :utc_datetime)
    field(:given_name, :string)
    field(:family_name, :string)
    field(:picture_url, :string)
    field(:signup_ip, :string)
    field(:last_ip, :string)
    field(:last_active_at, :utc_datetime)
    field(:is_active, :boolean, default: true)
    field(:restricted_at, :utc_datetime)

    timestamps()
  end

  def locales, do: @locales

  @doc "Sign-up: email, password and name are required."
  def registration_changeset(attrs) do
    %__MODULE__{}
    |> cast(attrs, [:email, :password, :name, :locale])
    |> validate_required([:email, :password, :name])
    |> validate_email()
    |> validate_profile()
    |> validate_password()
    |> hash_password()
  end

  def google_changeset(attrs) do
    %__MODULE__{}
    |> cast(attrs, [:email, :name, :locale, :google_subject])
    |> validate_required([:email, :name, :google_subject])
    |> validate_email()
    |> validate_profile()
    |> put_google_profile(attrs)
    |> unique_constraint(:google_subject)
    |> put_change(:email_verified_at, DateTime.utc_now() |> DateTime.truncate(:second))
  end

  @doc "What Google says about the person at each sign-in. A value Google does not send, or one too long to keep, is left as it was."
  def google_profile_changeset(account, attrs),
    do: account |> change() |> put_google_profile(attrs)

  @doc "Profile edits. Never touches email, credentials or status."
  def profile_changeset(account, attrs) do
    account
    |> cast(attrs, @profile_fields)
    |> update_change(:country, &upcase/1)
    |> validate_required([:name, :locale])
    |> validate_profile()
  end

  def password_changeset(account, attrs) do
    account
    |> cast(attrs, [:password])
    |> validate_required([:password])
    |> validate_password()
    |> hash_password()
  end

  def sign_in_changeset(account) do
    change(account, last_sign_in_at: DateTime.utc_now() |> DateTime.truncate(:second))
  end

  @doc "Runs a dummy hash when there is no account, so timing does not reveal which emails exist."
  def valid_password?(%__MODULE__{password_hash: hash}, password)
      when is_binary(hash) and is_binary(password) and byte_size(password) > 0 do
    Argon2.verify_pass(password, hash)
  end

  def valid_password?(_, _) do
    Argon2.no_user_verify()
    false
  end

  defp validate_email(changeset) do
    changeset
    |> update_change(:email, &(&1 |> trim() |> downcase()))
    |> validate_format(:email, ~r/^[^\s@]+@[^\s@]+$/, message: "must have @ sign and no spaces")
    |> validate_length(:email, max: 255)
    |> unique_constraint(:email)
  end

  defp validate_profile(changeset) do
    changeset
    |> update_change(:name, &trim/1)
    |> update_change(:company, &trim/1)
    |> update_change(:job_title, &trim/1)
    |> validate_length(:name, min: 1, max: 255)
    |> validate_length(:company, max: 255)
    |> validate_length(:job_title, max: 255)
    |> validate_format(:country, ~r/^[A-Z]{2}$/, message: "must be a two-letter ISO code")
    |> validate_inclusion(:locale, @locales)
  end

  defp put_google_profile(changeset, attrs) do
    Enum.reduce([:given_name, :family_name, :picture_url], changeset, fn field, acc ->
      case google_value(field, attrs[field] || attrs[Atom.to_string(field)]) do
        nil -> acc
        value -> put_change(acc, field, value)
      end
    end)
  end

  defp google_value(:picture_url, "https://" <> _ = url) when byte_size(url) <= 255, do: url
  defp google_value(:picture_url, _value), do: nil

  defp google_value(_name, value) when is_binary(value) do
    case String.trim(value) do
      "" -> nil
      name -> String.slice(name, 0, 255)
    end
  end

  defp google_value(_name, _value), do: nil

  defp validate_password(changeset) do
    validate_length(changeset, :password, min: 8, max: 72)
  end

  defp hash_password(changeset) do
    case {changeset.valid?, get_change(changeset, :password)} do
      {true, password} when is_binary(password) ->
        changeset
        |> put_change(:password_hash, Argon2.hash_pwd_salt(password))
        |> delete_change(:password)

      _ ->
        changeset
    end
  end

  defp trim(value) when is_binary(value), do: String.trim(value)
  defp trim(value), do: value

  defp downcase(value) when is_binary(value), do: String.downcase(value)
  defp downcase(value), do: value

  defp upcase(value) when is_binary(value), do: value |> String.trim() |> String.upcase()
  defp upcase(value), do: value
end
