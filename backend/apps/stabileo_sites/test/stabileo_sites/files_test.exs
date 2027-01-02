defmodule StabileoSites.FilesTest do
  use StabileoRepo.DataCase, async: true

  import StabileoSites.SiteCase

  alias StabileoRepo.{Factory, Features}
  alias StabileoRepo.Schemas.SiteFile
  alias StabileoSites.{FileFormat, Files, Storage}

  setup do
    {:ok, _} = Features.set_sites_enabled(true)
    %{scope: open_site(Factory.insert(:account))}
  end

  defp on_disk(content) do
    path = Plug.Upload.random_file!("test")
    File.write!(path, content)
    path
  end

  defp received(content),
    do: %{
      path: on_disk(content),
      bytes: byte_size(content),
      sha256: :crypto.hash(:sha256, content)
    }

  defp zip(name) do
    {:ok, {_, bytes}} = :zip.create(~c"a.zip", [{to_charlist(name), "x"}], [:memory])
    bytes
  end

  test "the original comes back byte by byte", %{scope: scope} do
    content = "%PDF-1.7\n" <> :crypto.strong_rand_bytes(200_000)
    file = load(scope, content, "C:\\planos\\E 03.pdf")

    assert {:ok, {found, {:file, path}}} = Files.content(scope.account, scope.site.id, file.id)
    assert File.read!(path) == content
    assert {found.name, found.format, found.bytes} == {"E 03.pdf", "pdf", byte_size(content)}
    assert found.sha256 == :crypto.hash(:sha256, content)
  end

  test "a file is what its bytes say" do
    for {content, format} <- [
          {"%PDF-1.4", "pdf"},
          {<<0xFF, 0xD8, 0xFF, 0xE0, 1>>, "jpeg"},
          {<<0x89, "PNG\r\n", 0x1A, "\n", 1>>, "png"},
          {"RIFF1234WEBPVP8 ", "webp"},
          {<<0, 0, 0, 24, "ftypheic", 0>>, "heic"},
          {"AC1032 rest", "dwg"},
          {"  0\r\nSECTION\r\n", "dxf"},
          {"999\nmade by\n0\nSECTION\n", "dxf"},
          {"ISO-10303-21;\nHEADER;", "ifc"},
          {zip("word/document.xml"), "docx"},
          {zip("xl/workbook.xml"), "xlsx"}
        ] do
      assert {content, FileFormat.of_file(on_disk(content))} == {content, {:ok, format}}
      assert FileFormat.media_type(format) =~ "/"
    end

    for content <- [
          "",
          "<html><script>",
          "MZ program",
          zip("run.sh"),
          "<svg onload=x>",
          "PK",
          <<"PK", 3, 4, "broken">>
        ],
        do: assert({:error, :unsupported_format} = FileFormat.of_file(on_disk(content)))

    assert Enum.sort(SiteFile.formats()) ==
             ~w(docx dwg dxf heic ifc jpeg pdf png webp xlsx)
  end

  test "a name cannot carry a path nor control characters, and is never empty", %{scope: scope} do
    for {given, kept} <- [
          {"../../etc/passwd", "passwd"},
          {"a\r\nSet-Cookie: x.pdf", "aSet-Cookie: x.pdf"},
          {"  ", "file"},
          {nil, "file"},
          {%{"a" => 1}, "file"},
          {String.duplicate("ñ", 300) <> ".pdf", String.duplicate("ñ", 196) <> ".pdf"}
        ] do
      assert load(scope, "%PDF-", given).name == kept
    end
  end

  test "a site has a limit, counted with what is being loaded, and one over it leaves no trace",
       %{scope: scope} do
    assert {:ok, _} = Files.keep(scope, "a", received("%PDF-12345"), 15)
    assert {:error, :site_storage_full} = Files.keep(scope, "b", received("%PDF-1"), 15)
    assert {:ok, _} = Files.keep(scope, "c", received("%PDF-"), 15)
    assert Repo.aggregate(SiteFile, :count) == 2
  end

  test "a file nobody took can be thrown away, with its content; one in a document cannot", %{
    scope: scope
  } do
    loose = load(scope)
    {:ok, {_, {:file, path}}} = Files.content(scope.account, scope.site.id, loose.id)
    assert {:ok, _} = Files.discard(scope.account, scope.site.id, loose.id)
    refute File.exists?(path)
    refute Repo.get(SiteFile, loose.id)

    [%{files: [taken]}] = draft(scope).versions
    assert {:error, :not_found} = Files.discard(scope.account, scope.site.id, taken.id)
    assert {:ok, _} = Files.content(scope.account, scope.site.id, taken.id)
  end

  test "the folder never writes over an original", %{scope: scope} do
    file = load(scope, "%PDF-original")
    assert {:error, :exists} = Storage.put(Storage.key(file), on_disk("%PDF-other"))
    {:ok, {:file, path}} = Storage.get(Storage.key(file))
    assert File.read!(path) == "%PDF-original"

    assert path
           |> Path.dirname()
           |> File.ls!()
           |> Enum.all?(&(not String.ends_with?(&1, ".part")))

    assert :ok = Storage.delete("sites/none")
    assert {:error, :not_found} = Storage.get("sites/none")
  end
end
