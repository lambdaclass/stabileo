defmodule StabileoSites.FileFormat do
  @moduledoc "What a file is by its first bytes. Its name and what the browser says are not believed."

  @types %{
    "pdf" => "application/pdf",
    "jpeg" => "image/jpeg",
    "png" => "image/png",
    "webp" => "image/webp",
    "heic" => "image/heic",
    "dwg" => "image/vnd.dwg",
    "dxf" => "image/vnd.dxf",
    "ifc" => "application/x-step",
    "docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  }

  @head 4096

  def media_type(format), do: Map.fetch!(@types, format)

  def of_file(path) do
    case File.open(path, [:read, :binary], &IO.binread(&1, @head)) do
      {:ok, head} when is_binary(head) -> head |> of_head() |> or_unknown(path)
      _ -> {:error, :unsupported_format}
    end
  end

  defp or_unknown(:zip, path), do: office(path)
  defp or_unknown(nil, _path), do: {:error, :unsupported_format}
  defp or_unknown(format, _path), do: {:ok, format}

  defp of_head("%PDF-" <> _), do: "pdf"
  defp of_head(<<0xFF, 0xD8, 0xFF, _::binary>>), do: "jpeg"
  defp of_head(<<0x89, "PNG\r\n", 0x1A, "\n", _::binary>>), do: "png"
  defp of_head(<<"RIFF", _::32, "WEBP", _::binary>>), do: "webp"

  defp of_head(<<_::32, "ftyp", brand::binary-size(4), _::binary>>)
       when brand in ~w(heic heix hevc hevx mif1 msf1),
       do: "heic"

  defp of_head(<<"AC10", _::binary>>), do: "dwg"
  defp of_head("ISO-10303-21;" <> _), do: "ifc"
  defp of_head(<<"PK", 3, 4, _::binary>>), do: :zip

  defp of_head(head) do
    if head =~ ~r/\A(\xEF\xBB\xBF)?(\s*999\r?\n[^\n]*\n)*\s*0\r?\nSECTION\r?\n/, do: "dxf"
  end

  defp office(path) do
    case :zip.table(to_charlist(path)) do
      {:ok, entries} -> entries |> names() |> office_format()
      _ -> {:error, :unsupported_format}
    end
  end

  defp names(entries),
    do: for(entry when elem(entry, 0) == :zip_file <- entries, do: to_string(elem(entry, 1)))

  defp office_format(names) do
    cond do
      "word/document.xml" in names -> {:ok, "docx"}
      "xl/workbook.xml" in names -> {:ok, "xlsx"}
      true -> {:error, :unsupported_format}
    end
  end
end
