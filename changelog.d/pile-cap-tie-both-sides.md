### Fixed

#### A deep pile cap's tie reads the heavier side of the column, and its proposed mesh carries it (2026-11-30)

The pile cap sheet's strut-and-tie tie summed only the piles on the +x/+y side of the column, so a moment loading the other side gave a tie up to about a quarter short. It now takes the heavier side in every combination. The proposed cap is re-read after its bands are laid and its bars raised until the tie, the secondary mesh and the minimum steel it reports are all met; a cap at a property line with its column past its piles no longer fails its own tie check.
