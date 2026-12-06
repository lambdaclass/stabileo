# Makefile for SIAM Journal on Applied Mathematics (SIAP) submission bundle:
# "Sharp Bounds on Seismic Separation under a Common Response-Spectrum Constraint"
#
# Usage:
#   make                                     # Build main.pdf (siamart220329.cls on TEXINPUTS or in .)
#   make SIAM_MACRO_DIR=/path/to/siam_macros # Build using external siamart220329.cls / siamplain.bst
#   make rebuild                             # Clean rebuild + strict log verification
#   make clean                               # Remove LaTeX/BibTeX auxiliary files (keep main.pdf)
#   make distclean                           # Remove auxiliary files and main.pdf

PDFLATEX        ?= pdflatex
BIBTEX          ?= bibtex
SIAM_MACRO_DIR  ?= .
SIAM_MACROS     ?= $(SIAM_MACRO_DIR)

TEXENV          := TEXINPUTS="$(SIAM_MACROS)//:$$TEXINPUTS" BSTINPUTS="$(SIAM_MACROS)//:$$BSTINPUTS"
FLAGS           := -interaction=nonstopmode -halt-on-error
RESOLVED_CLS    := $(shell $(TEXENV) kpsewhich siamart220329.cls 2>/dev/null)
RESOLVED_BST    := $(shell $(TEXENV) kpsewhich siamplain.bst 2>/dev/null)
DEPS            := main.tex refs.bib $(RESOLVED_CLS) $(RESOLVED_BST) \
                   figures/fig1_slow_envelope_hierarchy.pdf \
                   figures/fig2_unequal_and_witnesses.pdf \
                   figures/fig3_physical_counterexample.pdf \
                   figures/fig4_earthquake_benchmark.pdf

define VERIFY_LOGS
	@set -e; \
	test -r main.log && test -r main.blg || { \
		echo "ERROR: missing or unreadable main.log or main.blg" >&2; \
		exit 1; \
	}; \
	rc1=0; matches="$$(grep -E "LaTeX Warning:|LaTeX Font Warning:|Class .* Warning:|Package .* Warning:|Token not allowed in a PDF string|Overfull \\\\hbox|Overfull \\\\vbox|There were undefined references|There were multiply-defined|Rerun to get|destination with the same identifier" main.log)" || rc1=$$?; \
	if [ "$$rc1" -gt 1 ]; then \
		echo "ERROR: LaTeX log grep error (exit $$rc1)" >&2; \
		exit 1; \
	fi; \
	if [ "$$rc1" -eq 0 ]; then \
		rc2=0; printf '%s\n' "$$matches" | grep -vE "Package nameref Warning: The definition of \\\\label has changed!|Package hyperref Warning: The anchor of a bookmark and its parent's must not" || rc2=$$?; \
		if [ "$$rc2" -ne 1 ]; then \
			echo "ERROR: LaTeX log verification failed (filter exit $$rc2)" >&2; \
			exit 1; \
		fi; \
	fi; \
	rc=0; grep -E "^Warning--|^I couldn't|error message" main.blg || rc=$$?; \
	if [ "$$rc" -ne 1 ]; then \
		echo "ERROR: BibTeX log verification failed (grep exit $$rc)" >&2; \
		exit 1; \
	fi; \
	echo "VERIFY PASS: 0 LaTeX/Font/Class warnings, 0 unexpected Package warnings, 0 PDF-string warnings, 0 overfull hbox/vbox, 0 undefined/multiply-defined/duplicate-destination refs, 0 BibTeX warnings/errors."
endef

.NOTPARALLEL:
.DELETE_ON_ERROR:
.PHONY: all rebuild verify clean distclean

all: main.pdf

rebuild: distclean main.pdf

main.pdf: $(DEPS)
	$(TEXENV) $(PDFLATEX) $(FLAGS) main.tex
	$(TEXENV) $(BIBTEX) main
	$(TEXENV) $(PDFLATEX) $(FLAGS) main.tex
	$(TEXENV) $(PDFLATEX) $(FLAGS) main.tex
	$(VERIFY_LOGS)

verify: rebuild

clean:
	rm -f main.aux main.bbl main.blg main.log main.out main.thm main.toc main.lof main.lot \
	      main.fls main.fdb_latexmk main.synctex.gz

distclean: clean
	rm -f main.pdf
