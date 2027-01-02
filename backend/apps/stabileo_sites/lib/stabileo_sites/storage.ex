defmodule StabileoSites.Storage do
  @moduledoc """
  Where the originals are. Configured in `config :stabileo_sites, storage: {module, opts}`; with
  none, as in production today, nothing can be loaded and every call answers `:storage_unavailable`.
  """

  @type key :: String.t()
  @type error :: {:error, :exists | :not_found | {:unreachable, term()}}

  @doc "Keeps the file at `path` under `key`. Never writes over one: that answers `:exists`."
  @callback put(key(), path :: Path.t(), opts :: keyword()) :: :ok | error()
  @callback get(key(), opts :: keyword()) ::
              {:ok, {:file, Path.t()} | {:binary, binary()}} | error()
  @doc "Deleting what is not there is `:ok`."
  @callback delete(key(), opts :: keyword()) :: :ok | error()

  def available do
    if adapter(), do: :ok, else: {:error, :storage_unavailable}
  end

  def put(key, path), do: run(& &1.put(key, path, &2))
  def get(key), do: run(& &1.get(key, &2))
  def delete(key), do: run(& &1.delete(key, &2))

  def key(%{id: id, site_id: site_id}), do: "sites/#{site_id}/#{id}"

  defp run(fun) do
    case adapter() do
      {module, opts} -> module |> fun.(opts) |> explain()
      nil -> {:error, :storage_unavailable}
    end
  end

  defp explain({:error, {:unreachable, _reason}}), do: {:error, :storage_unavailable}
  defp explain(result), do: result

  defp adapter, do: Application.get_env(:stabileo_sites, :storage)
end
