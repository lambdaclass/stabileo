# Makefile for SIAM Journal on Control and Optimization (SICON) submission bundle:
# "The Price of Having No Preview in Stroke-Limited Seismic Isolation"

PDFLATEX        ?= pdflatex
BIBTEX          ?= bibtex
SIAM_MACROS_DIR ?= .

TEXENV          := TEXINPUTS="$(SIAM_MACROS_DIR)//:$$TEXINPUTS" BSTINPUTS="$(SIAM_MACROS_DIR)//:$$BSTINPUTS"
FLAGS           := -interaction=nonstopmode -halt-on-error
DEPS            := main.tex supplement.tex shared.tex refs.bib figures/*.pdf
CHECK_LOGS      := test -r main.log && test -r supplement.log && test -r main.blg && test -r supplement.blg && \
                   { grep -iE "undefined|rerun to get|there were multiply-defined" main.log supplement.log; rc=$$?; test $$rc -eq 1; } && \
                   { grep -iE "warning--|error message" main.blg supplement.blg; rc=$$?; test $$rc -eq 1; }

.NOTPARALLEL:
.DELETE_ON_ERROR:
.PHONY: all check clean distclean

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
	@$(CHECK_LOGS)

check:
	@$(CHECK_LOGS)

clean:
	rm -f main.aux main.bbl main.blg main.log main.out main.thm main.toc main.lof main.lot \
	      supplement.aux supplement.bbl supplement.blg supplement.log supplement.out supplement.thm supplement.toc supplement.lof supplement.lot

distclean: clean
	rm -f main.pdf supplement.pdf
