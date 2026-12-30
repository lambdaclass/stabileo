defmodule StabileoPrivacy.S3Test do
  @moduledoc """
  The S3 client against the signatures AWS publishes and against `scripts/privacy/fake_s3.py`, which
  checks them with another implementation and fails on request.
  """

  use ExUnit.Case, async: false

  alias StabileoPrivacy.Store.S3

  @fake Path.expand("../../../../../scripts/privacy/fake_s3.py", __DIR__)
  @empty "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"

  describe "the examples of the AWS documentation" do
    @aws [
      access_key_id: "AKIAIOSFODNN7EXAMPLE",
      secret_access_key: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      region: "us-east-1"
    ]

    defp signature(method, path, query, headers, hash) do
      headers =
        [
          {"host", "examplebucket.s3.amazonaws.com"},
          {"x-amz-content-sha256", hash},
          {"x-amz-date", "20130524T000000Z"}
        ] ++ headers

      method
      |> S3.authorization(path, query, headers, hash, @aws)
      |> String.split("Signature=")
      |> List.last()
    end

    test "get an object, put one and list a bucket" do
      assert signature(:get, "/test.txt", [], [{"range", "bytes=0-9"}], @empty) ==
               "f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41"

      assert signature(
               :put,
               "/test%24file.text",
               [],
               [
                 {"date", "Fri, 24 May 2013 00:00:00 GMT"},
                 {"x-amz-storage-class", "REDUCED_REDUNDANCY"}
               ],
               "44ce7dd67c959e0d3524ffac1771dfbba87d2b6b4b4e99e42034a8b803f8b072"
             ) == "98ad721746da40c64f1a55b78f14c238d841ea1380cd77a1b5971af0ece108bd"

      assert signature(:get, "/", [{"max-keys", "2"}, {"prefix", "J"}], [], @empty) ==
               "34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7"
    end
  end

  describe "against a bucket" do
    setup do
      python = System.find_executable("python3") || flunk("python3 is needed for this test")
      dir = Path.join(System.tmp_dir!(), "fake-s3-#{System.unique_integer([:positive])}")

      server =
        Port.open({:spawn_executable, python}, [
          :binary,
          args: ["-B", "-I", @fake, "--dir", dir]
        ])

      {:os_pid, pid} = Port.info(server, :os_pid)

      port =
        receive(
          do: ({^server, {:data, line}} -> String.trim(line)),
          after: (15_000 -> flunk("no server"))
        )

      on_exit(fn ->
        System.cmd("kill", [to_string(pid)])
        Application.delete_env(:stabileo_privacy, :register)
        File.rm_rf!(dir)
      end)

      configure(endpoint: "http://127.0.0.1:#{port}")
      %{port: port, pid: pid}
    end

    defp configure(changes) do
      base = [
        bucket: "register",
        region: "auto",
        access_key_id: "writer",
        secret_access_key: "writer-secret",
        timeouts: {1_000, 1_000}
      ]

      current = Application.get_env(:stabileo_privacy, :register, base)
      Application.put_env(:stabileo_privacy, :register, Keyword.merge(current, changes))
    end

    defp fault(port, fault) do
      url = ~c"http://127.0.0.1:#{port}/__fault"

      {:ok, _} =
        :httpc.request(:post, {url, [], ~c"application/json", Jason.encode!(fault)}, [], [])
    end

    test "writes once, reads, replaces only what it read, and lists every page" do
      assert :ok = S3.put("head", "a", if: :absent)
      assert {:error, :exists} = S3.put("head", "b", if: :absent)
      assert {:ok, "a", tag} = S3.get("head")
      assert :ok = S3.put("head", "b", if: {:tag, tag})
      assert {:error, :exists} = S3.put("head", "c", if: {:tag, tag})
      assert {:error, :not_found} = S3.get("nothing")

      for n <- 1..8, do: assert(:ok = S3.put("entries/#{n}", "line #{n}", if: :absent))
      assert {:ok, listed} = S3.list("entries/")
      assert Enum.map(listed, & &1.key) == Enum.map(1..8, &"entries/#{&1}")
      assert hd(listed).md5 == :crypto.hash(:md5, "line 1") |> Base.encode16(case: :lower)
      assert {:ok, []} = S3.list("other/")
    end

    test "tells a locked object, missing permissions and wrong settings apart", %{port: port} do
      assert :ok = S3.put("entries/1", "line", if: :absent)
      assert {:error, :refused} = S3.put("entries/1", "line", if: :absent)
      assert {:error, :refused} = S3.put("entries/1", "other", [])
      assert {:error, :refused} = S3.delete("entries/1")
      assert :ok = S3.put("probe", "x", [])
      assert :ok = S3.delete("probe")

      configure(access_key_id: "reader", secret_access_key: "reader-secret")
      assert {:ok, "line", _} = S3.get("entries/1")
      assert {:error, :refused} = S3.put("entries/2", "line", if: :absent)

      configure(secret_access_key: "wrong")
      assert {:error, {:unreachable, "SignatureDoesNotMatch"}} = S3.get("entries/1")
      configure(secret_access_key: "reader-secret", bucket: "typo")
      assert {:error, {:unreachable, "NoSuchBucket"}} = S3.get("entries/1")
      configure(bucket: "register")
      fault(port, %{mode: "error"})
      assert {:error, {:unreachable, "SlowDown"}} = S3.list("entries/")
    end

    test "does not know whether a write whose answer was cut happened, and finds out by reading",
         %{
           port: port,
           pid: pid
         } do
      fault(port, %{mode: "after", match: "entries/1"})
      assert {:error, {:unreachable, _}} = S3.put("entries/1", "line", if: :absent)
      fault(port, %{mode: "drop", match: "entries/2"})
      assert {:error, {:unreachable, _}} = S3.put("entries/2", "line", if: :absent)
      fault(port, %{mode: "none"})
      assert {:ok, "line", _} = S3.get("entries/1")
      assert {:error, :not_found} = S3.get("entries/2")

      System.cmd("kill", [to_string(pid)])
      Process.sleep(300)
      assert {:error, {:unreachable, "failed_connect: " <> _}} = S3.get("entries/1")
    end
  end
end
