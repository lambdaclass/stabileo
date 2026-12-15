defmodule StabileoRepo.Schemas.AdSpend do
  @moduledoc """
  What a campaign, ad set or ad cost between two days, both included. `campaign`, `ad_set` and
  `ad` are the names the ads send as `utm_campaign`, `utm_term` and `utm_content`; an empty
  `ad_set` or `ad` is spend recorded for the level above. One line per source, level, span and
  currency: writing it again replaces the amount. Lines read from an ad platform also carry its
  ids for the campaign, ad set and ad, which stay the same when those are renamed, and how often
  the ad was shown (`impressions`) and how many clicks on its link it got (`clicks`); both are
  nil on a line that was typed or imported.
  """

  use StabileoRepo.Schema
  import Ecto.Changeset

  alias StabileoRepo.Schemas.Account

  @type t :: %__MODULE__{}

  @sources ~w(meta_api manual import)
  @channels ~w(google meta tiktok x search social referral email direct other)

  schema "ad_spend" do
    field(:source, :string)
    field(:channel, :string)
    field(:campaign, :string)
    field(:ad_set, :string, default: "")
    field(:ad, :string, default: "")
    field(:day_from, :date)
    field(:day_to, :date)
    field(:amount, :decimal)
    field(:currency, :string)
    field(:campaign_external_id, :string, default: "")
    field(:ad_set_external_id, :string, default: "")
    field(:ad_external_id, :string, default: "")
    field(:impressions, :integer)
    field(:clicks, :integer)

    belongs_to(:created_by, Account)

    timestamps()
  end

  def sources, do: @sources
  def channels, do: @channels

  def changeset(spend, attrs) do
    spend
    |> cast(attrs, [
      :source,
      :channel,
      :campaign,
      :ad_set,
      :ad,
      :day_from,
      :day_to,
      :amount,
      :currency,
      :campaign_external_id,
      :ad_set_external_id,
      :ad_external_id,
      :impressions,
      :clicks
    ])
    |> update_change(:campaign, &String.trim/1)
    |> update_change(:ad_set, &trim_or_empty/1)
    |> update_change(:ad, &trim_or_empty/1)
    |> update_change(:currency, &(&1 |> String.trim() |> String.upcase()))
    |> put_empty(:ad_set)
    |> put_empty(:ad)
    |> put_empty(:campaign_external_id)
    |> put_empty(:ad_set_external_id)
    |> put_empty(:ad_external_id)
    |> validate_required([:source, :channel, :campaign, :day_from, :day_to, :amount, :currency])
    |> validate_inclusion(:source, @sources)
    |> validate_inclusion(:channel, @channels)
    |> validate_length(:campaign, max: 255)
    |> validate_length(:ad_set, max: 255)
    |> validate_length(:ad, max: 255)
    |> validate_length(:campaign_external_id, max: 255)
    |> validate_length(:ad_set_external_id, max: 255)
    |> validate_length(:ad_external_id, max: 255)
    |> validate_format(:currency, ~r/^[A-Z]{3}$/, message: "must be a three-letter code")
    |> validate_number(:amount, greater_than_or_equal_to: 0, less_than: 1_000_000_000_000)
    |> validate_number(:impressions, greater_than_or_equal_to: 0)
    |> validate_number(:clicks, greater_than_or_equal_to: 0)
    |> validate_span()
    |> unique_constraint(
      [
        :source,
        :channel,
        :campaign,
        :ad_set,
        :ad,
        :day_from,
        :day_to,
        :currency,
        :ad_external_id
      ],
      name: :ad_spend_identity_index
    )
  end

  defp trim_or_empty(nil), do: ""
  defp trim_or_empty(value), do: String.trim(value)

  defp put_empty(changeset, field) do
    if get_field(changeset, field) == nil, do: put_change(changeset, field, ""), else: changeset
  end

  defp validate_span(changeset) do
    from = get_field(changeset, :day_from)
    to = get_field(changeset, :day_to)

    if from && to && Date.compare(from, to) == :gt,
      do: add_error(changeset, :day_to, "must not be before day_from"),
      else: changeset
  end
end
