defmodule StabileoAuth.Geo.Name do
  @moduledoc "Place names as the maps compare them. A name that is not valid UTF-8 counts as none."

  @doc "The name without a trailing district in parentheses: `Navi Mumbai (Ghansoli)` is `Navi Mumbai`."
  def plain(name) when is_binary(name) do
    if String.valid?(name) do
      name |> String.replace(~r/\s*\([^)]*\)\s*$/u, "") |> String.trim() |> blank()
    end
  end

  def plain(_name), do: nil

  @doc "The name without case, accents or punctuation."
  def key(name) when is_binary(name) do
    case :unicode.characters_to_nfd_binary(name) do
      nfd when is_binary(nfd) ->
        nfd
        |> String.replace(~r/\p{Mn}/u, "")
        |> String.downcase()
        |> String.replace(~r/[^\p{L}\p{N}]+/u, " ")
        |> String.trim()
        |> blank()

      _invalid ->
        nil
    end
  end

  def key(_name), do: nil

  defp blank(""), do: nil
  defp blank(name), do: name
end
