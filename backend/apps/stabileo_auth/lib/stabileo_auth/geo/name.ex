defmodule StabileoAuth.Geo.Name do
  @moduledoc "A place name compared without case, accents or punctuation."

  def key(nil), do: nil

  def key(name) when is_binary(name) do
    name
    |> :unicode.characters_to_nfd_binary()
    |> String.replace(~r/\p{Mn}/u, "")
    |> String.downcase()
    |> String.replace(~r/[^\p{L}\p{N}]+/u, " ")
    |> String.trim()
    |> case do
      "" -> nil
      key -> key
    end
  end
end
