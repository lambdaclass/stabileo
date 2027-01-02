defmodule StabileoSites.Storage.Folder do
  @moduledoc "A folder of this machine, `root`. For development and tests."

  @behaviour StabileoSites.Storage

  @impl true
  def put(key, path, opts) do
    target = path(key, opts)
    partial = "#{target}.#{System.unique_integer([:positive])}.part"

    with :ok <- File.mkdir_p(Path.dirname(target)),
         {:ok, _bytes} <- File.copy(path, partial) do
      linked = File.ln(partial, target)
      File.rm(partial)
      answer(linked)
    else
      error -> answer(error)
    end
  end

  @impl true
  def get(key, opts) do
    target = path(key, opts)
    if File.regular?(target), do: {:ok, {:file, target}}, else: {:error, :not_found}
  end

  @impl true
  def delete(key, opts) do
    case File.rm(path(key, opts)) do
      :ok -> :ok
      {:error, :enoent} -> :ok
      {:error, reason} -> {:error, {:unreachable, reason}}
    end
  end

  defp answer(:ok), do: :ok
  defp answer({:error, :eexist}), do: {:error, :exists}
  defp answer({:error, reason}), do: {:error, {:unreachable, reason}}

  defp path(key, opts), do: Path.join(Keyword.fetch!(opts, :root), key)
end
