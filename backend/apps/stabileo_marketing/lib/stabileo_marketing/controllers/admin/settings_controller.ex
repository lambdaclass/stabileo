defmodule StabileoMarketing.Controllers.Admin.SettingsController do
  use StabileoUtils.Controller

  alias StabileoMarketing.Configs
  alias StabileoMarketing.Workers.MetaSpendSync
  alias StabileoRepo.SystemSettings

  def show(conn, _params) do
    sync = SystemSettings.get(MetaSpendSync.status_key())
    json(conn, %{data: Map.put(Configs.admin_view(), :meta_ad_spend_sync, sync)})
  end
end
