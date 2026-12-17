defmodule StabileoRepo.Schemas.AutoresearchSubmissionTest do
  use ExUnit.Case, async: true

  alias StabileoRepo.Schemas.AutoresearchSubmission

  describe "public_changeset/2" do
    test "accepts valid engineer code report with optional contact email" do
      cs =
        AutoresearchSubmission.public_changeset(%AutoresearchSubmission{}, %{
          "category" => "code_clause",
          "target" => "  NBR 6118:2023 §17.4.2  ",
          "inputs" => "bw = 300 mm, d = 600 mm, fck = 30 MPa",
          "expected_vs_actual" => "Capacity drops when fck crosses 35 MPa",
          "contact_email" => " Engineer@Example.ORG ",
          "locale" => "pt-BR"
        })

      assert cs.valid?
      assert Ecto.Changeset.get_change(cs, :target) == "NBR 6118:2023 §17.4.2"
      assert Ecto.Changeset.get_change(cs, :contact_email) == "engineer@example.org"
      assert Ecto.Changeset.get_change(cs, :locale) == "pt"
    end

    test "accepts valid report without contact email when expected_vs_actual is given" do
      cs =
        AutoresearchSubmission.public_changeset(%AutoresearchSubmission{}, %{
          "category" => "solver_disagreement",
          "target" => "ETABS 21 vs Stabileo — 4-storey P-Delta frame",
          "expected_vs_actual" => "Base shear differs by 3.1% under second-order load case"
        })

      assert cs.valid?
    end

    test "rejects submission with neither inputs nor expected_vs_actual" do
      cs =
        AutoresearchSubmission.public_changeset(%AutoresearchSubmission{}, %{
          "target" => "ACI 318-25 §22.6.5.2"
        })

      refute cs.valid?

      assert {"include either worked inputs or expected vs. observed output", _} =
               cs.errors[:inputs]
    end

    test "rejects malformed email and invalid category" do
      cs =
        AutoresearchSubmission.public_changeset(%AutoresearchSubmission{}, %{
          "category" => "spam_category",
          "target" => "ACI 318",
          "inputs" => "d = 500 mm",
          "contact_email" => "not-an-email"
        })

      refute cs.valid?
      assert cs.errors[:category]
      assert cs.errors[:contact_email]
    end

    test "ignores privileged fields in public_changeset" do
      cs =
        AutoresearchSubmission.public_changeset(%AutoresearchSubmission{}, %{
          "target" => "Eurocode 3 §6.3.3",
          "inputs" => "HEB 400 S460",
          "status" => "resolved",
          "admin_notes" => "spoofed",
          "client_ip_hash" => "spoofed"
        })

      assert cs.valid?
      refute Map.has_key?(cs.changes, :status)
      refute Map.has_key?(cs.changes, :admin_notes)
      refute Map.has_key?(cs.changes, :client_ip_hash)
    end
  end

  describe "triage_changeset/2" do
    test "validates allowed triage statuses and trims notes" do
      cs =
        AutoresearchSubmission.triage_changeset(%AutoresearchSubmission{}, %{
          "status" => "triaged",
          "admin_notes" => "  Verified clause edition  "
        })

      assert cs.valid?
      assert Ecto.Changeset.get_change(cs, :admin_notes) == "Verified clause edition"

      bad =
        AutoresearchSubmission.triage_changeset(%AutoresearchSubmission{}, %{
          "status" => "bogus"
        })

      refute bad.valid?
      assert bad.errors[:status]
    end
  end
end
