defmodule StabileoMarketing.EventIdentity do
  @moduledoc """
  Whose event it is, for everything that produces, sends, counts or erases conversions. The two
  SQL scripts in `scripts/privacy/` repeat these rules.

  An event names its account in one or two places, depending on the platform. It belongs to an
  account only when every one of them names it: two that disagree belong to nobody, and nothing
  sends or erases such an event on its own.
  """

  @prefixes %{sign_up: "", first_save: "first_save-", activation: "activation-", return: "return-"}
  @known @prefixes |> Map.values() |> Enum.reject(&(&1 == ""))

  def event_id(kind, account_hash), do: Map.fetch!(@prefixes, kind) <> account_hash

  @doc "`{:ok, account_hash}`, `:contradictory` or `:none`, for `:meta`, `:tiktok` or `:x`."
  def account(platform, event) do
    platform
    |> references(event)
    |> Enum.reject(&(&1 in [nil, ""]))
    |> Enum.map(&strip/1)
    |> Enum.uniq()
    |> case do
      [] -> :none
      [hash] when is_binary(hash) -> {:ok, hash}
      _several -> :contradictory
    end
  end

  defp references(:meta, %{} = event), do: [event["event_id"], nested(event["user_data"])]
  defp references(:tiktok, %{} = event), do: [event["event_id"], nested(event["user"])]
  defp references(:x, %{} = event), do: [event["conversion_id"]]
  defp references(_platform, _event), do: []

  defp nested(%{"external_id" => id}), do: id
  defp nested(_user), do: nil

  defp strip(id) when is_binary(id) do
    case Enum.find(@known, &String.starts_with?(id, &1)) do
      nil -> id
      prefix -> String.replace_prefix(id, prefix, "")
    end
  end

  defp strip(_id), do: :malformed
end
