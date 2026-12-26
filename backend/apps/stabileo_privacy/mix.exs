defmodule StabileoPrivacy.MixProject do
  use Mix.Project

  def project do
    [
      app: :stabileo_privacy,
      version: "0.1.0",
      build_path: "../../_build",
      config_path: "../../config/config.exs",
      deps_path: "../../deps",
      lockfile: "../../mix.lock",
      elixir: "~> 1.18",
      elixirc_paths: elixirc_paths(Mix.env()),
      start_permanent: Mix.env() == :prod,
      deps: deps()
    ]
  end

  def application do
    [extra_applications: [:logger, :crypto], mod: {StabileoPrivacy.Application, []}]
  end

  defp elixirc_paths(:test), do: ["lib", "test/support"]
  defp elixirc_paths(_), do: ["lib"]

  defp deps do
    [
      {:stabileo_repo, in_umbrella: true},
      {:stabileo_utils, in_umbrella: true},
      {:stabileo_auth, in_umbrella: true},
      {:stabileo_marketing, in_umbrella: true},
      {:stabileo_billing, in_umbrella: true},
      {:stabileo_assignments, in_umbrella: true, only: :test},
      {:stabileo_projects, in_umbrella: true, only: :test},
      {:phoenix, "~> 1.7"},
      {:jason, "~> 1.4"},
      {:oban, "~> 2.19"}
    ]
  end
end
