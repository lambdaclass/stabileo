defmodule StabileoAuth.UserOAuthTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoAuth.{Sessions, UserOAuth}
  alias StabileoRepo.{Factory, Features}
  alias StabileoRepo.Schemas.{Account, Consent, Session}

  @verifier "this-browser-attempt-secret-0123456789abcdef"
  @attempt UserOAuth.challenge(@verifier)

  defp google(attrs \\ %{}) do
    Map.merge(
      %{
        "email" => "Person@Gmail.com",
        "email_verified" => true,
        "name" => "Person",
        "sub" => "g-person"
      },
      attrs
    )
  end

  setup do
    {:ok, _} = Features.set_user_login_enabled(true)
    :ok
  end

  defp signup_token(user \\ google()) do
    {:ok, code} = UserOAuth.sign_in(user, @attempt)
    {:ok, %{signup_required: true, signup_token: token}} = UserOAuth.exchange(code, @verifier)
    token
  end

  describe "someone new" do
    test "the code trades for a sign-up token with what Google said, and nothing is written" do
      before = Repo.aggregate(Account, :count)
      assert {:ok, code} = UserOAuth.sign_in(google(), @attempt)

      assert {:ok, answer} = UserOAuth.exchange(code, @verifier)
      assert answer.signup_required == true
      assert answer.email == "person@gmail.com"
      assert answer.name == "Person"
      assert is_binary(answer.signup_token)
      assert Repo.aggregate(Account, :count) == before
    end

    test "accepting the terms opens a verified Google account with no password" do
      token = signup_token()

      assert {:ok, payload} =
               UserOAuth.register(token, %{
                 "accept_terms" => true,
                 "usage_analytics" => true,
                 "locale" => "en"
               })

      account = Repo.get_by!(Account, email: "person@gmail.com")
      assert payload.account.id == account.id
      assert payload.account.consents.terms_current == true
      assert payload.account.consents.usage_analytics == true
      assert payload.account.consents.model_research == false
      assert account.google_subject == "g-person"
      assert account.password_hash == nil
      assert account.locale == "en"
      assert %DateTime{} = account.email_verified_at
      assert %DateTime{} = account.last_sign_in_at
      assert Repo.aggregate(from(c in Consent, where: c.account_id == ^account.id), :count) == 3
      assert is_binary(payload.access_token) and is_binary(payload.refresh_token)
    end

    test "terms alone opt into nothing optional" do
      {:ok, payload} = UserOAuth.register(signup_token(), %{"accept_terms" => true})
      account = Repo.get_by!(Account, email: "person@gmail.com")

      assert payload.account.consents.usage_analytics == false
      assert payload.account.consents.usage_analytics_decided == true
      assert payload.account.consents.model_research == false

      kinds =
        from(c in Consent, where: c.account_id == ^account.id, select: {c.kind, c.granted})
        |> Repo.all()
        |> Enum.sort()

      assert kinds == [{"model_research", false}, {"terms", true}, {"usage_analytics", false}]
    end

    test "only an explicit true turns an optional consent on at sign-up" do
      {:ok, payload} =
        UserOAuth.register(signup_token(), %{
          "accept_terms" => true,
          "usage_analytics" => "false",
          "model_research" => false
        })

      assert payload.account.consents.usage_analytics == false
      assert payload.account.consents.model_research == false

      {:ok, payload} =
        UserOAuth.register(
          signup_token(google(%{"sub" => "g-other", "email" => "other@gmail.com"})),
          %{
            "accept_terms" => true,
            "model_research" => true,
            "usage_analytics" => "yes"
          }
        )

      assert payload.account.consents.model_research == true
      assert payload.account.consents.usage_analytics == false

      {:ok, payload} =
        UserOAuth.register(
          signup_token(google(%{"sub" => "g-third", "email" => "third@example.invalid"})),
          %{"accept_terms" => true, "usage_analytics" => true}
        )

      assert payload.account.consents.usage_analytics == true
    end

    test "without the terms nothing is created" do
      token = signup_token()

      assert {:error, {:validation, %{accept_terms: ["must be accepted"]}}} =
               UserOAuth.register(token, %{"accept_terms" => false})

      assert Repo.get_by(Account, email: "person@gmail.com") == nil
    end

    test "the same sign-up token cannot open a second account" do
      token = signup_token()
      assert {:ok, _} = UserOAuth.register(token, %{"accept_terms" => true})

      assert {:error, changeset} = UserOAuth.register(token, %{"accept_terms" => true})
      errors = errors_on(changeset)

      assert errors[:email] == ["has already been taken"] or
               errors[:google_subject] == ["has already been taken"]

      assert Repo.aggregate(from(a in Account, where: a.email == "person@gmail.com"), :count) ==
               1
    end

    test "the sign-up token lasts its own 15 minutes and does not carry the attempt" do
      {:ok, claims} = Joken.peek_claims(signup_token())
      assert claims["exp"] - claims["iat"] == 900
      assert claims["type"] == "user_signup"
      refute Map.has_key?(claims, "attempt")
    end

    test "an address Google does not answer for still opens a new account" do
      user = google(%{"email" => "eng@studio.example", "sub" => "g-studio"})
      {:ok, payload} = UserOAuth.register(signup_token(user), %{"accept_terms" => true})
      assert payload.account.email == "eng@studio.example"
      assert Repo.get_by!(Account, email: "eng@studio.example").google_subject == "g-studio"
    end

    test "a callback code is not a sign-up token" do
      {:ok, code} = UserOAuth.sign_in(google(), @attempt)

      assert {:error, :invalid_or_expired_code} =
               UserOAuth.register(code, %{"accept_terms" => true})
    end
  end

  describe "what Google says about the person" do
    test "the sign-up keeps the given and family name, the picture and the address it came from" do
      token =
        signup_token(
          google(%{
            "given_name" => "Ana",
            "family_name" => "Pérez",
            "picture" => "https://lh3.googleusercontent.com/a/ana=s96-c"
          })
        )

      assert {:ok, _payload} =
               UserOAuth.register(token, %{"accept_terms" => true}, %{ip_address: "203.0.113.7"})

      account = Repo.get_by!(Account, email: "person@gmail.com")
      assert account.given_name == "Ana"
      assert account.family_name == "Pérez"
      assert account.picture_url == "https://lh3.googleusercontent.com/a/ana=s96-c"
      assert account.signup_ip == "203.0.113.7"
      assert account.last_ip == "203.0.113.7"
      assert %DateTime{} = account.last_active_at
    end

    test "signing up from an own domain gives it its automatic institution; a public mailbox does not" do
      token =
        signup_token(
          google(%{"email" => "ana@estudio-acme.com.ar", "hd" => "estudio-acme.com.ar"})
        )

      assert {:ok, _payload} = UserOAuth.register(token, %{"accept_terms" => true})

      account = Repo.get_by!(Account, email: "ana@estudio-acme.com.ar")

      assert %{name: "estudio-acme.com.ar", source: "domain"} =
               StabileoAuth.Institutions.for_accounts([account.id])[account.id]

      token = signup_token(google(%{"email" => "other@gmail.com", "sub" => "g-other"}))
      assert {:ok, _payload} = UserOAuth.register(token, %{"accept_terms" => true})
      assert Repo.aggregate(StabileoRepo.Schemas.Institution, :count) == 1
    end

    test "a blank name or a picture that is not https is left out and never costs the sign-up" do
      token =
        signup_token(google(%{"given_name" => "  ", "picture" => "javascript:alert(1)"}))

      assert {:ok, _payload} = UserOAuth.register(token, %{"accept_terms" => true})

      account = Repo.get_by!(Account, email: "person@gmail.com")
      assert account.given_name == nil
      assert account.picture_url == nil
      assert account.signup_ip == nil
    end

    test "a known person's names and picture follow Google at each sign-in, and a missing one stays" do
      account =
        Factory.insert(:account, email: "person@gmail.com")
        |> Ecto.Changeset.change(google_subject: "g-person", family_name: "Pérez")
        |> Repo.update!()

      assert {:ok, _code} = UserOAuth.sign_in(google(%{"given_name" => "Ana"}), @attempt)

      saved = Repo.get!(Account, account.id)
      assert saved.given_name == "Ana"
      assert saved.family_name == "Pérez"
    end
  end

  describe "a known person" do
    test "a code exchanged after sign-in was switched off opens nothing and links nothing" do
      account = Factory.insert(:account, email: "person@gmail.com")
      assert {:ok, code} = UserOAuth.sign_in(google(), @attempt)
      {:ok, _} = Features.set_user_login_enabled(false)

      assert {:error, :user_login_disabled} = UserOAuth.exchange(code, @verifier)
      saved = Repo.get!(Account, account.id)
      assert saved.google_subject == nil
      assert saved.password_hash != nil
    end

    test "a code nobody exchanges does not count as activity" do
      account = Factory.insert(:account, email: "person@gmail.com")
      assert {:ok, _code} = UserOAuth.sign_in(google(), @attempt)

      assert Repo.get!(Account, account.id).last_active_at == nil
    end

    test "is found by Google's subject, even after the email changed at Google" do
      account =
        Factory.insert(:account, email: "old@gmail.com")
        |> Ecto.Changeset.change(google_subject: "g-person")
        |> Repo.update!()

      {:ok, code} = UserOAuth.sign_in(google(%{"email" => "new@gmail.com"}), @attempt)
      assert {:ok, payload} = UserOAuth.exchange(code, @verifier)
      assert payload.account.id == account.id
      assert payload.account.email == "old@gmail.com"
    end

    test "the code opens one session and works once" do
      account = Factory.insert(:account, email: "person@gmail.com")
      {:ok, code} = UserOAuth.sign_in(google(), @attempt)

      assert {:ok, payload} = UserOAuth.exchange(code, @verifier)
      assert payload.account.email == "person@gmail.com"

      live =
        from(s in Session, where: s.account_id == ^account.id and is_nil(s.revoked_at))
        |> Repo.aggregate(:count)

      assert live == 1
      assert {:error, :invalid_or_expired_code} = UserOAuth.exchange(code, @verifier)
    end

    test "a verified account found by email takes the subject and keeps its sessions" do
      account =
        Factory.insert(:account, email: "person@gmail.com")
        |> Ecto.Changeset.change(
          email_verified_at: DateTime.utc_now() |> DateTime.truncate(:second)
        )
        |> Repo.update!()

      {:ok, earlier} = Sessions.create_session(account)

      assert {:ok, code} = UserOAuth.sign_in(google(), @attempt)
      assert Repo.get!(Account, account.id).google_subject == nil

      assert {:ok, %{account: %{id: id}}} = UserOAuth.exchange(code, @verifier)
      assert id == account.id
      saved = Repo.get!(Account, account.id)
      assert saved.google_subject == "g-person"
      assert Repo.get!(Session, earlier.id).revoked_at == nil
    end

    test "an account nobody verified loses its password and its sessions to the Google owner" do
      account = Factory.insert(:account, email: "person@gmail.com")
      {:ok, earlier} = Sessions.create_session(account)

      assert {:ok, code} = UserOAuth.sign_in(google(), @attempt)
      untouched = Repo.get!(Account, account.id)
      assert untouched.google_subject == nil
      assert untouched.password_hash != nil
      assert Repo.get!(Session, earlier.id).revoked_at == nil

      assert {:ok, %{account: %{id: id}, refresh_token: refresh}} =
               UserOAuth.exchange(code, @verifier)

      assert id == account.id
      assert is_binary(refresh)
      saved = Repo.get!(Account, account.id)
      assert saved.google_subject == "g-person"
      assert saved.password_hash == nil
      assert %DateTime{} = saved.email_verified_at
      refute Account.valid_password?(saved, Factory.password())
      assert %DateTime{} = Repo.get!(Session, earlier.id).revoked_at
    end

    test "an email already tied to another Google subject is refused" do
      Factory.insert(:account, email: "person@gmail.com")
      |> Ecto.Changeset.change(google_subject: "g-someone-else")
      |> Repo.update!()

      assert {:error, :callback_failed} = UserOAuth.sign_in(google(), @attempt)
    end

    test "a disabled account is refused before anything about it changes" do
      account = Factory.insert(:account, email: "person@gmail.com")
      {:ok, earlier} = Sessions.create_session(account)
      account = account |> Ecto.Changeset.change(is_active: false) |> Repo.update!()

      assert {:error, :account_disabled} = UserOAuth.sign_in(google(), @attempt)

      kept = Repo.get!(Account, account.id)
      assert kept.google_subject == nil
      assert Account.valid_password?(kept, Factory.password())
      assert Repo.get!(Session, earlier.id).revoked_at == nil
    end

    test "a code never traded leaves a session that ends with the code, and no sign-in" do
      account = Factory.insert(:account, email: "person@gmail.com")
      {:ok, _code} = UserOAuth.sign_in(google(), @attempt)

      [session] = Repo.all(from(s in Session, where: s.account_id == ^account.id))
      assert DateTime.diff(session.expires_at, DateTime.utc_now()) <= 60
      assert Repo.get!(Account, account.id).last_sign_in_at == nil
    end

    test "trading the code opens the full session and records the sign-in" do
      account = Factory.insert(:account, email: "person@gmail.com")
      {:ok, code} = UserOAuth.sign_in(google(), @attempt)
      {:ok, _payload} = UserOAuth.exchange(code, @verifier)

      [live] =
        Repo.all(from(s in Session, where: s.account_id == ^account.id and is_nil(s.revoked_at)))

      assert DateTime.diff(live.expires_at, DateTime.utc_now()) > 86_400
      assert %DateTime{} = Repo.get!(Account, account.id).last_sign_in_at
    end
  end

  describe "linking by email" do
    test "a Workspace address, with Google's hd, takes the subject" do
      account = Factory.insert(:account, email: "eng@studio.example")

      user =
        google(%{"email" => "eng@studio.example", "hd" => "studio.example", "sub" => "g-ws"})

      {:ok, code} = UserOAuth.sign_in(user, @attempt)
      assert {:ok, payload} = UserOAuth.exchange(code, @verifier)
      assert payload.account.id == account.id
      assert Repo.get!(Account, account.id).google_subject == "g-ws"
    end

    test "any other address is refused and the account stays as it was" do
      account =
        Factory.insert(:account, email: "eng@studio.example")
        |> Ecto.Changeset.change(
          email_verified_at: DateTime.utc_now() |> DateTime.truncate(:second)
        )
        |> Repo.update!()

      unverified = Factory.insert(:account, email: "other@studio.example")
      {:ok, earlier} = Sessions.create_session(unverified)

      for {email, sub} <- [{"eng@studio.example", "g-a"}, {"other@studio.example", "g-b"}] do
        assert {:error, :email_in_use} =
                 UserOAuth.sign_in(google(%{"email" => email, "sub" => sub}), @attempt)
      end

      assert {:error, :email_in_use} =
               UserOAuth.sign_in(
                 google(%{"email" => "eng@studio.example", "hd" => "other.example"}),
                 @attempt
               )

      assert Repo.get!(Account, account.id).google_subject == nil
      kept = Repo.get!(Account, unverified.id)
      assert kept.google_subject == nil
      assert Account.valid_password?(kept, Factory.password())
      assert Repo.get!(Session, earlier.id).revoked_at == nil
    end

    test "once linked, the subject finds the account whatever the address" do
      account =
        Factory.insert(:account, email: "eng@studio.example")
        |> Ecto.Changeset.change(google_subject: "g-ws")
        |> Repo.update!()

      {:ok, code} =
        UserOAuth.sign_in(google(%{"email" => "eng@studio.example", "sub" => "g-ws"}), @attempt)

      assert {:ok, payload} = UserOAuth.exchange(code, @verifier)
      assert payload.account.id == account.id
    end
  end

  describe "the attempt" do
    test "a code trades only with the verifier of the attempt that asked for it" do
      account = Factory.insert(:account, email: "person@gmail.com")
      {:ok, code} = UserOAuth.sign_in(google(), @attempt)

      for verifier <- ["another-tab-or-browser-secret-0123456789ab", nil, ""] do
        assert {:error, :invalid_or_expired_code} = UserOAuth.exchange(code, verifier)
      end

      assert {:ok, payload} = UserOAuth.exchange(code, @verifier)
      assert payload.account.id == account.id
    end

    test "someone new: another attempt's verifier gets no sign-up token" do
      {:ok, code} = UserOAuth.sign_in(google(), @attempt)

      assert {:error, :invalid_or_expired_code} =
               UserOAuth.exchange(code, "another-tab-or-browser-secret-0123456789ab")
    end

    test "a sign-in without a well-formed attempt is refused" do
      for attempt <- [nil, "", "short", String.duplicate("a", 43) <> "!"] do
        assert {:error, :invalid_state} = UserOAuth.sign_in(google(), attempt)
      end
    end
  end

  describe "refused" do
    test "an email Google did not verify" do
      assert {:error, :email_not_verified} =
               UserOAuth.sign_in(google(%{"email_verified" => false}), @attempt)
    end

    test "no subject or no email" do
      assert {:error, :callback_failed} = UserOAuth.sign_in(google(%{"sub" => nil}), @attempt)
      assert {:error, :callback_failed} = UserOAuth.sign_in(google(%{"email" => ""}), @attempt)
    end

    test "while user sign-in is off" do
      {:ok, _} = Features.set_user_login_enabled(false)
      assert {:error, :user_login_disabled} = UserOAuth.sign_in(google(), @attempt)
    end

    test "a forged or garbage code" do
      assert {:error, :invalid_or_expired_code} = UserOAuth.exchange("not-a-token", @verifier)
      assert {:error, :invalid_or_expired_code} = UserOAuth.exchange(nil, @verifier)
    end
  end

  test "correctly signed expired callback and signup tokens change no account or session" do
    {:ok, code} = UserOAuth.sign_in(google(), @attempt)
    signup = signup_token()
    signer = Joken.Signer.create("HS256", Application.fetch_env!(:stabileo_auth, :jwt_secret))

    expire = fn token ->
      {:ok, claims} = Joken.peek_claims(token)
      {:ok, expired, _} = Joken.encode_and_sign(Map.put(claims, "exp", 0), signer)
      expired
    end

    before = {Repo.all(Account), Repo.all(Session), Repo.all(Consent)}
    assert {:error, :invalid_or_expired_code} = UserOAuth.exchange(expire.(code), @verifier)

    assert {:error, :invalid_or_expired_code} =
             UserOAuth.register(expire.(signup), %{"accept_terms" => true})

    assert {Repo.all(Account), Repo.all(Session), Repo.all(Consent)} == before
  end

  describe "re-authentication" do
    setup do
      account =
        Factory.insert(:account, email: "reauth@example.invalid")
        |> Ecto.Changeset.change(google_subject: "g-reauth", password_hash: nil)
        |> Repo.update!()

      %{account: account}
    end

    defp reauth_user(attrs \\ %{}),
      do:
        Map.merge(
          %{
            "sub" => "g-reauth",
            "email" => "reauth@example.invalid",
            "email_verified" => true,
            "given_name" => "Changed"
          },
          attrs
        )

    test "names the account found by sub and changes nothing", %{account: account} do
      before = {Repo.all(Account), Repo.all(Session), Repo.all(Consent)}

      assert {:ok, code} = UserOAuth.reauth(reauth_user(), @attempt, "erasure")

      assert {:ok, %{account_id: id, sub: "g-reauth"}} =
               UserOAuth.verify_reauth(code, @verifier, "erasure")

      assert id == account.id
      assert {Repo.all(Account), Repo.all(Session), Repo.all(Consent)} == before
    end

    test "works while sign-in is closed", %{account: account} do
      {:ok, _} = Features.set_user_login_enabled(false)
      assert {:ok, code} = UserOAuth.reauth(reauth_user(), @attempt, "erasure")
      assert {:ok, %{account_id: id}} = UserOAuth.verify_reauth(code, @verifier, "erasure")
      assert id == account.id
    end

    test "an unknown sub, an email-only match, an unverified email or a disabled account get no code",
         %{account: account} do
      assert {:error, :reauth_failed} =
               UserOAuth.reauth(reauth_user(%{"sub" => "g-someone-else"}), @attempt, "erasure")

      assert {:error, :reauth_failed} =
               UserOAuth.reauth(reauth_user(%{"email_verified" => false}), @attempt, "erasure")

      account |> Ecto.Changeset.change(is_active: false) |> Repo.update!()
      assert {:error, :reauth_failed} = UserOAuth.reauth(reauth_user(), @attempt, "erasure")
      assert {:error, :invalid_state} = UserOAuth.reauth(reauth_user(), "short", "erasure")
      assert Repo.aggregate(Account, :count) == 1
    end

    test "a code trades only with its own verifier and purpose, and a sign-in code is not one" do
      {:ok, code} = UserOAuth.reauth(reauth_user(), @attempt, "erasure")

      assert {:error, :reauth_required} =
               UserOAuth.verify_reauth(code, "another-verifier-0123456789abcdefghijk", "erasure")

      assert {:error, :reauth_required} = UserOAuth.verify_reauth(code, @verifier, "other")
      assert {:error, :reauth_required} = UserOAuth.verify_reauth(nil, @verifier, "erasure")

      {:ok, _} = Features.set_user_login_enabled(true)
      {:ok, sign_in_code} = UserOAuth.sign_in(reauth_user(), @attempt)

      assert {:error, :reauth_required} =
               UserOAuth.verify_reauth(sign_in_code, @verifier, "erasure")
    end

    test "carries Google's auth_time and a hash of the code; an expired code is refused" do
      {:ok, code} =
        UserOAuth.reauth(reauth_user(%{"auth_time" => 1_800_000_000}), @attempt, "erasure")

      assert {:ok, reauth} = UserOAuth.verify_reauth(code, @verifier, "erasure")
      assert reauth.auth_time == 1_800_000_000
      assert reauth.code_hash == :crypto.hash(:sha256, code) |> Base.encode16(case: :lower)

      signer = Joken.Signer.create("HS256", Application.fetch_env!(:stabileo_auth, :jwt_secret))

      expired =
        Joken.generate_and_sign!(
          %{},
          %{
            "type" => "user_oauth_reauth",
            "purpose" => "erasure",
            "attempt" => @attempt,
            "account_id" => Ecto.UUID.generate(),
            "sub" => "g-reauth",
            "exp" => System.os_time(:second) - 1
          },
          signer
        )

      assert {:error, :reauth_required} = UserOAuth.verify_reauth(expired, @verifier, "erasure")
    end
  end
end
