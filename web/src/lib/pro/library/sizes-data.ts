import type { SizeRule } from './sizes';

/** By example: the groups the steel sheet changed, as `applyLibrarySizes` reads them. */
export const LIBRARY_SIZES: Readonly<Record<string, readonly SizeRule[]>> = {
  'pro-aircraft-hangar': [
    ["HEB 160", 'beam', 'chordBottom', "HEB 200"],
    ["HEB 160", 'beam', 'chordTop', "HEB 180"],
    ["HEB 160", 'brace', 'post', "HEB 180"],
    ["HEB 200", 'brace', 'diagonal', "HEB 280"],
    ["HEB 300", 'column', 'column', "CHS 406.4x12.7"],
    ["HEB 500", 'column', 'chord', "HEM 300"],
    ["L 102x102x9.5", 'brace', 'diagonal', "CHS 219.1x4.76"],
    ["L 102x102x9.5", 'brace', 'post', "L 127x127x11.1"],
    ["L 152x152x9.5", 'brace', 'bracing', "CHS 219.1x7.95"],
    ["L 152x152x9.5", 'brace', 'diagonal', "CHS 219.1x7.95"],
    ["Pentaka C 200x80x30x2", 'brace', 'bracing', "Pentaka C 200x100x30x3.2"],
    ["Pentaka C 300x80x30x2", 'beam', 'beam', "Pentaka C 280x100x30x4.75"],
  ],
  'pro-arch-basket-handle': [
    ["CHS 127x6.35", 'brace', 'bracing', "CHS 219.1x4.76"],
  ],
  'pro-arch-bowstring': [
    ["CHS 127x6.35", 'brace', 'bracing', "CHS 168.3x4"],
  ],
  'pro-arch-inclined-footbridge': [
    ["CHS 101.6x6.35", 'brace', 'bracing', "CHS 168.3x4"],
  ],
  'pro-arch-network': [
    ["CHS 101.6x6.35", 'brace', 'bracing', "CHS 127x3.2"],
    ["CHS 101.6x6.35", 'brace', 'diagonal', "CHS 219.1x4.76"],
    ["HEB 600", 'beam', 'secondary', "HEB 650"],
  ],
  'pro-arena-space-grid': [
    ["CHS 127x4.75", 'brace', 'bracing', "CHS 168.3x4"],
    ["CHS 168.3x6.35", 'brace', 'bracing', "CHS 273x7.95"],
    ["CHS 168.3x7.1", 'brace', 'bracing', "CHS 323.8x7.95"],
    ["CHS 219.1x7.95", 'brace', 'bracing', "CHS 273x7.95"],
  ],
  'pro-barrel-vault-tied': [
    ["CHS 76.2x4.76", 'brace', 'bracing', "CHS 355.6x7.95"],
  ],
  'pro-billboard-monopole': [
    ["CHS 168.3x6.35", 'beam', 'secondary', "CHS 219.1x7.95"],
    ["CHS 88.9x4", 'beam', 'beam', "CHS 219.1x4.76"],
  ],
  'pro-billboard-two-towers': [
    ["L 102x102x9.5", 'column', 'chord', "IPE 300"],
    ["L 102x102x9.5", 'column', 'column', "L 102x102x11.1"],
    ["L 64x64x6.4", 'brace', 'diagonal', "L 127x127x9.5"],
    ["L 64x64x6.4", 'brace', 'post', "L 127x127x9.5"],
  ],
  'pro-boiler-frame': [
    ["HEB 600", 'beam', 'beam', "HEB 900"],
    ["HEB 600", 'beam', 'secondary', "HEB 900"],
    ["IPE 330", 'beam', 'beam', "IPE 750 x 134"],
    ["L 102x102x9.5", 'brace', 'bracing', "CHS 219.1x4.76"],
  ],
  'pro-bridge-baltimore': [
    ["HEB 300", 'column', 'post', "HEB 400"],
    ["HEB 600", 'beam', 'chordTop', "HEB 900"],
    ["HEB 600", 'beam', 'secondary', "HEB 700"],
  ],
  'pro-bridge-k-truss': [
    ["HEB 600", 'beam', 'chordTop', "HEB 700"],
    ["HEB 600", 'beam', 'secondary', "HEB 700"],
  ],
  'pro-bridge-parker': [
    ["HEB 600", 'beam', 'secondary', "HEB 700"],
  ],
  'pro-bridge-pratt-through': [
    ["HEB 600", 'beam', 'secondary', "HEB 700"],
  ],
  'pro-bridge-rail-continuous': [
    ["CHS 609.6x15.87", 'column', 'column', "CHS 1066.8x11.1"],
    ["HEB 500", 'beam', 'beam', "HEB 550"],
    ["HEB 500", 'column', 'post', "HEM 1000"],
    ["HEB 800", 'column', 'column', "HEB 1000"],
  ],
  'pro-canopy-fuel': [
    ["IPE 270", 'beam', 'beam', "IPE 450"],
  ],
  'pro-cantilever-rack': [
    ["L 64x64x6.4", 'brace', 'diagonal', "L 89x89x6.4"],
  ],
  'pro-composite-beams': [
    ["HEB 300", 'column', 'column', "HEB 340"],
  ],
  'pro-conveyor-gallery': [
    ["L 50x50x5", 'brace', 'bracing', "CHS 127x3.2"],
    ["L 50x50x5", 'brace', 'diagonal', "CHS 168.3x4"],
    ["L 76x76x6.4", 'brace', 'diagonal', "L 102x102x11.1"],
  ],
  'pro-court-roof': [
    ["IPE 360", 'column', 'column', "IPE 400"],
    ["L 50x50x5", 'brace', 'bracing', "CHS 168.3x4"],
    ["L 64x64x6.4", 'brace', 'bracing', "L 70x70x7"],
    ["L 89x89x7.9", 'beam', 'beam', "IPE 330"],
    ["L 89x89x7.9", 'beam', 'secondary', "L 127x127x11.1"],
    ["Pentaka C 180x70x25x1.6", 'beam', 'secondary', "IPE 270"],
  ],
  'pro-elevated-steel-tank': [
    ["L 70x70x7", 'brace', 'bracing', "CHS 219.1x4.76"],
  ],
  'pro-equipment-platform': [
    ["IPE 300", 'beam', 'beam', "IPE 360"],
    ["L 64x64x6.4", 'brace', 'bracing', "CHS 101.6x2.5"],
  ],
  'pro-four-span-shed': [
    ["L 127x127x9.5", 'brace', 'diagonal', "L 152x152x11.1"],
    ["Pentaka C 200x80x30x2", 'beam', 'beam', "Pentaka C 220x80x30x2"],
    ["Pentaka C 200x80x30x2", 'brace', 'bracing', "Pentaka C 200x100x30x2"],
    ["Pentaka C 300x80x30x2", 'beam', 'beam', "Pentaka C 240x100x30x3.2"],
    ["Pentaka C 300x80x30x2", 'beam', 'secondary', "Pentaka C 240x100x30x3.2"],
  ],
  'pro-full-stadium': [
    ["CHS 168.3x7.1", 'brace', 'diagonal', "CHS 355.6x11.1"],
    ["CHS 168.3x7.1", 'column', 'post', "CHS 219.1x7.95"],
    ["CHS 219.1x12.7", 'brace', 'bracing', "CHS 355.6x7.95"],
    ["CHS 273x11.1", 'beam', 'chordTop', "CHS 355.6x12.7"],
    ["CHS 323.8x11.1", 'beam', 'chordBottom', "CHS 1219.2x15.87"],
    ["CHS 76.2x3.2", 'brace', 'bracing', "CHS 323.8x7.95"],
    ["IPE 300", 'beam', 'secondary', "CHS 457.2x12.7"],
  ],
  'pro-gantry-crane': [
    ["L 102x102x9.5", 'brace', 'bracing', "CHS 168.3x4"],
  ],
  'pro-gas-sphere': [
    ["L 70x70x7", 'brace', 'bracing', "CHS 101.6x4"],
  ],
  'pro-geiger-dome': [
    ["CHS 273x11.1", 'column', 'column', "CHS 406.4x7.95"],
  ],
  'pro-giant-wheel': [
    ["CHS 1066.8x19.05", 'column', 'column', "CHS 1828.8x15.87"],
    ["CHS 1524x19.05", 'beam', 'beam', "CHS 1828.8x15.87"],
    ["CHS 168.3x7.1", 'column', 'column', "CHS 219.1x4.76"],
    ["CHS 323.8x11.1", 'beam', 'beam', "CHS 609.6x9.53"],
    ["CHS 323.8x11.1", 'beam', 'secondary', "CHS 558.8x9.53"],
    ["CHS 323.8x11.1", 'column', 'column', "CHS 558.8x9.53"],
    ["CHS 609.6x15.87", 'beam', 'beam', "CHS 1066.8x11.1"],
    ["CHS 609.6x15.87", 'column', 'column', "CHS 1066.8x11.1"],
  ],
  'pro-glulam-arches': [
    ["CHS 76.2x3.2", 'brace', 'bracing', "CHS 168.3x4"],
  ],
  'pro-glulam-portal': [
    ["CHS 63.5x4", 'brace', 'bracing', "CHS 127x3.2"],
  ],
  'pro-grandstand-truss-roof': [
    ["CHS 168.3x7.1", 'brace', 'diagonal', "CHS 273x7.95"],
    ["CHS 219.1x12.7", 'brace', 'bracing', "CHS 273x7.95"],
    ["CHS 323.8x11.1", 'beam', 'chordBottom', "CHS 558.8x12.7"],
    ["CHS 76.2x3.2", 'brace', 'bracing', "CHS 127x3.2"],
    ["IPE 240", 'beam', 'secondary', "IPE 450"],
  ],
  'pro-gridshell-wave': [
    ["CHS 168.3x6.35", 'beam', 'beam', "CHS 219.1x7.95"],
    ["CHS 76.2x3.2", 'brace', 'bracing', "CHS 101.6x4"],
  ],
  'pro-hanging-roof': [
    ["CHS 76.2x3.2", 'brace', 'bracing', "CHS 101.6x4"],
  ],
  'pro-lattice-groin': [
    ["CHS 88.9x4", 'brace', 'bracing', "CHS 127x4.75"],
  ],
  'pro-lattice-wave': [
    ["CHS 168.3x6.35", 'beam', 'beam', "CHS 508x9.53"],
    ["CHS 76.2x3.2", 'brace', 'bracing', "CHS 168.3x4"],
  ],
  'pro-pallet-rack': [
    ["L 30x30x3", 'brace', 'diagonal', "L 38x38x3.2"],
  ],
  'pro-pedestrian-truss-bridge': [
    ["UPN 260", 'beam', 'beam', "UPN 400"],
  ],
  'pro-pipe-bridge': [
    ["L 64x64x6.4", 'brace', 'bracing', "CHS 168.3x4"],
  ],
  'pro-pipe-rack-modules': [
    ["L 76x76x6.4", 'brace', 'bracing', "CHS 101.6x4"],
    ["L 76x76x6.4", 'brace', 'diagonal', "L 127x127x9.5"],
  ],
  'pro-roller-coaster': [
    ["CHS 323.8x11.1", 'column', 'column', "CHS 355.6x7.95"],
  ],
  'pro-sawtooth-shed': [
    ["IPE 200", 'beam', 'beam', "IPE 270"],
    ["L 50x50x5", 'brace', 'bracing', "CHS 127x3.2"],
    ["L 50x50x5", 'brace', 'post', "L 70x70x7"],
    ["L 50x50x5", 'column', 'post', "L 90x90x9"],
    ["L 64x64x6.4", 'brace', 'diagonal', "L 89x89x6.4"],
    ["L 76x76x6.4", 'beam', 'chordTop', "L 89x89x6.4"],
    ["Pentaka C 180x70x25x1.6", 'beam', 'secondary', "IPE 270"],
  ],
  'pro-shed-arch': [
    ["IPE 450", 'column', 'column', "IPE 600"],
    ["L 102x102x9.5", 'beam', 'beam', "IPE 330"],
    ["L 102x102x9.5", 'beam', 'secondary', "L 127x127x11.1"],
    ["L 64x64x6.4", 'brace', 'bracing', "CHS 168.3x4"],
    ["Pentaka C 200x80x30x2", 'beam', 'secondary', "IPE 270"],
  ],
  'pro-shed-cold-formed': [
    ["L 50x50x5", 'brace', 'bracing', "CHS 127x3.2"],
    ["Pentaka C 200x80x30x2", 'column', 'column', "IPE 220"],
    ["Pentaka C 80x50x15x2", 'beam', 'chordBottom', "IPE 120"],
    ["Pentaka C 80x50x15x2", 'beam', 'chordTop', "IPE 80"],
  ],
  'pro-shed-lean-to': [
    ["L 50x50x5", 'brace', 'bracing', "CHS 127x3.2"],
    ["L 76x76x6.4", 'beam', 'chordBottom', "L 152x152x11.1"],
    ["L 76x76x6.4", 'beam', 'chordTop', "L 89x89x6.4"],
    ["Pentaka C 180x70x25x1.6", 'beam', 'secondary', "IPE 240"],
  ],
  'pro-shed-portal': [
    ["L 64x64x6.4", 'brace', 'bracing', "CHS 273x7.95"],
    ["Pentaka C 200x80x30x2", 'beam', 'beam', "IPE 270"],
  ],
  'pro-shed-pratt-lattice': [
    ["L 50x50x5", 'brace', 'bracing', "CHS 168.3x4"],
    ["L 50x50x5", 'brace', 'post', "L 70x70x7"],
    ["L 64x64x6.4", 'brace', 'diagonal', "L 70x70x7"],
    ["L 76x76x6.4", 'beam', 'chordBottom', "IPE 300"],
    ["L 76x76x6.4", 'beam', 'chordTop', "L 150x150x15"],
    ["L 76x76x6.4", 'column', 'chord', "IPE 270"],
    ["Pentaka C 180x70x25x1.6", 'beam', 'secondary', "IPE 270"],
  ],
  'pro-sign-gantry': [
    ["L 51x51x6.4", 'brace', 'diagonal', "L 64x64x6.4"],
    ["L 64x64x6.4", 'beam', 'beam', "L 70x70x7"],
  ],
  'pro-silo-battery': [
    ["L 70x70x7", 'brace', 'bracing', "L 127x127x9.5"],
  ],
  'pro-solar-carport': [
    ["L 50x50x5", 'brace', 'bracing', "L 152x152x9.5"],
    ["Pentaka C 180x70x25x1.6", 'beam', 'secondary', "IPE 240"],
  ],
  'pro-solar-tables': [
    ["L 50x50x5", 'brace', 'bracing', "L 89x89x6.4"],
    ["Pentaka C 100x50x15x2", 'beam', 'secondary', "IPE 140"],
  ],
  'pro-space-grid-cantilever': [
    ["CHS 76.2x3.2", 'brace', 'bracing', "CHS 101.6x2.5"],
    ["CHS 88.9x4", 'brace', 'bracing', "CHS 101.6x4"],
  ],
  'pro-space-grid-four-columns': [
    ["CHS 76.2x3.2", 'brace', 'bracing', "CHS 101.6x4"],
    ["CHS 88.9x4", 'brace', 'bracing', "CHS 127x4.75"],
  ],
  'pro-space-grid-hangar': [
    ["CHS 101.6x4", 'brace', 'bracing', "CHS 127x4.75"],
    ["CHS 127x4.75", 'brace', 'bracing', "CHS 219.1x7.95"],
    ["CHS 127x6.35", 'brace', 'bracing', "CHS 219.1x7.95"],
    ["HEB 400", 'column', 'column', "CHS 609.6x15.87"],
  ],
  'pro-space-grid-hexagon': [
    ["CHS 101.6x4", 'beam', 'beam', "CHS 127x4.75"],
    ["CHS 101.6x4", 'beam', 'secondary', "CHS 127x4.75"],
    ["CHS 76.2x3.2", 'brace', 'bracing', "CHS 88.9x4"],
    ["CHS 88.9x4", 'brace', 'bracing', "CHS 101.6x4"],
  ],
  'pro-space-grid-square': [
    ["CHS 101.6x4", 'brace', 'bracing', "CHS 127x4.75"],
    ["CHS 88.9x4", 'brace', 'bracing', "CHS 101.6x4"],
  ],
  'pro-space-grid-triangle': [
    ["CHS 76.2x3.2", 'brace', 'bracing', "CHS 88.9x4"],
  ],
  'pro-steel-chevron': [
    ["HEB 160", 'column', 'column', "HEB 200"],
    ["HEB 300", 'column', 'column', "HEB 340"],
  ],
  'pro-steel-eccentric': [
    ["HEB 160", 'column', 'column', "HEB 200"],
    ["HEB 300", 'column', 'column', "HEB 360"],
  ],
  'pro-steel-moment-frames': [
    ["HEB 400", 'column', 'column', "HEM 550"],
  ],
  'pro-steel-silo': [
    ["L 70x70x7", 'brace', 'bracing', "L 127x127x9.5"],
  ],
  'pro-steel-tension-x': [
    ["HEB 300", 'column', 'column', "HEM 650"],
    ["L 100x100x10", 'brace', 'bracing', "CHS 273x11.1"],
  ],
  'pro-tensegrity-tower': [
    ["CHS 127x6.35", 'brace', 'bracing', "CHS 168.3x4"],
  ],
  'pro-tower-crane': [
    ["CHS 101.6x6.35", 'brace', 'bracing', "CHS 406.4x7.95"],
    ["CHS 127x6.35", 'beam', 'beam', "CHS 219.1x7.95"],
    ["CHS 88.9x4", 'brace', 'diagonal', "CHS 168.3x4"],
    ["CHS 88.9x4", 'brace', 'post', "CHS 101.6x4"],
    ["SHS 200x200x12", 'column', 'chord', "SHS 400x400x10"],
    ["UPN 200", 'beam', 'beam', "UPN 400"],
  ],
  'pro-transfer-tower': [
    ["IPE 330", 'beam', 'secondary', "IPE 500"],
    ["L 76x76x6.4", 'brace', 'bracing', "CHS 127x3.2"],
  ],
  'pro-tree-market': [
    ["IPE 200", 'beam', 'secondary', "IPE 220"],
  ],
  'pro-truss-comparator': [
    ["L 102x102x9.5", 'beam', 'beam', "IPE 450"],
    ["L 102x102x9.5", 'beam', 'chordBottom', "IPE 330"],
    ["L 102x102x9.5", 'beam', 'chordTop', "IPE 500"],
    ["L 64x64x6.4", 'brace', 'bracing', "L 127x127x9.5"],
    ["L 64x64x6.4", 'brace', 'post', "L 90x90x9"],
    ["L 64x64x6.4", 'column', 'column', "L 102x102x6.4"],
    ["L 76x76x6.4", 'brace', 'bracing', "CHS 219.1x4.76"],
    ["L 76x76x6.4", 'brace', 'diagonal', "L 200x100x12"],
  ],
  'pro-two-crane-shed': [
    ["L 127x127x9.5", 'brace', 'diagonal', "L 152x152x11.1"],
    ["Pentaka C 200x80x30x2", 'beam', 'beam', "Pentaka C 240x100x30x2.5"],
    ["Pentaka C 200x80x30x2", 'brace', 'bracing', "Pentaka C 200x100x30x2"],
    ["Pentaka C 300x80x30x2", 'beam', 'beam', "Pentaka C 320x100x35x3.2"],
    ["Pentaka C 300x80x30x2", 'beam', 'secondary', "Pentaka C 320x100x35x3.2"],
  ],
  'pro-velodrome': [
    ["CHS 76.2x3.2", 'brace', 'bracing', "CHS 168.3x4"],
  ],
  'space-frame': [
    ["IPN 300", 'beam', 'beam', "IPN 380"],
    ["IPN 300", 'column', 'column', "IPN 400"],
  ],
};

