defmodule StabileoMarketing.SignupSourcesTest do
  use StabileoMarketing.ConnCase, async: true

  alias StabileoMarketing.SignupSources
  alias StabileoRepo.Schemas.SignupSource

  defp classify(captured), do: captured |> SignupSources.normalize() |> SignupSources.classify()

  describe "classify/1" do
    test "a Google click id is a paid Google visit, placed by its network" do
      assert classify(%{"gclid" => "abc", "network" => "g"}) == %{channel: "google", paid: true, placement: "search"}
      assert classify(%{"gbraid" => "x"}).channel == "google"
    end

    test "Meta ads tagged as paid, and a bare fbclid whose payment is unknown" do
      assert classify(%{"utm_source" => "ig", "utm_medium" => "paid"}) == %{channel: "meta", paid: true, placement: "instagram"}
      assert classify(%{"fbclid" => "IwAR", "referrer" => "l.instagram.com"}) == %{channel: "meta", paid: nil, placement: "instagram"}
    end

    test "TikTok and X ads by their tags or their click id alone, and their organic links" do
      assert classify(%{"utm_source" => "tiktok", "utm_medium" => "paid", "utm_campaign" => "c1"}) == %{channel: "tiktok", paid: true, placement: nil}
      assert classify(%{"ttclid" => "E.C.P.abc"}) == %{channel: "tiktok", paid: true, placement: nil}
      assert classify(%{"utm_source" => "TikTok", "ttclid" => "E.C.P.abc"}) == %{channel: "tiktok", paid: true, placement: nil}
      assert classify(%{"utm_source" => "tiktok"}) == %{channel: "tiktok", paid: nil, placement: nil}
      assert classify(%{"referrer" => "www.tiktok.com"}) == %{channel: "tiktok", paid: false, placement: nil}

      assert classify(%{"utm_source" => "x", "utm_medium" => "paid"}) == %{channel: "x", paid: true, placement: nil}
      assert classify(%{"utm_source" => "twitter", "utm_medium" => "social"}) == %{channel: "x", paid: false, placement: nil}
      assert classify(%{"twclid" => "26l6412g5p4iyj65a2oic2ayg2", "referrer" => "t.co"}) == %{channel: "x", paid: true, placement: nil}
      assert classify(%{"referrer" => "t.co"}) == %{channel: "x", paid: false, placement: nil}
    end

    test "a Google click id still wins, and a Google network named x is not the X channel" do
      assert classify(%{"gclid" => "abc", "network" => "x", "twclid" => "t"}) == %{channel: "google", paid: true, placement: "pmax"}
    end

    test "organic search, social, email, referral and direct" do
      assert classify(%{"referrer" => "www.google.com"}) == %{channel: "search", paid: false, placement: "google"}
      assert classify(%{"referrer" => "linkedin.com"}) == %{channel: "social", paid: false, placement: "linkedin"}
      assert classify(%{"utm_medium" => "newsletter", "utm_source" => "fiuba"}).channel == "email"
      assert classify(%{"referrer" => "campus.fi.uba.ar"}) == %{channel: "referral", paid: false, placement: "campus.fi.uba.ar"}
      assert classify(%{}) == %{channel: "direct", paid: nil, placement: nil}
    end

    test "the code and the forums engineers share links in name their site" do
      assert classify(%{"referrer" => "github.com"}) == %{channel: "social", paid: false, placement: "github"}
      assert classify(%{"referrer" => "gist.github.com"}) == %{channel: "social", paid: false, placement: "github"}
      assert classify(%{"referrer" => "a-course.github.io"}) == %{channel: "referral", paid: false, placement: "a-course.github.io"}
      assert classify(%{"referrer" => "news.ycombinator.com"}) == %{channel: "social", paid: false, placement: "hackernews"}
      assert classify(%{"referrer" => "m.youtube.com"}) == %{channel: "social", paid: false, placement: "youtube"}
      assert classify(%{"referrer" => "m.facebook.com"}) == %{channel: "meta", paid: false, placement: "facebook"}
      assert classify(%{"referrer" => "x.com"}) == %{channel: "x", paid: false, placement: nil}
      assert classify(%{"referrer" => "www.reddit.com"}) == %{channel: "social", paid: false, placement: "reddit"}
    end

    test "an ad's appended parameters name the real campaign, whichever Meta app the click came from" do
      assert classify(%{"utm_source" => "ig", "utm_medium" => "paid", "utm_campaign" => "Stabileo · EN (30/day) [gos:1]", "fbclid" => "IwAR"}) ==
               %{channel: "meta", paid: true, placement: "instagram"}
    end
  end

  describe "whatever a browser sends" do
    @keys ~w(utm_source utm_medium utm_campaign utm_term utm_content network referrer trigger landing_page
             gclid gbraid wbraid fbclid ttclid twclid)
    @odd [
      nil, "", " ", ".", "..", "a..b", ".com", "github", "github.com.", "xn--80ak6aa92e.com", "[::1]", "192.0.2.1",
      "GITHUB.COM", "İ.com", "ß", "日本語", "\0", "\n", "%", "100%_", "'; --", "<b>", "null", "undefined", "paid", "CPC", "ig", "x",
      "google", "youtube", "tiktok", "g", "news.ycombinator.com", String.duplicate("a", 5000), String.duplicate("é.", 400),
      <<255>>, <<240, 159>>, 0, -1, 1.5, true, [], ["a"], %{}, %{"a" => 1}
    ]
    @channels ~w(google meta tiktok x social search email referral other direct)

    test "every pair of odd values gets one of the known channels" do
      for {key, other} <- Enum.zip(@keys, tl(@keys) ++ [hd(@keys)]), value <- @odd, with_value <- @odd do
        assert %{channel: channel, paid: paid, placement: placement} = classify(%{key => value, other => with_value})
        assert channel in @channels
        assert paid in [true, false, nil]
        assert is_nil(placement) or is_binary(placement)
      end
    end

    test "every odd referrer keeps its place under each medium and source" do
      for referrer <- @odd, medium <- @odd, source <- [nil, "ig", "google", "x", "tiktok", "newsletter"] do
        assert classify(%{"referrer" => referrer, "utm_medium" => medium, "utm_source" => source}).channel in @channels
      end
    end
  end

  describe "record/2" do
    test "keeps the tags, the trigger and the first visit, cut and cleaned" do
      account = Factory.insert(:account)

      assert {:ok, source} =
               SignupSources.record(account, %{
                 "utm_source" => "facebook",
                 "utm_medium" => "paid",
                 "utm_campaign" => "120210000",
                 "utm_content" => "120230000",
                 "utm_term" => " 120220000 ",
                 "landing" => "/es/register/",
                 "trigger" => "register.hero",
                 "first_seen" => "2026-11-01T12:30:00Z",
                 "fbclid" => "IwAR" <> <<0>> <> String.duplicate("x", 400),
                 "ttclid" => " E.C.P.abc ",
                 "twclid" => "26l6412g5p4iyj65a2oic2ayg2"
               })

      saved = Repo.get!(SignupSource, source.id)
      assert saved.account_id == account.id
      assert saved.channel == "meta"
      assert saved.paid == true
      assert saved.placement == "facebook"
      assert saved.utm_term == "120220000"
      assert saved.landing_path == "/es/register/"
      assert saved.trigger == "register.hero"
      assert saved.first_seen_at == ~U[2026-11-01 12:30:00Z]
      assert String.length(saved.fbclid) == 255
      refute String.contains?(saved.fbclid, <<0>>)
      assert saved.ttclid == "E.C.P.abc"
      assert saved.twclid == "26l6412g5p4iyj65a2oic2ayg2"
    end

    test "anything but a map is a direct visit" do
      account = Factory.insert(:account)
      assert {:ok, source} = SignupSources.record(account, "garbage")
      assert Repo.get!(SignupSource, source.id).channel == "direct"
    end
  end
end
