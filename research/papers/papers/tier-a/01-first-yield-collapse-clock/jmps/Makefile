.NOTPARALLEL:
.DELETE_ON_ERROR:

PDFLATEX ?= pdflatex
BIBTEX ?= bibtex
PDFINFO ?= pdfinfo
PDFTOTEXT ?= pdftotext

PDFLATEX_FLAGS := -interaction=nonstopmode -halt-on-error -file-line-error

FIGURES := \
	figures/fig0a_mechanism_hysteresis_and_ratchet.pdf \
	figures/fig0b_basin_and_reflected_strip.pdf \
	figures/fig1_first_yield_clock_and_action_gap.pdf \
	figures/fig2_two_scale_proof_and_supermartingale.pdf \
	figures/fig3_prefactor_and_melnikov_turnover.pdf \
	figures/fig4_ductility_cliff_and_nested_crossovers.pdf \
	figures/fig5_2dof_counterexample_and_autocorrelation.pdf \
	figures/fig8_dual_frame_dichotomy.pdf

BUILD_OUTPUTS := \
	main.pdf supplement.pdf main.log supplement.log main.blg supplement.blg

INTERMEDIATES := \
	*.aux *.bbl *.blg *.log *.out *.spl *.toc *.lof *.lot *.fls *.fdb_latexmk

.PHONY: all verify clean distclean

all: $(BUILD_OUTPUTS) verify

# Coupled bidirectional xr-hyper build so main.pdf and supplement.pdf resolve all
# cross-document references cleanly without undefined-reference or rerun warnings.
# Tracking main.log, supplement.log, main.blg, and supplement.blg as grouped outputs
# guarantees that `make clean && make` rebuilds logs and passes `verify`.
$(BUILD_OUTPUTS) &: main.tex supplement.tex refs.bib $(FIGURES)
	$(PDFLATEX) $(PDFLATEX_FLAGS) main.tex
	$(BIBTEX) main
	$(PDFLATEX) $(PDFLATEX_FLAGS) supplement.tex
	$(BIBTEX) supplement
	$(PDFLATEX) $(PDFLATEX_FLAGS) main.tex
	$(PDFLATEX) $(PDFLATEX_FLAGS) main.tex
	$(PDFLATEX) $(PDFLATEX_FLAGS) supplement.tex
	$(PDFLATEX) $(PDFLATEX_FLAGS) supplement.tex
	$(PDFLATEX) $(PDFLATEX_FLAGS) main.tex

verify: $(BUILD_OUTPUTS) highlights.txt
	@set -e; \
	for f in main.log supplement.log main.blg supplement.blg highlights.txt; do \
	  test -r "$$f" || { echo "ERROR: $$f missing or unreadable" >&2; exit 1; }; \
	done; \
	for f in main.pdf supplement.pdf; do \
	  test -s "$$f" || { echo "ERROR: $$f missing or empty" >&2; exit 1; }; \
	done; \
	for log in main.log supplement.log; do \
	  for pat in '^!' 'LaTeX Warning:' 'Package .* Warning:' 'Class .* Warning:' \
	             'Overfull \\hbox' 'Overfull \\vbox' 'Undefined control sequence' \
	             'There were undefined references' 'There were multiply-defined labels' \
	             'Citation .* undefined' 'Reference .* undefined' \
	             'Rerun to get' 'pdfTeX warning'; do \
	    rc=0; grep -E "$$pat" "$$log" || rc=$$?; \
	    if [ "$$rc" -ne 1 ]; then \
	      echo "ERROR: $$log failed zero-match gate for '$$pat' (grep exit $$rc)" >&2; \
	      exit 1; \
	    fi; \
	  done; \
	done; \
	for blg in main.blg supplement.blg; do \
	  for pat in 'Warning--' 'error message' "I didn't find a database entry"; do \
	    rc=0; grep -E "$$pat" "$$blg" || rc=$$?; \
	    if [ "$$rc" -ne 1 ]; then \
	      echo "ERROR: $$blg failed zero-match gate for '$$pat' (grep exit $$rc)" >&2; \
	      exit 1; \
	    fi; \
	  done; \
	done; \
	for pdf in main.pdf supplement.pdf; do \
	  txt=$$($(PDFTOTEXT) "$$pdf" -) || { echo "ERROR: $(PDFTOTEXT) failed on $$pdf" >&2; exit 1; }; \
	  test -n "$$txt" || { echo "ERROR: $(PDFTOTEXT) extracted empty text from $$pdf" >&2; exit 1; }; \
	  rc=0; printf '%s\n' "$$txt" | grep -iE 'or?aganizationsep|organizationsep' || rc=$$?; \
	  if [ "$$rc" -ne 1 ]; then \
	    echo "ERROR: $$pdf contains literal organizationsep affiliation glitch (grep exit $$rc)" >&2; \
	    exit 1; \
	  fi; \
	done; \
	awk 'BEGIN{n=0; bad=0} NF>0{n++; if(length($$0)>85){print "ERROR: highlight line " NR " exceeds 85 chars (" length($$0) "): " $$0 > "/dev/stderr"; bad=1}} END{if(n!=5){print "ERROR: expected 5 highlights, found " n > "/dev/stderr"; bad=1} exit bad}' highlights.txt; \
	main_info=$$($(PDFINFO) main.pdf) || { echo "ERROR: $(PDFINFO) failed on main.pdf" >&2; exit 1; }; \
	supp_info=$$($(PDFINFO) supplement.pdf) || { echo "ERROR: $(PDFINFO) failed on supplement.pdf" >&2; exit 1; }; \
	main_pages=$$(printf '%s\n' "$$main_info" | awk '/^Pages:/ {print $$2}'); \
	supp_pages=$$(printf '%s\n' "$$supp_info" | awk '/^Pages:/ {print $$2}'); \
	test -n "$$main_pages" || { echo "ERROR: could not parse page count for main.pdf" >&2; exit 1; }; \
	test -n "$$supp_pages" || { echo "ERROR: could not parse page count for supplement.pdf" >&2; exit 1; }; \
	echo "VERIFY PASS: 0 LaTeX errors/warnings, 0 overfull hbox/vbox, 0 BibTeX warnings, 0 affiliation glitches, 5 valid highlights."; \
	echo "main.pdf      : $$main_pages pages"; \
	echo "supplement.pdf: $$supp_pages pages"

clean:
	rm -f $(INTERMEDIATES)

distclean: clean
	rm -f main.pdf supplement.pdf
