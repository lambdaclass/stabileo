defmodule StabileoRepo.ExerciseVariant do
  @moduledoc false
  import Bitwise

  @token ~r/\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|[a-zA-Z_][a-zA-Z_0-9]*|./
  @mask 0xFFFFFFFF
  @support_types ~w(fixed pinned rollerX rollerY rollerZ guidedX guidedZ spring)

  def valid_definitions?(params, support_count) when is_map(params) do
    ranges = Map.get(params, "values", %{})
    choices = Map.get(params, "supportChoices", [])

    is_map(ranges) and
      Enum.all?(ranges, fn {name, range} ->
        is_binary(name) and Regex.match?(~r/^[A-Za-z_][A-Za-z0-9_]*$/, name) and
          match?({:ok, _}, range_value(range, 0))
      end) and is_list(choices) and Enum.all?(choices, &valid_choice?(&1, support_count)) and
      Enum.uniq_by(choices, & &1["support"]) == choices
  rescue
    _ in [ArithmeticError, ArgumentError, MatchError] -> false
  end

  def valid_definitions?(_, _), do: false

  def valid?(spec, seed) do
    params = Map.get(spec, "params", %{})

    case draw(Map.get(params, "values", %{}), seed) do
      {:ok, values} ->
        model = spec["model"]

        valid_geometry?(model, values) and
          valid_loads?(Map.get(model, "nodalLoads", []), ~w(fx fy mz), values) and
          valid_loads?(Map.get(model, "distributedLoads", []), ~w(qI qJ), values)

      :error ->
        false
    end
  rescue
    _ in [
      ArithmeticError,
      ArgumentError,
      MatchError,
      KeyError,
      FunctionClauseError,
      BadMapError,
      Protocol.UndefinedError
    ] ->
      false
  end

  defp valid_geometry?(model, values) do
    points =
      Enum.map(model["nodes"], fn [x, y] -> {evaluate(x, values), evaluate(y, values)} end)
      |> List.to_tuple()

    Enum.all?(model["elements"], fn [i, j] -> elem(points, i) != elem(points, j) end)
  end

  defp valid_choice?(%{"support" => index, "types" => [_ | _] = types}, count) do
    is_integer(index) and index >= 0 and index < count and
      Enum.all?(types, &(&1 in @support_types))
  end

  defp valid_choice?(_, _), do: false

  defp valid_loads?(loads, fields, values) do
    Enum.all?(loads, fn load ->
      Enum.all?(Map.take(load, fields), fn {_, expr} -> is_number(evaluate(expr, values)) end)
    end)
  end

  def syntax?(expr, names) do
    evaluate(expr, {:syntax, names})
    true
  rescue
    _ in [ArgumentError, MatchError, KeyError, FunctionClauseError, ArithmeticError] -> false
  end

  defp random(state) do
    state = state + 0x6D2B79F5 &&& @mask
    t = bxor(state, state >>> 15) * (state ||| 1) &&& @mask
    t = bxor(t, t + bxor(t, t >>> 7) * (t ||| 61)) &&& @mask
    {bxor(t, t >>> 14), state}
  end

  defp draw(ranges, seed) do
    Enum.sort_by(ranges, &elem(&1, 0))
    |> Enum.reduce_while({%{}, seed}, fn {key, range}, {values, state} ->
      {random, state} = random(state)

      case range_value(range, random) do
        {:ok, v} -> {:cont, {Map.put(values, key, v), state}}
        :error -> {:halt, :error}
      end
    end)
    |> case do
      {values, _} -> {:ok, values}
      :error -> :error
    end
  end

  defp range_value(%{"min" => lo, "max" => hi, "step" => step}, random)
       when is_number(lo) and is_number(hi) and is_number(step) and step > 0 and hi >= lo do
    parts = Enum.map([lo, hi, step], &Decimal.from_float(&1 * 1.0))
    exponent = Enum.min_by(parts, & &1.exp).exp

    [first, last, stride] =
      Enum.map(parts, &(&1.sign * &1.coef * Integer.pow(10, &1.exp - exponent)))

    n = div(last - first, stride)

    value_at = fn i ->
      {value, ""} = Float.parse("#{first + i * stride}e#{exponent}")
      value
    end

    if n <= 10_000 and distinct_grid?(value_at, 0, n, stride, exponent) do
      {:ok, value_at.(div(random * (n + 1), 0x100000000))}
    else
      :error
    end
  end

  defp range_value(_, _), do: :error

  defp distinct_grid?(_, i, i, _, _), do: true

  defp distinct_grid?(value, i, j, stride, exponent) do
    a = value.(i)
    b = value.(j)
    <<left::64>> = <<a::float>>
    <<right::64>> = <<b::float>>
    bin = max(band(left >>> 52, 0x7FF), band(right >>> 52, 0x7FF))
    power = max(bin, 1) - 1075
    step = stride * Integer.pow(10, max(exponent, 0)) * Integer.pow(2, max(-power, 0))
    spacing = Integer.pow(2, max(power, 0)) * Integer.pow(10, max(-exponent, 0))

    cond do
      a == b ->
        false

      j == i + 1 or step > spacing ->
        true

      left >>> 52 != right >>> 52 ->
        mid = div(i + j, 2)

        distinct_grid?(value, i, mid, stride, exponent) and
          distinct_grid?(value, mid, j, stride, exponent)

      step < spacing ->
        abs(right - left) == j - i

      true ->
        Enum.all?(i..min(i + 2, j - 1), fn k -> value.(k) < value.(k + 1) end)
    end
  end

  defp evaluate(v, _) when is_number(v), do: v * 1.0

  defp evaluate(%{"constant" => c, "terms" => [_ | _] = terms} = sum, values)
       when map_size(sum) == 2 and is_number(c) do
    Enum.reduce(terms, c * 1.0, fn name, total ->
      unless is_binary(name) and byte_size(name) <= 200 and
               Regex.match?(~r/\A[A-Za-z_][A-Za-z0-9_]*\z/, name),
             do: raise(ArgumentError)

      {value, []} = unary([name], values)
      total + value
    end)
  end

  defp evaluate(expr, values) when is_binary(expr) and byte_size(expr) <= 200 do
    tokens = Regex.scan(@token, expr) |> List.flatten()
    unless Enum.join(tokens) == expr, do: raise(ArgumentError)
    {value, []} = expression(Enum.reject(tokens, &(&1 == " ")), values)
    value
  end

  defp expression(tokens, values), do: chain(term(tokens, values), values, ["+", "-"], &term/2)
  defp term(tokens, values), do: chain(unary(tokens, values), values, ["*", "/"], &unary/2)

  defp chain({v, [op | rest] = tail}, values, ops, next) do
    if op in ops do
      {w, rest} = next.(rest, values)
      chain({operation(op, v, w, values), rest}, values, ops, next)
    else
      {v, tail}
    end
  end

  defp chain(done, _, _, _), do: done
  defp operation(_, _, _, {:syntax, _}), do: 0
  defp operation("+", a, b, _), do: a + b
  defp operation("-", a, b, _), do: a - b
  defp operation("*", a, b, _), do: a * b
  defp operation("/", a, b, _), do: a / b

  defp unary(["(" | rest], values) do
    {v, [")" | tail]} = expression(rest, values)
    {v, tail}
  end

  defp unary([sign | rest], values) when sign in ["+", "-"] do
    {v, tail} = unary(rest, values)
    {if(sign == "-", do: -v, else: v), tail}
  end

  defp unary([<<c, _::binary>> = name | rest], values)
       when c in ?a..?z or c in ?A..?Z or c == ?_ do
    v =
      case values do
        {:syntax, names} ->
          if Map.has_key?(names, name), do: 0, else: raise(KeyError)

        _ ->
          Map.fetch!(values, name)
      end

    {v, rest}
  end

  defp unary([token | rest], _) do
    {%Decimal{sign: sign, coef: coefficient, exp: exponent}, ""} = Decimal.parse(token)
    {number, ""} = Float.parse("#{sign * coefficient}e#{exponent}")
    {number, rest}
  end
end
