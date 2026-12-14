### Fixed

#### A footing tie with no footing inside to tie to fails (2026-11-30)

A footing balanced by a tie with no footing inside to tie to showed "the slab must take its pull" as a passing line, and the footing could pass while nothing verified that pull. That line now fails. With a partner footing, the tie's stretch is checked as before.