/** Recipes solved with P-Delta in every combination: CIRSOC 301 reads their moments as second-order ones. */
export const LIBRARY_SECOND_ORDER: ReadonlySet<string> = new Set([
  'pro-arena-space-grid',
  'pro-barrel-vault-double',
  'pro-barrel-vault-tied',
  'pro-billboard-monopole',
  'pro-billboard-two-towers',
  'pro-boiler-frame',
  'pro-canopy-fuel',
  'pro-canopy-hung',
  'pro-canopy-toll',
  'pro-cantilever-rack',
  'pro-conveyor-gallery',
  'pro-dome-double-layer',
  'pro-dome-geodesic',
  'pro-dome-lamella',
  'pro-dome-ribbed',
  'pro-dome-schwedler',
  'pro-elevated-steel-tank',
  'pro-equipment-platform',
  'pro-gantry-crane',
  'pro-gas-sphere',
  'pro-gridshell-courtyard',
  'pro-gridshell-ties',
  'pro-gridshell-wave',
  'pro-hyperboloid-pavilion',
  'pro-lattice-conoid',
  'pro-lattice-groin',
  'pro-lattice-hypar',
  'pro-lattice-torus',
  'pro-lattice-wave',
  'pro-pipe-bridge',
  'pro-pipe-rack-modules',
  'pro-sawtooth-shed',
  'pro-shed-portal',
  'pro-sign-flag',
  'pro-sign-gantry',
  'pro-solar-carport',
  'pro-solar-tables',
  'pro-space-grid-cantilever',
  'pro-space-grid-four-columns',
  'pro-space-grid-hangar',
  'pro-space-grid-hexagon',
  'pro-space-grid-square',
  'pro-space-grid-triangle',
  'pro-steel-silo',
  'pro-tank-steel',
  'pro-tower-crane',
  'pro-transfer-tower',
  'pro-tree-market',
  'pro-tree-terminal',
  'pro-umbrellas-steel',
  'space-frame',
]);
