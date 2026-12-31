defmodule StabileoAuth.UserOAuth do
  @moduledoc """
  A code is traded only with the verifier of the attempt that asked for it. An existing
  account is linked by email only where Google answers for the address (Gmail, or `hd`).
  """

  require Logger

  alias StabileoAuth.{Accounts, Consents, Sessions, Tokens}
  alias StabileoRepo.{Features, Repo}
  alias StabileoRepo.Schemas.Account

  @code_ttl 60
  @signup_ttl 900
  @session_code "user_oauth_code"
  @signup_code "user_oauth_signup"
  @signup_token "user_signup"
  @reauth_code "user_oauth_reauth"
  @reauth_ttl 120
  @google_mail ~w(gmail.com googlemail.com)
  @google_profile ~w(given_name family_name picture)

  def challenge(verifier),
    do: :crypto.hash(:sha256, verifier) |> Base.url_encode64(padding: false)

  def valid_attempt?(attempt), do: is_binary(attempt) and attempt =~ ~r/\A[A-Za-z0-9_-]{43}\z/

  def sign_in(%{} = user, attempt, metadata \\ %{}) do
    email = user["email"]
    subject = user["sub"]

    cond do
      not Features.user_login_enabled?() -> {:error, :user_login_disabled}
      not valid_attempt?(attempt) -> {:error, :invalid_state}
      not present?(email) or not present?(subject) -> {:error, :callback_failed}
      user["email_verified"] != true -> {:error, :email_not_verified}
      true -> resolve(user, attempt, metadata)
    end
  end

  @doc """
  Re-authentication for an account that is already signed in: finds the account by Google's
  `sub` alone, and answers a code naming it and the action. It opens no session, creates no
  account, updates no profile and records no sign-in, and does not depend on `user_login_enabled`.
  """
  def reauth(%{} = user, attempt, purpose) when purpose in ["erasure"] do
    with true <- valid_attempt?(attempt) || {:error, :invalid_state},
         true <-
           (present?(user["sub"]) and user["email_verified"] == true) || {:error, :reauth_failed},
         %Account{is_active: true} = account <- Repo.get_by(Account, google_subject: user["sub"]) do
      {:ok,
       sign(
         %{
           "type" => @reauth_code,
           "account_id" => account.id,
           "sub" => user["sub"],
           "attempt" => attempt,
           "purpose" => purpose,
           "auth_time" => if(is_integer(user["auth_time"]), do: user["auth_time"])
         },
         @reauth_ttl
       )}
    else
      {:error, reason} -> {:error, reason}
      _ -> {:error, :reauth_failed}
    end
  end

  @doc """
  The account a re-authentication code names, when the verifier is its attempt's and the purpose
  matches. Checking spends nothing: the action it confirms spends `code_hash` once, in its own
  transaction. `auth_time` is when Google says the person last signed in, when Google said it.
  """
  def verify_reauth(code, verifier, purpose) do
    with {:ok, %{"type" => @reauth_code, "purpose" => ^purpose} = claims} <- verify(code),
         :ok <- same_attempt(claims, verifier) do
      {:ok,
       %{
         account_id: claims["account_id"],
         sub: claims["sub"],
         auth_time: claims["auth_time"],
         code_hash: :crypto.hash(:sha256, code) |> Base.encode16(case: :lower)
       }}
    else
      _ -> {:error, :reauth_required}
    end
  end

  def exchange(code, verifier, metadata \\ %{}) do
    with {:ok, claims} <- verify(code),
         :ok <- same_attempt(claims, verifier) do
      case claims do
        %{"type" => @session_code, "session_id" => _} ->
          open_session(claims, metadata)

        %{"type" => @signup_code} ->
          signup =
            claims
            |> Map.take(~w(sub email name) ++ @google_profile)
            |> Map.put("type", @signup_token)

          {:ok,
           %{
             signup_required: true,
             signup_token: sign(signup, @signup_ttl),
             email: claims["email"],
             name: claims["name"]
           }}

        _ ->
          {:error, :invalid_or_expired_code}
      end
    end
  end

  defp same_attempt(%{"attempt" => attempt}, verifier)
       when is_binary(attempt) and is_binary(verifier) do
    if Plug.Crypto.secure_compare(challenge(verifier), attempt),
      do: :ok,
      else: {:error, :invalid_or_expired_code}
  end

  defp same_attempt(_claims, _verifier), do: {:error, :invalid_or_expired_code}

  def register(token, attrs, metadata \\ %{}) do
    with :ok <- login_open(),
         {:ok, %{"type" => @signup_token} = claims} <- verify(token),
         :ok <- require_terms(attrs),
         {:ok, account} <- create_account(claims, attrs, metadata) do
      automatic_institution(account)
      StabileoAuth.sign_in(account, metadata, "app")
    else
      {:ok, _claims} -> {:error, :invalid_or_expired_code}
      {:error, reason} -> {:error, reason}
    end
  end

  defp resolve(user, attempt, metadata) do
    case find(user) do
      {:ok, account, link} ->
        with :ok <- ensure_active(account),
             {:ok, account} <- Accounts.update_google_profile(account, google_profile(user)),
             {:ok, session} <- Sessions.create_session(account, metadata, @code_ttl) do
          {:ok, session_code(session, attempt, link && user["sub"])}
        end

      :new ->
        claims = %{
          "type" => @signup_code,
          "attempt" => attempt,
          "sub" => user["sub"],
          "email" => String.downcase(user["email"]),
          "name" => name_of(user)
        }

        claims =
          user
          |> Map.take(@google_profile)
          |> Map.filter(fn {_k, v} -> is_binary(v) end)
          |> Map.merge(claims)

        {:ok, sign(claims, @code_ttl)}

      {:error, reason} ->
        {:error, reason}
    end
  end

  defp session_code(session, attempt, link) do
    claims = %{"type" => @session_code, "session_id" => session.id, "attempt" => attempt}
    claims = if link, do: Map.put(claims, "link", link), else: claims
    sign(claims, @code_ttl)
  end

  defp find(user) do
    case Repo.get_by(Account, google_subject: user["sub"]) do
      %Account{} = account -> {:ok, account, false}
      nil -> find_by_email(user, Accounts.get_account_by_email(user["email"]))
    end
  end

  defp find_by_email(_user, nil), do: :new

  defp find_by_email(user, %Account{google_subject: nil} = account) do
    if google_mail?(user), do: {:ok, account, true}, else: {:error, :email_in_use}
  end

  defp find_by_email(_user, %Account{}), do: {:error, :callback_failed}

  defp link_if(account, nil, _session), do: {:ok, account}

  defp link_if(account, subject, session) when is_binary(subject),
    do: link(account, subject, session)

  defp link(%Account{email_verified_at: nil} = account, subject, session) do
    Repo.transaction(fn ->
      with {:ok, account} <-
             account
             |> Ecto.Changeset.change(
               google_subject: subject,
               password_hash: nil,
               email_verified_at: now()
             )
             |> Ecto.Changeset.unique_constraint(:google_subject)
             |> Repo.update(),
           {:ok, _count} <- Sessions.revoke_all_except(account.id, session.id) do
        account
      else
        {:error, reason} -> Repo.rollback(reason)
      end
    end)
  end

  defp link(%Account{} = account, subject, _session) do
    account
    |> Ecto.Changeset.change(google_subject: subject)
    |> Ecto.Changeset.unique_constraint(:google_subject)
    |> Repo.update()
  end

  defp google_mail?(user) do
    domain = user["email"] |> String.downcase() |> String.split("@") |> List.last()
    hd = if is_binary(user["hd"]), do: String.downcase(user["hd"])
    domain in @google_mail or domain == hd
  end

  defp open_session(%{"session_id" => session_id} = claims, metadata) do
    with :ok <- login_open(),
         %{} = session <- Sessions.get_session(session_id),
         :ok <- Sessions.validate_session(session),
         %Account{is_active: true} = account <- Accounts.get_account(session.account_id),
         {:ok, account} <- link_if(account, claims["link"], session),
         {:ok, rotated} <-
           Sessions.rotate_session(session, metadata, Tokens.refresh_token_ttl("app")),
         {:ok, account} <- Accounts.record_sign_in(account) do
      StabileoAuth.session_payload(account, rotated, "app")
    else
      {:error, :user_login_disabled} -> {:error, :user_login_disabled}
      _ -> {:error, :invalid_or_expired_code}
    end
  end

  defp create_account(claims, attrs, metadata) do
    changeset =
      %{
        email: claims["email"],
        name: claims["name"],
        google_subject: claims["sub"],
        locale: attrs["locale"]
      }
      |> Map.reject(fn {_key, value} -> is_nil(value) end)
      |> Map.merge(google_profile(claims))
      |> Account.google_changeset()
      |> Ecto.Changeset.put_change(:signup_ip, metadata[:ip_address])

    Repo.transaction(fn ->
      with {:ok, account} <- Repo.insert(changeset),
           {:ok, :ok} <- Consents.record_sign_up(account, attrs, metadata),
           :ok <- after_sign_up(account, attrs, metadata) do
        account
      else
        {:error, reason} -> Repo.rollback(reason)
      end
    end)
  end

  defp automatic_institution(account) do
    StabileoAuth.Institutions.ensure_for_email(account.email)
  rescue
    error ->
      Logger.warning("automatic institution for #{account.id}: #{Exception.message(error)}")
  end

  defp after_sign_up(account, attrs, metadata) do
    case Application.get_env(:stabileo_auth, :after_sign_up) do
      nil -> :ok
      module -> module.after_sign_up(account, attrs, metadata)
    end
  end

  defp require_terms(%{"accept_terms" => true}), do: :ok

  defp require_terms(_attrs),
    do: {:error, {:validation, %{accept_terms: ["must be accepted"]}}}

  defp login_open do
    if Features.user_login_enabled?(), do: :ok, else: {:error, :user_login_disabled}
  end

  defp ensure_active(%Account{is_active: true}), do: :ok
  defp ensure_active(_account), do: {:error, :account_disabled}

  defp google_profile(user) do
    %{
      given_name: user["given_name"],
      family_name: user["family_name"],
      picture_url: user["picture"]
    }
    |> Map.reject(fn {_key, value} -> not is_binary(value) end)
  end

  defp name_of(user) do
    case user["name"] do
      name when is_binary(name) and name != "" -> String.trim(name)
      _ -> user["email"]
    end
  end

  defp sign(claims, ttl) do
    config = Joken.Config.default_claims(default_exp: ttl)
    Joken.generate_and_sign!(config, claims, signer())
  end

  defp verify(token) when is_binary(token) do
    case Joken.verify_and_validate(Joken.Config.default_claims(), token, signer()) do
      {:ok, claims} -> {:ok, claims}
      _ -> {:error, :invalid_or_expired_code}
    end
  end

  defp verify(_token), do: {:error, :invalid_or_expired_code}

  defp now, do: DateTime.utc_now() |> DateTime.truncate(:second)

  defp present?(value), do: is_binary(value) and value != ""

  defp signer,
    do: Joken.Signer.create("HS256", Application.fetch_env!(:stabileo_auth, :jwt_secret))
end
