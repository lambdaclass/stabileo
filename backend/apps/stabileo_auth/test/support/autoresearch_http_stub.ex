defmodule StabileoAuth.AutoresearchHttpStub do
  @moduledoc "Process-dictionary HTTP stub for Autoresearch key verification tests."

  @behaviour StabileoAuth.Autoresearch.HttpClient

  @key :autoresearch_http_stub_fn

  def stub(fun) when is_function(fun, 2) do
    Process.put(@key, fun)
    :ok
  end

  def clear do
    Process.delete(@key)
    :ok
  end

  @impl true
  def get_json(url, headers) do
    case Process.get(@key) do
      fun when is_function(fun, 2) -> fun.(url, headers)
      nil -> {:error, {:unstubbed_http_get, url}}
    end
  end
end
