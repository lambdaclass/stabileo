# Makefile for SIAM Journal on Applied Mathematics (SIAP) submission bundle:
# "Rare-Gap Buckling in Intermittently Supported Members"

PDFLATEX    ?= pdflatex
BIBTEX      ?= bibtex
SIAM_MACROS ?= .

TEXENV      := TEXINPUTS="$(SIAM_MACROS)//:$$TEXINPUTS" BSTINPUTS="$(SIAM_MACROS)//:$$BSTINPUTS"
FLAGS       := -interaction=nonstopmode -halt-on-error
DEPS        := main.tex supplement.tex shared.tex refs.bib figures/*.pdf

.NOTPARALLEL:
.PHONY: all clean distclean

all: main.pdf supplement.pdf

main.pdf supplement.pdf: $(DEPS)
	$(TEXENV) $(PDFLATEX) $(FLAGS) supplement.tex
	$(TEXENV) $(PDFLATEX) $(FLAGS) main.tex
	$(TEXENV) $(BIBTEX) main
	$(TEXENV) $(BIBTEX) supplement
	$(TEXENV) $(PDFLATEX) $(FLAGS) supplement.tex
	$(TEXENV) $(PDFLATEX) $(FLAGS) main.tex
	$(TEXENV) $(PDFLATEX) $(FLAGS) supplement.tex
	$(TEXENV) $(PDFLATEX) $(FLAGS) main.tex
	$(TEXENV) $(PDFLATEX) $(FLAGS) supplement.tex
	@! grep -qiE "undefined|rerun to get|there were multiply-defined" main.log supplement.log

# `clean` removes auxiliary files while keeping compiled PDFs;
# use `make distclean && make` for a clean rebuild from scratch.
clean:
	rm -f main.aux main.bbl main.blg main.log main.out main.thm main.toc main.lof main.lot \
	      supplement.aux supplement.bbl supplement.blg supplement.log supplement.out supplement.thm supplement.toc supplement.lof supplement.lot

distclean: clean
	rm -f main.pdf supplement.pdf
