# Makefile for Computer Methods in Applied Mechanics and Engineering (CMAME)
# Elsevier elsarticle Submission Bundle — Paper 08
# "Exact-Rational Prager--Synge Error Certification for Unstructured 3D Linear Elasticity
#  via Alfeld H(div) Stress Reconstruction"
#
# Usage:
#   make            # Build main.pdf if out of date (runs the log/BibTeX audit when rebuilding)
#   make check      # Audit existing main.log and main.blg (fails if logs are missing)
#   make verify     # Clean rebuild from scratch (distclean + build + strict audit)
#   make clean      # Remove LaTeX/BibTeX auxiliary files (keep main.pdf)
#   make distclean  # Remove auxiliary files and main.pdf

PDFLATEX   ?= pdflatex
BIBTEX     ?= bibtex
LATEXFLAGS := -interaction=nonstopmode -halt-on-error

FIGURES := \
	figures/fig1_prager_synge_hypercircle_geometry.pdf \
	figures/fig5_3d_global_comparison_and_scaling.pdf \
	figures/fig2_continuum_meshes_and_stresses.pdf \
	figures/fig3_mesh_convergence_guaranteed_brackets.pdf \
	figures/fig4_certcheckfem_runtime_and_tamper_audit.pdf

.DELETE_ON_ERROR:
.NOTPARALLEL:
.PHONY: all pdf check verify clean distclean

all: pdf

pdf: main.pdf

define AUDIT_LOGS
	@test -r main.log || { echo "ERROR: main.log missing (run make verify)" >&2; exit 1; }
	@test -r main.blg || { echo "ERROR: main.blg missing (run make verify)" >&2; exit 1; }
	@grep -qiE "warning--|error message" main.blg; rc=$$?; \
	  if [ $$rc -eq 0 ]; then \
	    echo "ERROR: BibTeX warnings/errors found in main.blg:" >&2; \
	    grep -niE "warning--|error message" main.blg >&2; exit 1; \
	  elif [ $$rc -ne 1 ]; then \
	    echo "ERROR: grep failed on main.blg (exit $$rc)" >&2; exit 1; \
	  fi
	@grep -qiE "undefined|rerun to get|there were multiply-defined|overfull \\\\hbox|latex warning|package .* warning|pdftex warning" main.log; rc=$$?; \
	  if [ $$rc -eq 0 ]; then \
	    echo "ERROR: LaTeX warnings/overfulls found in main.log:" >&2; \
	    grep -niE "undefined|rerun to get|there were multiply-defined|overfull \\\\hbox|latex warning|package .* warning|pdftex warning" main.log >&2; exit 1; \
	  elif [ $$rc -ne 1 ]; then \
	    echo "ERROR: grep failed on main.log (exit $$rc)" >&2; exit 1; \
	  fi
endef

main.pdf: main.tex refs.bib $(FIGURES)
	$(PDFLATEX) $(LATEXFLAGS) main.tex
	$(BIBTEX) main
	$(PDFLATEX) $(LATEXFLAGS) main.tex
	$(PDFLATEX) $(LATEXFLAGS) main.tex
	@if grep -qiE "rerun to get|label\(s\) may have changed" main.log; then \
	  $(PDFLATEX) $(LATEXFLAGS) main.tex; \
	fi
	$(AUDIT_LOGS)

check:
	$(AUDIT_LOGS)

verify: distclean
	$(MAKE) pdf

clean:
	rm -f *.aux *.bbl *.blg *.log *.out *.spl *.toc *.lof *.lot *.thm *.fls *.fdb_latexmk *.synctex.gz

distclean: clean
	rm -f main.pdf
