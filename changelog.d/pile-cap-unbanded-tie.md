### Fixed

#### A deep pile cap laid as an even mesh counts only the bars over its piles as its tie (2026-11-30)

When a cap's piles stand in lines, its tie is carried in bands over them. An adopted mesh with no bands was credited in full as the tie, so a mesh whose bars over the piles fall short still passed the tie check. Only the bars inside each band's width now count toward the tie; the rest count as the secondary mesh.
