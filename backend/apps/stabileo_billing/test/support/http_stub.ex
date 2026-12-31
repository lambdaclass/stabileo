defmodule StabileoBilling.HttpStub do
  @moduledoc """
  Paddle's API in tests: each request is sent to the test process as `{:paddle_request, method,
  path, body}` and answered by the function the test put under `:paddle_stub` in its process, or
  404 when it set none. A price is answered as our catalog has it unless the test says otherwise
  with `put_price/1`.
  """

  @behaviour StabileoBilling.Http

  alias StabileoRepo.Repo
  alias StabileoRepo.Schemas.BillingProviderPrice

  @impl true
  def request(method, url, headers, body) do
    path = URI.parse(url) |> then(&(&1.path <> if(&1.query, do: "?" <> &1.query, else: "")))
    send(self(), {:paddle_request, method, path, body, headers})

    case {Process.get(:paddle_stub), path} do
      {_fun, "/prices/" <> rest} -> price(String.replace_suffix(rest, "?include=product", ""))
      {nil, _path} -> not_found()
      {fun, _path} -> fun.(method, path, body)
    end
  end

  defp not_found, do: {:ok, 404, %{"error" => %{"code" => "not_found"}}}

  defp price(external_id) do
    case {Process.get(:paddle_price),
          Repo.get_by(BillingProviderPrice, external_price_id: external_id)} do
      {fun, row} when is_function(fun) -> fun.(row && entity(row))
      {nil, nil} -> not_found()
      {nil, row} -> {:ok, 200, %{"data" => entity(row)}}
    end
  end

  def entity(row) do
    price = Repo.preload(row, :price).price

    %{
      "id" => row.external_price_id,
      "product_id" => row.external_product_id,
      "status" => "active",
      "unit_price" => %{
        "amount" => Integer.to_string(price.unit_amount),
        "currency_code" => price.currency
      },
      "unit_price_overrides" => [],
      "billing_cycle" =>
        if(price.interval,
          do: %{"interval" => price.interval, "frequency" => price.interval_count}
        ),
      "trial_period" => nil,
      "tax_mode" => "external",
      "quantity" => %{"minimum" => 1, "maximum" => 1},
      "product" => %{
        "id" => row.external_product_id,
        "status" => "active",
        "tax_category" => "standard"
      }
    }
  end

  @doc "Answers every price read with `fun`, given the entity our catalog expects (nil when unknown)."
  def put_price(fun), do: Process.put(:paddle_price, fun)

  def put(fun), do: Process.put(:paddle_stub, fun)
end
