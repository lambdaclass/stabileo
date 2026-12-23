defmodule StabileoMarketing.Suppression do
  @moduledoc """
  Read by every conversion worker right before it sends: only events of an account that still
  exists, is active and is not restricted by a privacy request go out. A job enqueued during an
  erasure, or taken by a worker while the erasure ran, sends nothing about that account. An event
  whose identifiers name two accounts goes nowhere (`StabileoMarketing.EventIdentity`).
  """

  import Ecto.Query

  alias StabileoMarketing.EventIdentity
  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.Account

  @doc "The events of `events` that may still be sent, for `platform` (`:meta`, `:tiktok`, `:x`)."
  def sendable(platform, events) when is_list(events) do
    hashes = events |> Enum.map(&account_hash(platform, &1)) |> Enum.filter(&is_binary/1)
    allowed = allowed(Enum.uniq(hashes))
    Enum.filter(events, &MapSet.member?(allowed, account_hash(platform, &1)))
  end

  def sendable(_platform, _events), do: []

  defp allowed([]), do: MapSet.new()

  defp allowed(hashes) do
    from(a in Account,
      where: a.is_active and is_nil(a.restricted_at),
      where:
        fragment("encode(sha256(convert_to(?::text, 'UTF8')), 'hex')", a.id) in ^hashes,
      select: fragment("encode(sha256(convert_to(?::text, 'UTF8')), 'hex')", a.id)
    )
    |> Repo.all()
    |> MapSet.new()
  end

  defp account_hash(platform, event) do
    case EventIdentity.account(platform, event) do
      {:ok, hash} -> hash
      _ -> nil
    end
  end
end
