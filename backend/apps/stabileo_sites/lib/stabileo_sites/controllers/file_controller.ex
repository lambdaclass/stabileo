defmodule StabileoSites.Controllers.FileController do
  @moduledoc "The body of an upload is the file itself, sent as `application/octet-stream`."

  use StabileoUtils.Controller

  action_fallback(StabileoUtils.FallbackController)

  alias StabileoSites.{DocumentJSON, FileFormat, Files}

  def create(conn, %{"id" => id}) do
    with {:ok, scope} <- Files.may_upload(conn.assigns.current_account, id),
         {:ok, received, conn} <- to_disk(conn) do
      kept = Files.keep(scope, fetch_query_params(conn).query_params["name"], received)
      File.rm(received.path)

      with {:ok, file} <- kept do
        conn |> put_status(:created) |> json(%{data: DocumentJSON.file(file)})
      end
    end
  end

  def content(conn, %{"id" => id, "file_id" => file_id}) do
    with {:ok, {file, content}} <- Files.content(conn.assigns.current_account, id, file_id) do
      conn
      |> put_resp_header("content-type", FileFormat.media_type(file.format))
      |> put_resp_header("x-content-type-options", "nosniff")
      |> put_resp_header("cache-control", "private, no-store")
      |> put_resp_header(
        "content-disposition",
        "attachment; filename*=UTF-8''" <> URI.encode(file.name, &URI.char_unreserved?/1)
      )
      |> send_content(content)
    end
  end

  def delete(conn, %{"id" => id, "file_id" => file_id}) do
    with {:ok, file} <- Files.discard(conn.assigns.current_account, id, file_id) do
      json(conn, %{data: DocumentJSON.file(file)})
    end
  end

  defp send_content(conn, {:file, path}), do: send_file(conn, 200, path)
  defp send_content(conn, {:binary, body}), do: send_resp(conn, 200, body)

  defp to_disk(conn) do
    path = Plug.Upload.random_file!("site")

    case File.open(path, [:write, :binary], &copy(conn, &1, :crypto.hash_init(:sha256), 0)) do
      {:ok, {:ok, _received, _conn} = done} ->
        put_elem(done, 1, Map.put(elem(done, 1), :path, path))

      {:ok, error} ->
        discard(path, error)

      {:error, _reason} ->
        discard(path, {:error, :storage_unavailable})
    end
  end

  defp discard(path, error) do
    File.rm(path)
    error
  end

  defp copy(conn, device, hash, bytes) do
    case read_body(conn, length: 1_000_000) do
      {:error, _reason} ->
        {:error, {:validation, %{file: ["did not arrive whole"]}}}

      {more, chunk, conn} ->
        bytes = bytes + byte_size(chunk)
        hash = :crypto.hash_update(hash, chunk)
        IO.binwrite(device, chunk)

        cond do
          bytes > Files.max_file_bytes() -> {:error, :file_too_large}
          more == :more -> copy(conn, device, hash, bytes)
          bytes == 0 -> {:error, {:validation, %{file: ["can't be blank"]}}}
          true -> {:ok, %{bytes: bytes, sha256: :crypto.hash_final(hash)}, conn}
        end
    end
  end
end
