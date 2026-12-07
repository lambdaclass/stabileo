{
  description = "research-structural-engineering: Formally verified structural mechanics, Typst manuscripts, and codecheck tools";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ];
      forAll = f: nixpkgs.lib.genAttrs systems (s: f nixpkgs.legacyPackages.${s});
    in {
      packages = forAll (pkgs:
        let
          lib = pkgs.lib;
          typstFonts = pkgs.symlinkJoin {
            name = "research-typst-fonts";
            paths = [
              pkgs.newcomputermodern
              pkgs.libertinus
              pkgs.dejavu_fonts
            ];
          };
          papersSrc = lib.fileset.toSource {
            root = ./.;
            fileset = lib.fileset.intersection
              (lib.fileset.fromSource (lib.sources.cleanSource ./.))
              (lib.fileset.unions [
                ./papers
              ]);
          };
          pdfs = pkgs.stdenvNoCC.mkDerivation {
            pname = "research-structural-engineering-pdfs";
            version = "1.0.0";
            src = papersSrc;
            nativeBuildInputs = [ pkgs.typst pkgs.qpdf pkgs.poppler-utils ];
            dontConfigure = true;
            buildPhase = ''
              runHook preBuild
              export TYPST_FONT_PATHS="${typstFonts}/share/fonts"
              export SOURCE_DATE_EPOCH=1700000000
              mkdir -p build-pdfs tmp-pdfs
              for main in papers/tier-*/*/main.typ; do
                [ -e "$main" ] || continue
                slug="$(basename "$(dirname "$main")")"
                echo "Compiling $main -> build-pdfs/$slug.pdf"
                typst compile --root . --ignore-system-fonts --pdf-standard 1.4 --no-pdf-tags "$main" "tmp-pdfs/$slug.pdf"
                qpdf --linearize --deterministic-id --object-streams=disable "tmp-pdfs/$slug.pdf" "build-pdfs/$slug.pdf"
                pages="$(pdfinfo "build-pdfs/$slug.pdf" | awk '/^Pages:/ {print $2}')"
                size="$(wc -c < "build-pdfs/$slug.pdf")"
                echo "  OK: $slug.pdf ($pages pages, $size bytes, PDF 1.4 linearized)"
              done
              for supp in papers/tier-*/*/supplement.typ; do
                [ -e "$supp" ] || continue
                slug="$(basename "$(dirname "$supp")")"
                echo "Compiling $supp -> build-pdfs/$slug-supplement.pdf"
                typst compile --root . --ignore-system-fonts --pdf-standard 1.4 --no-pdf-tags "$supp" "tmp-pdfs/$slug-supplement.pdf"
                qpdf --linearize --deterministic-id --object-streams=disable "tmp-pdfs/$slug-supplement.pdf" "build-pdfs/$slug-supplement.pdf"
                pages="$(pdfinfo "build-pdfs/$slug-supplement.pdf" | awk '/^Pages:/ {print $2}')"
                size="$(wc -c < "build-pdfs/$slug-supplement.pdf")"
                echo "  OK: $slug-supplement.pdf ($pages pages, $size bytes, PDF 1.4 linearized)"
              done
              for guide in papers/tier-*/*/engineering-guide.typ; do
                [ -e "$guide" ] || continue
                slug="$(basename "$(dirname "$guide")")"
                echo "Compiling $guide -> build-pdfs/$slug-engineering-guide.pdf"
                typst compile --root . --ignore-system-fonts --pdf-standard 1.4 --no-pdf-tags "$guide" "tmp-pdfs/$slug-engineering-guide.pdf"
                qpdf --linearize --deterministic-id --object-streams=disable "tmp-pdfs/$slug-engineering-guide.pdf" "build-pdfs/$slug-engineering-guide.pdf"
                pages="$(pdfinfo "build-pdfs/$slug-engineering-guide.pdf" | awk '/^Pages:/ {print $2}')"
                size="$(wc -c < "build-pdfs/$slug-engineering-guide.pdf")"
                echo "  OK: $slug-engineering-guide.pdf ($pages pages, $size bytes, PDF 1.4 linearized)"
              done
              runHook postBuild
            '';
            installPhase = ''
              runHook preInstall
              mkdir -p "$out"
              cp build-pdfs/*.pdf "$out/"
              runHook postInstall
            '';
          };
        in {
          inherit pdfs typstFonts;
          default = pdfs;
        });

      apps = forAll (pkgs:
        let
          typstFonts = self.packages.${pkgs.stdenv.hostPlatform.system}.typstFonts;
          buildPdfsScript = pkgs.writeShellApplication {
            name = "build-pdfs";
            runtimeInputs = [ pkgs.typst pkgs.qpdf pkgs.poppler-utils pkgs.coreutils pkgs.gawk ];
            text = ''
              export TYPST_FONT_PATHS="${typstFonts}/share/fonts"
              export SOURCE_DATE_EPOCH=1700000000
              count=0
              tmpdir="$(mktemp -d)"
              trap 'rm -rf "$tmpdir"' EXIT
              for main in papers/tier-*/*/main.typ; do
                [ -e "$main" ] || continue
                dir="$(dirname "$main")"
                slug="$(basename "$dir")"
                out="$dir/paper.pdf"
                tmp="$tmpdir/$slug.pdf"
                echo "Compiling $main -> $out"
                typst compile --root . --ignore-system-fonts --pdf-standard 1.4 --no-pdf-tags "$main" "$tmp"
                qpdf --linearize --deterministic-id --object-streams=disable "$tmp" "$out"
                pages="$(pdfinfo "$out" | awk '/^Pages:/ {print $2}')"
                size="$(wc -c < "$out")"
                echo "  OK: $dir/paper.pdf ($pages pages, $size bytes, PDF 1.4 linearized)"
                count=$((count + 1))
              done
              for supp in papers/tier-*/*/supplement.typ; do
                [ -e "$supp" ] || continue
                dir="$(dirname "$supp")"
                slug="$(basename "$dir")"
                out="$dir/supplement.pdf"
                tmp="$tmpdir/$slug-supplement.pdf"
                echo "Compiling $supp -> $out"
                typst compile --root . --ignore-system-fonts --pdf-standard 1.4 --no-pdf-tags "$supp" "$tmp"
                qpdf --linearize --deterministic-id --object-streams=disable "$tmp" "$out"
                pages="$(pdfinfo "$out" | awk '/^Pages:/ {print $2}')"
                size="$(wc -c < "$out")"
                echo "  OK: $slug/supplement.pdf ($pages pages, $size bytes, PDF 1.4 linearized)"
                count=$((count + 1))
              done
              for guide in papers/tier-*/*/engineering-guide.typ; do
                [ -e "$guide" ] || continue
                dir="$(dirname "$guide")"
                slug="$(basename "$dir")"
                out="$dir/engineering-guide.pdf"
                tmp="$tmpdir/$slug-engineering-guide.pdf"
                echo "Compiling $guide -> $out"
                typst compile --root . --ignore-system-fonts --pdf-standard 1.4 --no-pdf-tags "$guide" "$tmp"
                qpdf --linearize --deterministic-id --object-streams=disable "$tmp" "$out"
                pages="$(pdfinfo "$out" | awk '/^Pages:/ {print $2}')"
                size="$(wc -c < "$out")"
                echo "  OK: $slug/engineering-guide.pdf ($pages pages, $size bytes, PDF 1.4 linearized)"
                count=$((count + 1))
              done
              echo "Built $count PDF(s) cleanly with Typst $(typst --version) + qpdf linearization."
            '';
          };
        in {
          build-pdfs = {
            type = "app";
            program = "${buildPdfsScript}/bin/build-pdfs";
          };
          default = {
            type = "app";
            program = "${buildPdfsScript}/bin/build-pdfs";
          };
        });

      checks = forAll (pkgs: {
        pdfs = self.packages.${pkgs.stdenv.hostPlatform.system}.pdfs;
      });

      devShells = forAll (pkgs:
        let
          # OpenSeesPy 3.8.0 as published on PyPI: a prebuilt opensees.so for CPython 3.12 (Linux only) that ships
          # its own BLAS, LAPACK and gfortran; autoPatchelf points it at those and at libstdc++.
          py312 = pkgs.python312;
          openseespylinux = py312.pkgs.buildPythonPackage {
            pname = "openseespylinux";
            version = "3.8.0.0";
            format = "wheel";
            src = pkgs.fetchurl {
              url = "https://files.pythonhosted.org/packages/a4/77/83cd6946a4710916e0a85df9fcd5271db3c94ac018a59f113acfd5ee40e2/openseespylinux-3.8.0.0-py3-none-any.whl";
              sha256 = "2307e40213f1d7128a5a5151d5c8beee8244b8b988528a58f5e44394a045ba64";
            };
            nativeBuildInputs = [ pkgs.autoPatchelfHook ];
            buildInputs = [ pkgs.stdenv.cc.cc.lib ];
            preFixup = ''
              addAutoPatchelfSearchPath $out/${py312.sitePackages}/openseespylinux/lib
            '';
            doCheck = false;
          };
          openseespy = py312.pkgs.buildPythonPackage {
            pname = "openseespy";
            version = "3.8.0.0";
            format = "wheel";
            src = pkgs.fetchurl {
              url = "https://files.pythonhosted.org/packages/5d/f0/7cf984fed2e96286427828a0b669d034f18b674ccc84042d20835a99d543/openseespy-3.8.0.0-py3-none-any.whl";
              sha256 = "ce6a43503b737025f763a87bebacb1cc2fbd82a156982647e9e014a11b85fdbd";
            };
            dependencies = [ openseespylinux ];
            doCheck = false;
          };
          # python3: the default interpreter, all prebuilt (obspy alone would mean ~185 source builds on 3.12).
          seismicPython = pkgs.python3.withPackages (p: [ p.numpy p.scipy p.numba p.obspy p.requests p.matplotlib ]);
          # python3.12: only what the OpenSees scripts need, because the OpenSeesPy wheel is built for CPython 3.12.
          openseesPython = py312.withPackages (p: [ p.numpy p.scipy p.numba ]
            ++ pkgs.lib.optional pkgs.stdenv.hostPlatform.isLinux openseespy);
          typstFonts = self.packages.${pkgs.stdenv.hostPlatform.system}.typstFonts;
          siamTexlive = pkgs.texliveSmall.withPackages (ps: with ps; [
            amsmath
            amsfonts
            amscls
            booktabs
            cleveref
            ntheorem
            lineno
            xstring
            mathtools
            enumitem
            microtype
            multirow
            caption
            subfig
            algorithms
            algorithmicx
            thmtools
            epstopdf-pkg
            cite
            latexmk
            xcolor
            hyperref
            geometry
            fancyhdr
            cm-super
            elsarticle
            natbib
          ]);
        in {
          default = pkgs.mkShell {
            packages = [
              pkgs.typst
              pkgs.qpdf
              pkgs.pandoc
              pkgs.poppler-utils
              pkgs.librsvg
              siamTexlive
              pkgs.elan # reads lean-toolchain
              pkgs.z3
              pkgs.rustc
              pkgs.cargo
              (pkgs.python3.withPackages (p: [
                p.z3-solver
                p.mpmath
                p.numpy
                p.scipy
                p.matplotlib
                p.pytest
              ]))
            ];
            TYPST_FONT_PATHS = "${typstFonts}/share/fonts";
            SOURCE_DATE_EPOCH = "1700000000";
          };
          # Earthquake catalog and simulations. `python3` runs the catalog and SDOF studies; `python3.12` runs the
          # OpenSeesPy scripts. seismicPython comes first so that `python3` is the full default environment.
          seismic = pkgs.mkShell {
            packages = [ seismicPython openseesPython ];
            SSL_CERT_FILE = "${pkgs.cacert}/etc/ssl/certs/ca-bundle.crt";
          };
        });
    };
}
