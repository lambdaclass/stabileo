defmodule StabileoRepo.Schemas.InstitutionTest do
  use StabileoRepo.DataCase, async: true

  alias StabileoRepo.Schemas.{AccountAnnotation, Institution, InstitutionDomain}

  describe "Institution" do
    test "name is required" do
      assert %{name: ["can't be blank"]} =
               errors_on(Institution.changeset(%Institution{}, %{name: "  "}))
    end

    test "kind must be one of the known kinds" do
      assert %{kind: ["is invalid"]} =
               errors_on(Institution.changeset(%Institution{}, %{name: "X", kind: "club"}))
    end

    test "country is a two-letter code, upcased; blanks are nil" do
      cs =
        Institution.changeset(%Institution{}, %{
          name: "X",
          country: " ar ",
          city: " ",
          website: ""
        })

      assert cs.valid?
      assert Ecto.Changeset.get_change(cs, :country) == "AR"
      assert Ecto.Changeset.get_field(cs, :city) == nil

      assert %{country: [_]} =
               errors_on(Institution.changeset(%Institution{}, %{name: "X", country: "ARG"}))
    end
  end

  describe "InstitutionDomain" do
    test "domain and institution_id are required" do
      errors = errors_on(InstitutionDomain.changeset(%InstitutionDomain{}, %{}))
      assert errors.domain == ["can't be blank"]
      assert errors.institution_id == ["can't be blank"]
    end

    test "is lowercased without its @, and must look like a domain" do
      cs =
        InstitutionDomain.changeset(%InstitutionDomain{}, %{
          domain: " @FI.UBA.ar ",
          institution_id: Ecto.UUID.generate()
        })

      assert Ecto.Changeset.get_change(cs, :domain) == "fi.uba.ar"

      for bad <- ["uba", "fi uba.ar", "x@fi.uba.ar", "-a.com"] do
        cs =
          InstitutionDomain.changeset(%InstitutionDomain{}, %{
            domain: bad,
            institution_id: Ecto.UUID.generate()
          })

        assert %{domain: ["must be a domain like fi.uba.ar"]} = errors_on(cs), bad
      end
    end

    test "unknown key (institution instead of institution_id) is dropped by cast" do
      cs =
        InstitutionDomain.changeset(%InstitutionDomain{}, %{
          domain: "a.com",
          institution: Ecto.UUID.generate()
        })

      assert %{institution_id: ["can't be blank"]} = errors_on(cs)
    end
  end

  describe "AccountAnnotation" do
    test "account_id is required and never cast" do
      cs =
        AccountAnnotation.changeset(%AccountAnnotation{}, %{
          account_id: Ecto.UUID.generate(),
          company: "Acme"
        })

      assert %{account_id: ["can't be blank"]} = errors_on(cs)
    end

    test "trims, clears blanks and upcases the country" do
      cs =
        AccountAnnotation.changeset(%AccountAnnotation{account_id: Ecto.UUID.generate()}, %{
          company: " Acme ",
          job_title: " ",
          country: "ar"
        })

      assert cs.valid?
      assert Ecto.Changeset.get_change(cs, :company) == "Acme"
      assert Ecto.Changeset.get_field(cs, :job_title) == nil
      assert Ecto.Changeset.get_change(cs, :country) == "AR"
    end

    test "a note longer than 2000 characters" do
      cs =
        AccountAnnotation.changeset(%AccountAnnotation{account_id: Ecto.UUID.generate()}, %{
          notes: String.duplicate("a", 2001)
        })

      assert %{notes: [_]} = errors_on(cs)
    end
  end
end
