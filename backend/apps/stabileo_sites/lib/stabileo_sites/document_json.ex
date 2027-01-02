defmodule StabileoSites.DocumentJSON do
  @moduledoc false

  alias StabileoSites.{Documents, SiteJSON}

  def row(document) do
    document
    |> base()
    |> Map.put(:to, document.to_party && SiteJSON.party(document.to_party))
    |> Map.put(:current, document.current && version(document.current))
  end

  def full({scope, %{document: document} = all}) do
    may = fn who, states ->
      document.state in states and Documents.may_change?(scope, document, who)
    end

    document
    |> base()
    |> Map.merge(%{
      to: document.to_party && SiteJSON.party(document.to_party),
      loaded_by: SiteJSON.party(document.party),
      shared_with: Enum.map(document.shares, & &1.party_id),
      seen_by: Enum.map(all.seen_by, &SiteJSON.party/1),
      answers: all.answered && base(all.answered),
      answered_by: Enum.map(all.answers, &base/1),
      versions: Enum.map(document.versions, &version/1),
      can_issue: may.([:loader], ~w(draft)),
      can_close: may.([:loader, :sender], ~w(issued)),
      can_void: may.([:loader, :sender], ~w(draft issued closed))
    })
  end

  defp base(document) do
    document
    |> Map.take([
      :id,
      :kind,
      :number,
      :title,
      :state,
      :due_on,
      :issued_at,
      :revision,
      :inserted_at,
      :updated_at
    ])
    |> Map.put(:from, SiteJSON.party(document.from_party))
  end

  defp version(version) do
    version
    |> Map.take([
      :id,
      :position,
      :label,
      :body,
      :dated_on,
      :is_current,
      :replaced_at,
      :inserted_at
    ])
    |> Map.put(:files, Enum.map(version.files, &file/1))
  end

  def file(file) do
    file
    |> Map.take([:id, :name, :format, :bytes, :inserted_at])
    |> Map.put(:sha256, Base.encode16(file.sha256, case: :lower))
  end
end
