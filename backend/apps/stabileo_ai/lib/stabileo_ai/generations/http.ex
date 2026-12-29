defmodule StabileoAi.Generations.Http do
  @moduledoc "The GET that reads a generation's report from OpenRouter, answered in JSON."

  @callback get(url :: String.t(), headers :: [{String.t(), String.t()}]) ::
              {:ok, status :: pos_integer(), body :: term()} | {:error, term()}
end
