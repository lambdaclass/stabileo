defmodule StabileoBilling.DataCase do
  @moduledoc "Billing tests: a sandboxed repo, billing on, the sandbox catalog and the simulated provider."

  use ExUnit.CaseTemplate

  using do
    quote do
      use Oban.Testing, repo: StabileoRepo.Repo

      import Ecto.Query
      import StabileoBilling.DataCase
      import StabileoRepo.DataCase, only: [errors_on: 1]

      alias StabileoRepo.{Factory, Repo}
    end
  end

  setup tags do
    StabileoRepo.DataCase.setup_sandbox(tags)
    {:ok, _} = StabileoRepo.Features.set_billing_enabled(true)
    :ok = StabileoBilling.Catalog.ensure_sandbox_catalog()
    :ok
  end

  def price(key) do
    %{price: price} = Enum.find(StabileoBilling.Catalog.offer(), &(&1.product.key == key))
    StabileoRepo.Repo.preload(price, :product)
  end

  def use_provider(name) do
    config = Application.get_env(:stabileo_billing, :config)
    Application.put_env(:stabileo_billing, :config, Keyword.put(config, :provider, name))
    ExUnit.Callbacks.on_exit(fn -> Application.put_env(:stabileo_billing, :config, config) end)
  end

  def credits(n), do: n * StabileoBilling.credit_micros()

  @doc "The lab policy the first sandbox purchases were made under: a top-up for anyone."
  def lab_top_ups(mode \\ "test") do
    policy = StabileoRepo.Features.ai_credit_policy(mode) |> Map.put("top_ups", "anyone")
    {:ok, _} = StabileoRepo.Features.set_ai_credit_policy(policy, mode)
    :ok
  end
end
