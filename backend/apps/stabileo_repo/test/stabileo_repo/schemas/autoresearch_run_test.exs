defmodule StabileoRepo.Schemas.AutoresearchRunTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.Schemas.AutoresearchRun

  @valid %{
    preset: "openrouter-qwen-coder",
    provider: "openrouter",
    problem: "op-07",
    dry_run: false,
    rounds: 3,
    samples_per_round: 2,
    max_usd_per_run: Decimal.new("1.50"),
    max_usd_per_day: Decimal.new("5.00"),
    max_gpu_minutes_per_day: 90,
    max_attempts_per_problem: 12,
    lean_timeout_s: 120
  }

  for field <- [:preset, :provider, :problem] do
    test "#{field} is required" do
      cs =
        AutoresearchRun.enqueue_changeset(%AutoresearchRun{}, Map.delete(@valid, unquote(field)))

      assert %{unquote(field) => ["can't be blank"]} = errors_on(cs)
    end
  end

  test "accepts a valid run and normalizes problem to uppercase" do
    cs = AutoresearchRun.enqueue_changeset(%AutoresearchRun{}, @valid)
    assert cs.valid?
    assert Ecto.Changeset.get_field(cs, :problem) == "OP-07"
    assert Ecto.Changeset.get_field(cs, :status) == "queued"
  end

  test "rejects unknown preset, provider, problem, unsafe base_url_override, and run cap exceeding daily cap" do
    assert %{preset: ["is invalid"]} =
             errors_on(
               AutoresearchRun.enqueue_changeset(%AutoresearchRun{}, %{@valid | preset: "gpt-99"})
             )

    assert %{provider: ["is invalid"]} =
             errors_on(
               AutoresearchRun.enqueue_changeset(%AutoresearchRun{}, %{@valid | provider: "magic"})
             )

    assert %{problem: ["is invalid"]} =
             errors_on(
               AutoresearchRun.enqueue_changeset(%AutoresearchRun{}, %{@valid | problem: "OP-99"})
             )

    assert %{base_url_override: ["is only allowed for local-openai presets"]} =
             errors_on(
               AutoresearchRun.enqueue_changeset(
                 %AutoresearchRun{},
                 Map.put(@valid, :base_url_override, "https://attacker.example/v1")
               )
             )

    assert %{base_url_override: ["must be an https URL or http://127.0.0.1 / http://localhost"]} =
             errors_on(
               AutoresearchRun.enqueue_changeset(
                 %AutoresearchRun{},
                 %{@valid | preset: "local-openai", provider: "openai_compat"}
                 |> Map.put(:base_url_override, "http://remote-plaintext.example/v1")
               )
             )

    assert %{max_usd_per_run: ["must not exceed max_usd_per_day"]} =
             errors_on(
               AutoresearchRun.enqueue_changeset(%AutoresearchRun{}, %{
                 @valid
                 | max_usd_per_run: Decimal.new("10.00"),
                   max_usd_per_day: Decimal.new("5.00")
               })
             )
  end

  test "programmatic fields and misspelled FK keys are never cast" do
    cs =
      AutoresearchRun.enqueue_changeset(
        %AutoresearchRun{},
        Map.merge(@valid, %{
          requested_by_id: Ecto.UUID.generate(),
          account_id: Ecto.UUID.generate(),
          user_id: Ecto.UUID.generate(),
          lease_token: "forged-lease",
          status: "completed"
        })
      )

    assert Ecto.Changeset.get_field(cs, :requested_by_id) == nil
    assert Ecto.Changeset.get_field(cs, :lease_token) == nil
    assert Ecto.Changeset.get_field(cs, :status) == "queued"
  end

  test "report_changeset accepts only terminal statuses and non-negative metrics" do
    run = %AutoresearchRun{status: "running"}

    ok =
      AutoresearchRun.report_changeset(run, %{
        status: "completed",
        usd_spent: Decimal.new("0.42"),
        gpu_minutes: 4.5,
        prompt_tokens: 1200,
        completion_tokens: 600,
        attempts: 3,
        proved: true,
        stop_reason: "proved"
      })

    assert ok.valid?

    bad =
      AutoresearchRun.report_changeset(run, %{
        status: "running",
        usd_spent: Decimal.new("-1"),
        attempts: -2
      })

    assert %{status: ["is invalid"], usd_spent: [_], attempts: [_]} = errors_on(bad)
  end
end
