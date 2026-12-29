defmodule StabileoMarketing.Conversions do
  @moduledoc """
  Each event id is the one the browser's pixels send (the SHA-256 of the account's id, `first_save-<that hash>`,
  `activation-<that hash>`), so a platform counts the event once. `ReturnVisit` is the server's alone. Nothing is queued without `"consent" => true` in `attribution`:
  the browser sends it only after the person accepted advertising cookies. A platform gets a job only
  when its own settings are complete.
  """

  alias StabileoMarketing.Configs
  alias StabileoMarketing.Workers.{MetaConversionSender, TikTokConversionSender, XConversionSender}
  alias StabileoRepo.Schemas.Account

  # Loose on purpose: they only keep out what jsonb rejects (a NUL byte fails the
  # sign-up's transaction); Meta keeps adding suffixes to `_fbc`.
  @identifiers %{
    "fbp" => {:fbp, ~r/\Afb\.[\w.-]{1,500}\z/},
    "fbc" => {:fbc, ~r/\Afb\.[\w.-]{1,500}\z/},
    "ttp" => {:ttp, ~r/\A[\w.-]{1,200}\z/},
    "ttclid" => {:ttclid, ~r/\A[\w.+\/=~%-]{1,1000}\z/},
    "twclid" => {:twclid, ~r/\A[\w-]{1,200}\z/}
  }

  @names %{sign_up: "CompleteRegistration", first_save: "FirstSave", activation: "Activation", return: "ReturnVisit"}

  def advertising_consent?(%{"consent" => true}), do: true
  def advertising_consent?(_attribution), do: false

  def attribution(%{} = sent) do
    for {key, {field, pattern}} <- @identifiers,
        value = sent[key],
        is_binary(value) and value =~ pattern,
        into: %{},
        do: {field, value}
  end

  def attribution(_sent), do: %{}

  def enqueue_sign_up(%Account{} = account, attribution, page, metadata),
    do: enqueue(:sign_up, hash(account.id), account, attribution, page, metadata)

  def enqueue_first_save(%Account{} = account, attribution, page, metadata),
    do: enqueue(:first_save, "first_save-#{hash(account.id)}", account, attribution, page, metadata)

  @doc "`via` is what activated the account: `solve` or `tutorial`."
  def enqueue_activation(%Account{} = account, attribution, page, metadata, via),
    do: enqueue(:activation, "activation-#{hash(account.id)}", account, attribution, page, metadata, %{via: via})

  def enqueue_return(%Account{} = account, attribution, page, metadata),
    do: enqueue(:return, "return-#{hash(account.id)}", account, attribution, page, metadata)

  def credentials do
    case {Configs.meta_pixel_id(), Configs.meta_capi_access_token()} do
      {pixel_id, token} when is_binary(pixel_id) and is_binary(token) ->
        if pixel_id =~ ~r/\A\d+\z/, do: {:ok, pixel_id, token}, else: {:error, :not_configured}

      _ ->
        {:error, :not_configured}
    end
  end

  def tiktok_credentials do
    case {Configs.tiktok_pixel_id(), Configs.tiktok_events_access_token()} do
      {pixel_id, token} when is_binary(pixel_id) and is_binary(token) -> {:ok, pixel_id, token}
      _ -> {:error, :not_configured}
    end
  end

  def x_credentials do
    case {Configs.x_pixel_id(), Configs.x_conversions_access_token()} do
      {pixel_id, token} when is_binary(pixel_id) and is_binary(token) -> {:ok, pixel_id, token}
      _ -> {:error, :not_configured}
    end
  end

  defp enqueue(kind, event_id, account, attribution, page, metadata, data \\ %{}) do
    if advertising_consent?(attribution) do
      conversion = %{
        kind: kind,
        data: data,
        event_id: event_id,
        at: DateTime.utc_now(),
        url: page_url(page),
        email: account.email |> String.trim() |> String.downcase() |> hash(),
        external_id: hash(account.id),
        ip: text(metadata[:ip_address]),
        user_agent: text(metadata[:user_agent]),
        ids: attribution(attribution)
      }

      [&meta_job/1, &tiktok_job/1, &x_job/1]
      |> Enum.flat_map(&List.wrap(&1.(conversion)))
      |> insert_all()
    else
      {:ok, :no_consent}
    end
  end

  defp insert_all(jobs) do
    Enum.reduce_while(jobs, {:ok, []}, fn job, {:ok, inserted} ->
      case Oban.insert(job) do
        {:ok, job} -> {:cont, {:ok, [job | inserted]}}
        {:error, reason} -> {:halt, {:error, reason}}
      end
    end)
  end

  defp meta_job(conversion),
    do: if(configured?(credentials()), do: MetaConversionSender.new(%{events: [meta_event(conversion)]}))

  defp tiktok_job(conversion),
    do: if(configured?(tiktok_credentials()), do: TikTokConversionSender.new(%{events: [tiktok_event(conversion)]}))

  defp configured?({:ok, _pixel_id, _token}), do: true
  defp configured?(_credentials), do: false

  defp meta_event(conversion) do
    compact(%{
      event_name: @names[conversion.kind],
      event_time: DateTime.to_unix(conversion.at),
      event_id: conversion.event_id,
      action_source: "website",
      event_source_url: conversion.url,
      custom_data: if(conversion.data != %{}, do: conversion.data),
      user_data:
        compact(%{
          fbp: conversion.ids[:fbp],
          fbc: conversion.ids[:fbc],
          em: conversion.email,
          external_id: conversion.external_id,
          client_ip_address: conversion.ip,
          client_user_agent: conversion.user_agent
        })
    })
  end

  defp tiktok_event(conversion) do
    compact(%{
      event: @names[conversion.kind],
      event_time: DateTime.to_unix(conversion.at),
      event_id: conversion.event_id,
      user:
        compact(%{
          ttclid: conversion.ids[:ttclid],
          ttp: conversion.ids[:ttp],
          email: conversion.email,
          external_id: conversion.external_id,
          ip: conversion.ip,
          user_agent: conversion.user_agent
        }),
      page: %{url: conversion.url},
      properties: if(conversion.data != %{}, do: conversion.data)
    })
  end

  defp x_job(conversion) do
    with {:ok, _pixel_id, _token} <- x_credentials(),
         event_id when is_binary(event_id) <- Configs.x_event_id(conversion.kind) do
      XConversionSender.new(%{
        conversions: [
          compact(%{
            conversion_time: conversion.at |> DateTime.truncate(:millisecond) |> DateTime.to_iso8601(),
            event_id: event_id,
            conversion_id: conversion.event_id,
            event_source_url: conversion.url,
            identifiers: [
              compact(%{
                twclid: conversion.ids[:twclid],
                hashed_email: conversion.email,
                ip_address: conversion.ip,
                user_agent: conversion.user_agent
              })
            ]
          })
        ]
      })
    else
      _ -> nil
    end
  end

  defp page_url(page) when is_binary(page) do
    base = Application.get_env(:stabileo_auth, :app_frontend_url) || ""

    if text(page) == page and String.starts_with?(page, "/") and String.length(page) <= 512,
      do: base <> page,
      else: base <> "/"
  end

  defp page_url(_page), do: (Application.get_env(:stabileo_auth, :app_frontend_url) || "") <> "/"

  defp text(value) when is_binary(value) do
    if String.valid?(value) and not String.contains?(value, <<0>>), do: value
  end

  defp text(_value), do: nil

  defp hash(value) when value in [nil, ""], do: nil
  defp hash(value), do: Base.encode16(:crypto.hash(:sha256, value), case: :lower)

  defp compact(map), do: Map.reject(map, fn {_key, value} -> value in [nil, ""] end)
end
