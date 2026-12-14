# Makefile for SIAM Journal on Applied Mathematics (SIAP) Submission Bundle
# Paper 15: "What Can a Complete Vibration Spectrum Certify About Static Load Capacity?"
#
# Usage:
#   make                                      # Build main.pdf and supplement.pdf (siamart*.cls on TEXINPUTS or in .)
#   make SIAM_MACROS=/path/to/siam_macros     # Build using siamart220329.cls / siamplain.bst from SIAM_MACROS
#   make SIAM_MACROS_DIR=/path/to/siam_macros # Alias for SIAM_MACROS
#   make rebuild                              # Forced clean-auxiliary rebuild (equivalent to: make distclean && make)
#   make clean                                # Remove LaTeX/BibTeX auxiliary files (keep PDFs)
#   make distclean                            # Remove auxiliary files and PDFs

PDFLATEX        ?= pdflatex
BIBTEX          ?= bibtex
SIAM_MACROS_DIR ?=
SIAM_MACROS     ?= $(SIAM_MACROS_DIR)
TEXENV          := $(if $(SIAM_MACROS),TEXINPUTS="$(SIAM_MACROS)//:$(TEXINPUTS)" BSTINPUTS="$(SIAM_MACROS)//:$(BSTINPUTS)",)
LATEXFLAGS      := -interaction=nonstopmode -halt-on-error

.DELETE_ON_ERROR:
.NOTPARALLEL:
.PHONY: all pdfs rebuild clean distclean

all: pdfs

pdfs: main.pdf supplement.pdf

rebuild: distclean pdfs

main.pdf supplement.pdf: main.tex supplement.tex shared.tex refs.bib figures/*.pdf
	$(TEXENV) $(PDFLATEX) $(LATEXFLAGS) supplement.tex
	$(TEXENV) $(PDFLATEX) $(LATEXFLAGS) main.tex
	$(TEXENV) $(BIBTEX) main
	$(TEXENV) $(BIBTEX) supplement
	$(TEXENV) $(PDFLATEX) $(LATEXFLAGS) supplement.tex
	$(TEXENV) $(PDFLATEX) $(LATEXFLAGS) main.tex
	$(TEXENV) $(PDFLATEX) $(LATEXFLAGS) supplement.tex
	$(TEXENV) $(PDFLATEX) $(LATEXFLAGS) main.tex
	$(TEXENV) $(PDFLATEX) $(LATEXFLAGS) supplement.tex
	$(TEXENV) $(PDFLATEX) $(LATEXFLAGS) main.tex
	@set -e; \
	test -r main.log && test -r supplement.log && test -r main.blg && test -r supplement.blg || { \
		echo "ERROR: missing or unreadable LaTeX/BibTeX log file" >&2; \
		rm -f main.pdf supplement.pdf; exit 1; \
	}; \
	rc=0; grep -qiE "undefined|rerun to get|there were multiply-defined|destination with the same identifier|Overfull \\\\hbox" main.log supplement.log || rc=$$?; \
	if [ "$$rc" -ne 1 ]; then \
		echo "ERROR: LaTeX log validation failed (grep exit $$rc)" >&2; \
		rm -f main.pdf supplement.pdf; exit 1; \
	fi; \
	rc=0; grep -qE "^Warning--|^I couldn't|error message" main.blg supplement.blg || rc=$$?; \
	if [ "$$rc" -ne 1 ]; then \
		echo "ERROR: BibTeX log validation failed (grep exit $$rc)" >&2; \
		rm -f main.pdf supplement.pdf; exit 1; \
	fi

clean:
	rm -f *.aux *.bbl *.blg *.log *.out *.toc *.lof *.lot *.thm *.fls *.fdb_latexmk *.synctex.gz

distclean: clean
	rm -f main.pdf supplement.pdf
