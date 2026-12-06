# Makefile for Earthquake Engineering & Structural Dynamics (EESD) submission bundle:
# "Exact Minimum Arias Intensity for a Coulomb Friction-Pendulum Base Isolator"

PDFLATEX ?= pdflatex
BIBTEX   ?= bibtex
FLAGS    := -interaction=nonstopmode -halt-on-error
FIGURES  := \
	figures/fig1_fps_system_and_phases.pdf \
	figures/fig2_phase_cascade_and_den_hartog.pdf \
	figures/fig3_optimal_waveforms.pdf \
	figures/fig4_epp_ratcheting.pdf
DEPS     := main.tex refs.bib $(FIGURES)

.DELETE_ON_ERROR:
.NOTPARALLEL:
.PHONY: all clean distclean check

all: main.pdf

main.pdf: $(DEPS)
	$(PDFLATEX) $(FLAGS) main.tex
	$(BIBTEX) main
	$(PDFLATEX) $(FLAGS) main.tex
	$(PDFLATEX) $(FLAGS) main.tex
	@$(MAKE) --no-print-directory check

check:
	@test -r main.log || { echo "FAIL: main.log missing (run 'make distclean && make')"; exit 1; }
	@test -r main.blg || { echo "FAIL: main.blg missing (run 'make distclean && make')"; exit 1; }
	@grep -iE "LaTeX Warning|Package .* Warning|pdfTeX warning|Overfull \\\\hbox|undefined|rerun to get|there were multiply-defined" main.log; \
	  rc=$$?; \
	  if [ $$rc -eq 0 ]; then echo "FAIL: LaTeX/pdfTeX warnings or overfull boxes found in main.log"; exit 1; \
	  elif [ $$rc -ne 1 ]; then echo "FAIL: grep error (exit $$rc) reading main.log"; exit $$rc; fi
	@grep -iE "Warning--|error message" main.blg; \
	  rc=$$?; \
	  if [ $$rc -eq 0 ]; then echo "FAIL: BibTeX warnings or errors found in main.blg"; exit 1; \
	  elif [ $$rc -ne 1 ]; then echo "FAIL: grep error (exit $$rc) reading main.blg"; exit $$rc; fi
	@echo "PASS: main.log and main.blg matched 0 checked LaTeX/package/pdfTeX/BibTeX warning, undefined-ref, rerun, or overfull-hbox patterns."

clean:
	rm -f main.aux main.bbl main.blg main.log main.out main.toc main.lof main.lot

distclean: clean
	rm -f main.pdf
