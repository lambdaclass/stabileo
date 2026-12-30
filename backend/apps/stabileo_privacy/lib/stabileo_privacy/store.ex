defmodule StabileoPrivacy.Store do
  @moduledoc """
  The storage outside the machine that keeps the register: private, S3-compatible, one bucket per
  environment. Keys are plain paths and carry nothing about a person.

  Errors: `:exists` (a conditional write found something else), `:refused` (the storage forbids it,
  by permissions or by a lock), `:not_found`, and `{:unreachable, reason}` for anything that leaves
  open whether the storage did it.
  """

  @type error :: {:error, :exists | :refused | :not_found | {:unreachable, term()}}

  @doc "Writes an object. `if: :absent` only when there is none; `if: {:tag, tag}` only over that one."
  @callback put(key :: String.t(), body :: binary(), opts :: keyword()) :: :ok | error()
  @callback get(key :: String.t()) :: {:ok, body :: binary(), tag :: String.t()} | error()
  @doc "Every object under a prefix, with the MD5 of its content when the storage gives it."
  @callback list(prefix :: String.t()) ::
              {:ok, [%{key: String.t(), md5: String.t() | nil}]} | error()
  @callback delete(key :: String.t()) :: :ok | error()
end
