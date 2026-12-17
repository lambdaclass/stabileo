import { snapCard } from './vella2024/card';

/**
 * The experiments that run on this site, and the ones being built. The gallery and the
 * experiment pages read this; papers.json (the catalogue) is joined to it by `paperId`.
 */
export type Experiment = {
  paperId: string;
  path: string;
  name: string;
  hook: string;
  /** web/public/<thumbnail>, rendered from our own run by scripts/research-thumbs.mjs and committed. */
  thumbnail: string;
  /** What the thumbnail shows (its alt text). */
  thumbnailAlt: string;
  /** The page's query that sets up the thumbnail's view (step, mesh, view, deformed). */
  thumbnailQuery: string;
  code: string;
  /** The page embeds the Stabileo editor with the experiment's model (opened by `#edit`). */
  editor?: boolean;
};

export const EXPERIMENTS: Experiment[] = [
  { paperId: 'lee-frame-1968', path: '/research/benchmarks/lee-frame-1968', name: 'Lee frame (1968)', hook: 'A pinned L-frame traced through its first limit point.', thumbnail: 'research-thumbs/lee-frame-1968.svg', thumbnailAlt: 'Lee frame from the production engine', thumbnailQuery: '', code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/lee-frame-1968' },
  {
    paperId: 'ferrari-2025',
    path: '/research/stability/ferrari-sigmund-2025',
    name: 'Roorda frame: critical load and post-buckling slope',
    hook: 'Production buckling and the slope of the post-buckling path against the paper; the curvature does not agree.',
    thumbnail: 'research-thumbs/ferrari-sigmund-2025.svg',
    thumbnailAlt: 'Geometry schematic: two perpendicular one-metre members of the Roorda frame, pinned at their outer ends',
    thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/stability/ferrari-sigmund-2025',
  },
  { paperId: 'andreassen-2011', path: '/research/optimization/andreassen-2011', name: 'Topology optimization of an MBB beam', hook: 'Redistribute material using SIMP and compare both filters against the authors’ code.', thumbnail: 'research-thumbs/andreassen-2011.svg', thumbnailAlt: 'Material density of the optimized MBB beam', thumbnailQuery: '', code: 'https://github.com/lambdaclass/stabileo/tree/main/research/optimization/andreassen-2011' },
  {
    paperId: 'adiels-williams-2025',
    path: '/research/form-finding/adiels-williams-2025',
    name: 'Zero-length springs: minimal surfaces and hanging shells',
    hook: 'The authors’ Processing sketch matched node by node; Figures 13 to 15, a cable net and a hanging shell, live.',
    thumbnail: 'research-thumbs/adiels-williams-2025.svg',
    thumbnailAlt: 'Plan of the zero-length spring net computed by Stabileo, with its four edge cables',
    thumbnailQuery: '',
    editor: true,
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/form-finding/adiels-williams-2025',
  },
  {
    paperId: 'pastrana-2026',
    path: '/research/form-finding/pastrana-2026',
    name: 'Four cables, one equilibrium',
    hook: 'Forward force density method on the paper’s four-bar topology.',
    thumbnail: 'research-thumbs/pastrana-2026.svg',
    thumbnailAlt: 'Projection of our four-cable equilibrium result',
    thumbnailQuery: '',
    editor: true,
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/form-finding/pastrana-2026',
  },
  {
    paperId: 'fairclough-2026',
    path: '/research/optimisation/fairclough-2026',
    name: 'Five-node gridshell', hook: 'Table 1: one fixed square under self-weight',
    thumbnail: 'research-thumbs/fairclough-2026.svg',
    thumbnailAlt: 'Four curved members from the Stabileo run', thumbnailQuery: '', editor: true,
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/optimisation/fairclough-2026',
  },
  {
    paperId: 'mattiasson-elastica', path: '/research/benchmarks/mattiasson-elastica',
    name: 'Mattiasson: cantilever elastica',
    hook: 'A cantilever curls under a tip force; the production corotational solver against elliptic integrals and Mattiasson’s table.',
    thumbnail: 'research-thumbs/mattiasson-elastica.svg', thumbnailAlt: 'Geometry schematic of a cantilever under a tip load', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/engine/tests/benchmarks',
  },
  {
    paperId: 'shell-obstacle-course', path: '/research/benchmarks/shell-obstacle-course',
    name: 'Shell obstacle course',
    hook: 'Refine the roof, cylinder and hemisphere; inspect live production-engine accuracy, including failures.',
    thumbnail: 'research-thumbs/shell-obstacle-course.svg', thumbnailAlt: 'Geometry schematic of a curved shell benchmark', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/engine/tests/benchmarks',
  },
  {
    paperId: 'macneal-harder-1985', path: '/research/benchmarks/macneal-harder-1985',
    name: 'MacNeal–Harder (1985): engine benchmarks',
    hook: 'Run the production engine on MacNeal–Harder cantilever cases; inspect every result, including failures.',
    thumbnail: 'research-thumbs/macneal-harder-1985.svg', thumbnailAlt: 'Geometry schematic of the cantilever accuracy benchmark', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/engine/tests/benchmarks',
  },
  {
    paperId: 'newmark-1959', path: '/research/benchmarks/newmark-1959',
    name: 'Newmark average acceleration', hook: 'One SDOF step response and period elongation.',
    thumbnail: 'research-thumbs/newmark-1959.svg', thumbnailAlt: 'Production Newmark displacement history', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/newmark-1959',
  },
  {
    paperId: 'horne-1979', path: '/research/benchmarks/plastic-collapse',
    name: 'Classic plastic collapse', hook: 'A fixed-base portal compared with three hand-calculated plastic-collapse mechanisms.',
    thumbnail: 'research-thumbs/plastic-collapse.svg', thumbnailAlt: 'Portal frame from the production solver run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/plastic-collapse',
  },
  {
    paperId: 'navier-plate', path: '/research/benchmarks/navier-plate',
    name: 'Navier plate: mesh convergence', hook: 'Uniform pressure, DKT and MITC4 against the Fourier series.',
    thumbnail: 'research-thumbs/navier-plate.svg', thumbnailAlt: 'Computed MITC4 displacement contour', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/navier-plate',
  },
  {
    paperId: 'dadeppo-arch-1975', path: '/research/benchmarks/dadeppo-arch-1975',
    name: 'DaDeppo–Schmidt deep arch', hook: 'A 215° arch, a crown load and the production arc-length solver, checked against the published limit load and crown state.',
    thumbnail: 'research-thumbs/dadeppo-arch-1975.svg', thumbnailAlt: 'Deformed arch from the production solver', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/dadeppo-arch-1975',
  },
  {
    paperId: 'shauer-2025',
    path: '/research/fracture/shauer-2025',
    name: 'Phase-field fracture of a notched plate',
    hook: 'Pull a notched plate apart and watch an AT2 phase-field crack form and run, solved in your browser and checked step by step against the author’s code.',
    thumbnail: 'research-thumbs/shauer-2025.webp',
    thumbnailAlt: 'Damage field from our run of the experiment',
    thumbnailQuery: 'step=70&mesh=1&view=plate&deformed=1&deform=4&broken=show',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/fracture/shauer-2025',
  },
  {
    paperId: 'grossman-2026',
    path: '/research/metamaterials/grossman-2026',
    name: 'Auxetic spring networks',
    hook: 'Shake the nodes of a triangular lattice of springs until it widens when pulled: a truss network solved in your browser, against the paper’s published numbers.',
    thumbnail: 'research-thumbs/grossman-2026.webp',
    thumbnailAlt: 'The auxetic spring network (η = 0.5) from our run, bars colored by axial force on the deformed strip',
    thumbnailQuery: 'eta=0.5&thumb',
    editor: true,
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/metamaterials/grossman-2026',
  },
  {
    paperId: 'zmyslony-2026',
    path: '/research/mechanics/biggins-2026',
    name: 'Snapping arches by curvature patterning',
    hook: 'Production buckling modes and a shallow-arch equilibrium jump, checked against the paper’s values and the authors’ software.',
    thumbnail: 'research-thumbs/biggins-2026.webp',
    thumbnailAlt: 'Arch equilibrium',
    thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/mechanics/biggins-2026',
  },
  {
    paperId: 'feher-sipos-varkonyi-2026',
    path: '/research/stability/feher-sipos-varkonyi-2026',
    name: 'Steering a bent strip between two shapes',
    hook: 'Turn the two clamps of an actively bent strip under load and take it from an arch to its inverted shape without a snap, on the production co-rotational frame.',
    thumbnail: 'research-thumbs/feher-sipos-varkonyi-2026.svg',
    thumbnailAlt: 'The strip from our run: the arch at the start of the actuator path and the inverted shape at its end, at the same clamp angles',
    thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/stability/feher-sipos-varkonyi-2026',
  },
  {
    paperId: 'heyman-1966',
    path: '/research/mechanics/heyman-1966',
    name: 'How thin can a stone arch be?',
    hook: 'Rigid voussoirs, no tension: the least thickness of a circular arch and the collapse load of a ring, with a linear program and every hinge mechanism.',
    thumbnail: 'research-thumbs/heyman-1966.svg',
    thumbnailAlt: 'A semicircular arch of voussoirs at its least thickness from our run, with the line of thrust touching the five hinges',
    thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/mechanics/heyman-1966',
  },
  {
    paperId: 'wang-2024',
    path: '/research/mechanics/vella-2024',
    name: snapCard.en.title,
    hook: snapCard.en.hook,
    thumbnail: 'research-thumbs/vella-2024.svg',
    thumbnailAlt: 'Shapes of the strip from our run: the inverted arch, the lopsided jump and the post-snap shape',
    thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/mechanics/vella-2024',
  },
  {
    paperId: 'gay-neto-2014',
    path: '/research/mechanics/gay-neto-2014',
    name: 'A riser lifted off the seabed',
    hook: 'An 835 m line on the seabed, pulled and lifted 186 m: a geometrically exact rod with seabed contact, checked element by element against the authors’ code.',
    thumbnail: 'research-thumbs/gay-neto-2014.svg',
    thumbnailAlt: 'The riser shape from our run at the end of the lift, over the seabed',
    thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/mechanics/gay-neto-2014',
  },
  {
    paperId: 'cqc-1981', path: '/research/benchmarks/cqc-1981',
    name: 'SRSS vs CQC', hook: 'Closely spaced building modes.',
    thumbnail: 'research-thumbs/cqc-1981.webp', thumbnailAlt: 'Base shear from our SRSS and CQC runs', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/cqc-1981',
  },
  {
    paperId: 'timoshenko-1921', path: '/research/benchmarks/timoshenko-1921',
    name: 'Timoshenko beams in vibration', hook: 'Shear and rotary inertia lower the frequencies of a deep beam.',
    thumbnail: 'research-thumbs/timoshenko-1921.svg', thumbnailAlt: 'Third mode shape of the simply supported beam from our run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/timoshenko-1921',
  },
  {
    paperId: 'marshall-1982', path: '/research/case-studies/marshall-1982',
    name: 'Hyatt Regency walkways: one connection carried two floors', hook: 'The 1981 collapse rebuilt from the federal investigation: the hanger detail as built doubled the load on the fourth floor connections.',
    thumbnail: 'research-thumbs/marshall-1982.svg', thumbnailAlt: 'The walkways and their hanger rods coloured by the force they carry, from our run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/case-studies/marshall-1982',
  },
  {
    paperId: 'burland-2003', path: '/research/case-studies/burland-2003',
    name: 'Leaning Tower of Pisa: a tower on the verge of leaning instability', hook: 'The tower as the inverted pendulum of the committee that stabilised it: the lean grows without bound as the ground’s stiffness nears its critical value.',
    thumbnail: 'research-thumbs/burland-2003.svg', thumbnailAlt: 'The tower leaning on its foundation springs, coloured by bending moment, from our run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/case-studies/burland-2003',
  },
  {
    paperId: 'park-2019', path: '/research/case-studies/park-2019',
    name: 'Citicorp Center: face wind and corner wind', hook: 'A tower on four mid-side legs: turned to a corner, the same wind unloads the legs and loads the chevron braces; the wind tunnel’s peaks are smaller at the corner.',
    thumbnail: 'research-thumbs/park-2019.svg', thumbnailAlt: 'The tower on its mid-side legs with the chevron braces coloured by axial force under a corner wind, from our run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/case-studies/park-2019',
  },
  {
    paperId: 'jakobsen-1994', path: '/research/case-studies/jakobsen-1994',
    name: 'Sleipner A: the shear the coarse mesh missed', hook: 'A tricell wall failed in shear at its end; the elements next to the joint read half that shear on the coarse mesh.',
    thumbnail: 'research-thumbs/jakobsen-1994.svg', thumbnailAlt: 'A sixth of a Sleipner A tricell in triangles, coloured by shear stress, from our run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/case-studies/jakobsen-1994',
  },
  {
    paperId: 'billah-1991', path: '/research/case-studies/billah-1991',
    name: 'Tacoma Narrows: the flutter textbooks called resonance', hook: 'The bridge twisted apart in a steady 42 mph wind: self-excited torsional flutter, with modes from the engine and the paper’s flutter derivative.',
    thumbnail: 'research-thumbs/billah-1991.svg', thumbnailAlt: 'The Tacoma Narrows Bridge with its deck twisting in the one-node torsional mode, from our run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/case-studies/billah-1991',
  },
  {
    paperId: 'seed-1988', path: '/research/case-studies/seed-1988',
    name: 'Mexico City 1985: a lake bed in tune with its buildings', hook: 'The soft lake-bed clay amplified the 1985 shaking around 2 s: the site period from the engine, and frames of 3 to 25 storeys on the spectra recorded that day.',
    thumbnail: 'research-thumbs/seed-1988.svg', thumbnailAlt: 'A twelve-storey frame deformed by the SCT spectrum over the soil column in its first mode, from our run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/case-studies/seed-1988',
  },
  {
    paperId: 'cross-1932', path: '/research/benchmarks/cross-1932',
    name: 'Hardy Cross: moment distribution, cycle by cycle', hook: 'Lock every joint, release them, carry half over: Cross’s 1932 frame and his Table 1 against the engine’s exact answer, cycle by cycle, and a two-storey bent corrected for sway.',
    thumbnail: 'research-thumbs/cross-1932.svg', thumbnailAlt: 'Cross’s frame of Fig. 1 with its bending-moment diagram, from our run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/cross-1932',
  },
  {
    paperId: 'mander-1988', path: '/research/benchmarks/mander-1988',
    name: 'Mander, Priestley and Park: confined concrete', hook: 'Hoops turn into a confining pressure, the pressure into strength and strain on a five-parameter surface, and an energy balance finds when the first hoop breaks: the 1988 model as a new engine material, in columns the engine follows to that point.',
    thumbnail: 'research-thumbs/mander-1988.svg', thumbnailAlt: 'A circular column section divided into fibres, coloured by stress over strength at first hoop fracture, from our run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/mander-1988',
  },
  {
    paperId: 'ormondroyd-1928', path: '/research/benchmarks/ormondroyd-1928',
    name: 'Ormondroyd and Den Hartog: the dynamic vibration absorber', hook: 'A small mass on a spring stops a large one at the frequency it is tuned to and splits its resonance in two; a dashpot in the small spring tames both peaks. The 1928 theory of tuned mass dampers on the engine, which gained connector dashpots for it.',
    thumbnail: 'research-thumbs/ormondroyd-1928.svg', thumbnailAlt: 'The response of the main mass against the forcing frequency with and without damping in the absorber, from our run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/ormondroyd-1928',
  },
  {
    paperId: 'irvine-1974', path: '/research/benchmarks/irvine-1974',
    name: 'Irvine (Caltech, 1974): the free vibrations of a suspended cable', hook: 'One parameter, λ², joins a cable\'s sag and its elasticity and takes the symmetric modes from a taut string to an inextensible chain; at λ² = 4π² the first symmetric mode overtakes the first antisymmetric one. A sagged cable on the engine, its modes by subspace iteration over P-Delta.',
    thumbnail: 'research-thumbs/irvine-1974.svg', thumbnailAlt: 'The first symmetric in-plane mode of a sagged cable at three sags, taut, at the cross-over and slack, from our run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/irvine-1974',
  },
  {
    paperId: 'fajfar-2000', path: '/research/benchmarks/fajfar-2000',
    name: 'Fajfar (2000): the N2 method, a pushover against inelastic spectra', hook: 'Push a frame until it forms a mechanism, turn the curve into one degree of freedom and lay it over the inelastic spectra: where they cross is the demand. A four-storey frame pushed on the engine, hinge by hinge, to the target displacement of the paper’s spectrum.',
    thumbnail: 'research-thumbs/fajfar-2000.svg', thumbnailAlt: 'The capacity diagram of a four-storey frame crossing the elastic and inelastic demand spectra in the acceleration-displacement format, from our run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/fajfar-2000',
  },
  {
    paperId: 'westergaard-1933', path: '/research/benchmarks/westergaard-1933',
    name: 'Westergaard (1933): water pressures on a dam during an earthquake', hook: 'When the ground shakes a dam, the reservoir pushes back, and a body of water as wide as 7/8 √(h y) moves with the face. Westergaard’s series for compressible water and his parabola, recomputed against his Table 2, and a gravity dam on the engine with that water: its stresses and its periods.',
    thumbnail: 'research-thumbs/westergaard-1933.svg', thumbnailAlt: 'A triangular gravity dam coloured by its vertical stress under its weight, the reservoir and Westergaard’s earthquake pressure, from our run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/westergaard-1933',
  },
  {
    paperId: 'bazant-zhou-2002', path: '/research/case-studies/bazant-zhou-2002',
    name: 'Bažant and Zhou (2002): why the World Trade Center towers collapsed, a simple analysis', hook: 'Once the columns of one floor gave way, the upper part of the tower fell one storey onto the rest. Its impact on an elastic lower part, the energy the buckling columns could absorb, the near free fall, and the aircraft’s blow on the tower: the paper’s estimates from its printed inputs, and the fall and the tower on the engine.',
    thumbnail: 'research-thumbs/bazant-zhou-2002.svg', thumbnailAlt: 'The tower as a cantilever swaying after the aircraft’s impact, from our engine run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/case-studies/bazant-zhou-2002',
  },
  {
    paperId: 'turner-1956', path: '/research/benchmarks/turner-1956',
    name: 'The first finite element', hook: 'Constant-strain triangles converge on a cantilever.',
    thumbnail: 'research-thumbs/turner-1956.svg', thumbnailAlt: 'Cantilever meshed with triangles and coloured by von Mises stress from our run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/turner-1956',
  },
  {
    paperId: 'hrennikoff-1941', path: '/research/benchmarks/hrennikoff-1941',
    name: 'A plate made of bars', hook: "Hrennikoff's framework converges on a cantilever.",
    thumbnail: 'research-thumbs/hrennikoff-1941.svg', thumbnailAlt: 'Hrennikoff framework of the cantilever coloured by axial force from our run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/hrennikoff-1941',
  },
  {
    paperId: 'maxwell-1864', path: '/research/benchmarks/maxwell-1864',
    name: 'Counting bars and joints', hook: "Maxwell's count, the rank of the equilibrium matrix and Stabileo's solver agree on which frames are stiff.",
    thumbnail: 'research-thumbs/maxwell-1864.svg', thumbnailAlt: 'Howe truss coloured by bar force from our run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/maxwell-1864',
  },
  {
    paperId: 'calladine-1978', path: '/research/benchmarks/calladine-1978',
    name: "Tensegrity and Maxwell's rule", hook: "Fuller's prism passes Maxwell's count, yet at one twist it can move, and its prestress stiffens it.",
    thumbnail: 'research-thumbs/calladine-1978.svg', thumbnailAlt: 'Tensegrity prism coloured by its state of self-stress from our run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/calladine-1978',
  },
  {
    paperId: 'courant-1943', path: '/research/benchmarks/courant-1943',
    name: 'Triangles for a twisted bar', hook: "Courant's piecewise-linear Ritz method, as Stabileo applies it to every section, closes in on J from below.",
    thumbnail: 'research-thumbs/courant-1943.svg', thumbnailAlt: 'Rectangular section meshed by Stabileo and coloured by the shear stress of torsion', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/courant-1943',
  },
  {
    paperId: 'batoz-1980', path: '/research/benchmarks/batoz-1980',
    name: 'The discrete Kirchhoff triangle', hook: "Stabileo's plate element, the DKT triangle, against Navier, Timoshenko and the patch test.",
    thumbnail: 'research-thumbs/batoz-1980.svg', thumbnailAlt: 'Square plate of DKT triangles coloured by deflection from our run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/batoz-1980',
  },
  {
    paperId: 'bathe-dvorkin-1985', path: '/research/benchmarks/bathe-dvorkin-1985',
    name: 'A plate that does not lock', hook: "Stabileo's four-node plate, MITC4, from thick to very thin and on distorted meshes.",
    thumbnail: 'research-thumbs/bathe-dvorkin-1985.svg', thumbnailAlt: 'Square plate of MITC4 quadrilaterals coloured by deflection from our run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/bathe-dvorkin-1985',
  },
  {
    paperId: 'bucalem-1993', path: '/research/benchmarks/bucalem-1993',
    name: 'The nine-node shell', hook: "Stabileo's nine-node shell beside the four-node one on the same nodes: a plate, a roof and a pinched cylinder.",
    thumbnail: 'research-thumbs/bucalem-1993.svg', thumbnailAlt: 'Scordelis-Lo roof of nine-node shells, deformed and coloured by displacement', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/bucalem-1993',
  },
  {
    paperId: 'bathe-dvorkin-1986', path: '/research/benchmarks/bathe-dvorkin-1986',
    name: 'A shell that follows the curve', hook: "Stabileo's curved shell on MacNeal and Harder's roof, cylinder and hemisphere, beside the flat element.",
    thumbnail: 'research-thumbs/bathe-dvorkin-1986.svg', thumbnailAlt: 'Pinched hemisphere of curved shells, deformed and coloured by displacement', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/bathe-dvorkin-1986',
  },
  {
    paperId: 'chapelle-1998', path: '/research/benchmarks/chapelle-1998',
    name: 'Does the shell bend or stretch?', hook: "Chapelle and Bathe's cylinder: free ends bend as t^-3, clamped ends stretch as t^-1, on Stabileo's shells.",
    thumbnail: 'research-thumbs/chapelle-1998.svg', thumbnailAlt: 'Octant of the cylinder of Chapelle and Bathe, deformed and coloured by scaled displacement', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/chapelle-1998',
  },
  {
    paperId: 'bathe-2000', path: '/research/benchmarks/bathe-2000',
    name: 'Does the error stay put as the shell thins?', hook: "The clamped hyperboloid on Stabileo's three shell elements, from a hundred to ten thousand times thinner than long.",
    thumbnail: 'research-thumbs/bathe-2000.svg', thumbnailAlt: 'The clamped hyperboloid coloured by the cos 2θ pressure', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/bathe-2000',
  },
  {
    paperId: 'zienkiewicz-zhu-1987', path: '/research/benchmarks/zienkiewicz-zhu-1987',
    name: 'How wrong is the mesh?', hook: "Stabileo's own mesh-error estimate against the true error, on a beam and on an L-shaped plate with an infinite corner stress.",
    thumbnail: 'research-thumbs/zienkiewicz-zhu-1987.svg', thumbnailAlt: 'L-shaped plate meshed toward its re-entrant corner, shaded by the corner stress', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/zienkiewicz-zhu-1987',
  },
  {
    paperId: 'kane-2014', path: '/research/benchmarks/kane-2014',
    name: 'Which edge is floppy?', hook: 'A Maxwell lattice whose loose modes gather on one edge or the other, as a bulk invariant dictates.',
    thumbnail: 'research-thumbs/kane-2014.svg', thumbnailAlt: 'Polarized kagome lattice, its floppy modes gathered on the top edge', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/kane-2014',
  },
  {
    paperId: 'zheng-2014', path: '/research/benchmarks/zheng-2014',
    name: 'Why the octet truss is stiff', hook: 'Two lattices of the same density, one hundreds of times stiffer: struts that stretch against struts that bend.',
    thumbnail: 'research-thumbs/zheng-2014.svg', thumbnailAlt: 'Block of octet-truss cells, struts that carry the vertical load in red', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/zheng-2014',
  },
  {
    paperId: 'schek-1974', path: '/research/benchmarks/schek-1974',
    name: "A cable net's shape in one solve", hook: "Fix every cable's force-to-length ratio and the form of a net follows from one linear solve.",
    thumbnail: 'research-thumbs/schek-1974.svg', thumbnailAlt: 'Cable net found by force densities, its edge cables bowing between the corners', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/schek-1974',
  },
  {
    paperId: 'michell-1904', path: '/research/benchmarks/michell-1904',
    name: 'The lightest possible truss', hook: "A ground structure of thousands of candidate bars closes in on Michell's least volume.",
    thumbnail: 'research-thumbs/michell-1904.svg', thumbnailAlt: 'Michell truss between two pins, compression above and tension below, spokes to the load', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/michell-1904',
  },
  {
    paperId: 'gilbert-2003', path: '/research/benchmarks/gilbert-2003',
    name: 'Five million bars, one per cent of them', hook: "Member adding finds the full ground structure's optimum from a linear program a hundred times smaller.",
    thumbnail: 'research-thumbs/gilbert-2003.svg', thumbnailAlt: 'A faint ground structure of candidate bars with the few member adding kept drawn over it', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/gilbert-2003',
  },
  {
    paperId: 'strogatz-2005', path: '/research/benchmarks/strogatz-2005',
    name: 'How many walkers make a bridge sway?', hook: 'Below a critical crowd nothing happens; above it, walkers and bridge lock together.',
    thumbnail: 'research-thumbs/strogatz-2005.svg', thumbnailAlt: 'Deck in plan swaying in its first lateral mode', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/strogatz-2005',
  },
  {
    paperId: 'menun-der-kiureghian-2000b', path: '/research/benchmarks/menun-der-kiureghian-2000b',
    name: 'The envelope against time histories', hook: "A column's force vector from one spectrum analysis, against twenty records.",
    thumbnail: 'research-thumbs/menun-der-kiureghian-2000b.svg', thumbnailAlt: 'Six-storey frame in an oblique view, deformed', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/menun-der-kiureghian-2000b',
  },
  {
    paperId: 'der-kiureghian-1981', path: '/research/benchmarks/der-kiureghian-1981',
    name: 'Close modes, measured by random vibration', hook: 'A torsionally coupled five-storey building: the mean peak, CQC and SRSS against the paper’s Table I.',
    thumbnail: 'research-thumbs/der-kiureghian-1981.svg', thumbnailAlt: 'CQC envelope of X displacement on the five-storey building from our run', thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/der-kiureghian-1981',
  },
  {
    paperId: 'der-kiureghian-neuenhofer-1992', path: '/research/benchmarks/der-kiureghian-neuenhofer-1992',
    name: "A bridge shaken at three supports", hook: "The multi-support response spectrum method on the paper’s two-span beam: wave passage and loss of coherence, against Tables II–IX.",
    thumbnail: 'research-thumbs/der-kiureghian-neuenhofer-1992.svg', thumbnailAlt: "Two-span beam with the first mode shape from our production run", thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/der-kiureghian-neuenhofer-1992',
  },
  {
    paperId: 'menun-der-kiureghian-1998', path: '/research/benchmarks/menun-der-kiureghian-1998',
    name: "From which side does the earthquake come?", hook: "The CQC3 rule on a curved bridge: the response for every orientation of the ground motion, the critical angle and the 30% and 40% rules it replaces.",
    thumbnail: 'research-thumbs/menun-der-kiureghian-1998.svg', thumbnailAlt: "Plan of the curved bridge with its first mode from our production run", thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/menun-der-kiureghian-1998',
  },
  {
    paperId: 'menun-der-kiureghian-2000', path: '/research/benchmarks/menun-der-kiureghian-2000',
    name: "An ellipse instead of a box", hook: "Elliptical envelopes of seismic response vectors on the bridge’s column moments.",
    thumbnail: 'research-thumbs/menun-der-kiureghian-2000.svg', thumbnailAlt: "Ellipse and rectangle of the column-base moments from our run", thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/menun-der-kiureghian-2000',
  },
  {
    paperId: 'pozzi-der-kiureghian-2015', path: '/research/benchmarks/pozzi-der-kiureghian-2015',
    name: "Floor acceleration and the modes you left out", hook: "CQC for peak floor acceleration with the rigid contribution of truncated modes, on the paper’s T₁ = 1 s cantilever.",
    thumbnail: 'research-thumbs/pozzi-der-kiureghian-2015.svg', thumbnailAlt: "Peak floor acceleration profile of the cantilever from our run", thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/pozzi-der-kiureghian-2015',
  },
  {
    paperId: 'igusa-der-kiureghian-1985', path: '/research/benchmarks/igusa-der-kiureghian-1985',
    name: "Heavy equipment changes its own floor spectrum", hook: "Floor response spectra with oscillator–structure interaction on the paper’s nuclear plant model.",
    thumbnail: 'research-thumbs/igusa-der-kiureghian-1985.svg', thumbnailAlt: "Floor response spectra for four oscillator masses from our run", thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/igusa-der-kiureghian-1985',
  },
  {
    paperId: 'wang-der-kiureghian-2014', path: '/research/benchmarks/wang-der-kiureghian-2014',
    name: "Ritz vectors that know where the load is", hook: "Load-dependent Ritz vectors in multi-support response spectrum analysis: fewer vectors than modes for the same accuracy.",
    thumbnail: 'research-thumbs/wang-der-kiureghian-2014.svg', thumbnailAlt: "Shear error against the number of vectors, Ritz vectors against modes, from our run", thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/wang-der-kiureghian-2014',
  },
  {
    paperId: 'smeby-der-kiureghian-1985', path: '/research/benchmarks/smeby-der-kiureghian-1985',
    name: "Which way the earthquake comes from", hook: "Modal combination for two horizontal components along unknown principal axes: the critical angle, a random direction and a random epicentre along a fault.",
    thumbnail: 'research-thumbs/smeby-der-kiureghian-1985.svg', thumbnailAlt: "Column moment against the orientation of the ground motion for four intensity ratios, from our run", thumbnailQuery: '',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/benchmarks/smeby-der-kiureghian-1985',
  },

  {
    paperId: 'riks-1979',
    path: '/research/benchmarks/riks-crisfield',
    name: 'Arc-length benchmarks: Riks and Crisfield',
    hook: 'Compare two-bar frame equilibrium paths with analytical references; the slender von Mises case passes its upper limit point.',
    thumbnail: 'research-thumbs/riks-crisfield.webp',
    thumbnailAlt: 'Two-bar benchmark geometry and computed displacement',
    thumbnailQuery: 'case=von-mises-truss&tab=viewer',
    code: 'https://github.com/lambdaclass/stabileo/tree/main/research/numerical-methods/riks-crisfield',
  },
];

/** The "Coming next" row; set false to hide it. */
export const SHOW_COMING_NEXT = true;

export type Upcoming = { name: string; field: string; note: string };

export const COMING_NEXT: Upcoming[] = [
];
