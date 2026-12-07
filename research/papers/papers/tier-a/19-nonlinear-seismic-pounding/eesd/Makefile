# Makefile for Earthquake Engineering & Structural Dynamics (EESD) submission bundle:
# "Inelastic Seismic Separation Bounds: Exact Equal-Period Yield-Asymmetry Pounding,
#  Play-Operator Difference Bounds, and Breakdown of Equivalent-Linear Rules"

PDFLATEX ?= pdflatex
BIBTEX   ?= bibtex

FLAGS    := -interaction=nonstopmode -halt-on-error
DEPS     := main.tex refs.bib figures/*.pdf

.DELETE_ON_ERROR:
.NOTPARALLEL:
.PHONY: all clean distclean

all: main.pdf

main.pdf: $(DEPS)
	$(PDFLATEX) $(FLAGS) main.tex
	$(BIBTEX) main
	$(PDFLATEX) $(FLAGS) main.tex
	$(PDFLATEX) $(FLAGS) main.tex
	@test -r main.log && test -r main.blg
	@grep -qiE 'undefined|rerun to get|there were multiply-defined|latex warning|^package [^:]+ warning:|overfull \\hbox' main.log; rc=$$?; if [ $$rc -ne 1 ]; then echo "FAIL: main.log check failed (grep exit $$rc)" >&2; exit 1; fi
	@grep -qiE 'warning--|error message' main.blg; rc=$$?; if [ $$rc -ne 1 ]; then echo "FAIL: main.blg check failed (grep exit $$rc)" >&2; exit 1; fi

clean:
	rm -f main.aux main.bbl main.blg main.log main.out main.toc main.lof main.lot main.fls main.fdb_latexmk

distclean: clean
	rm -f main.pdf
