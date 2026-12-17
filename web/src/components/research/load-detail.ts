import type { Component } from 'svelte';

export const researchDetails: Record<string, () => Promise<{ default: Component }>> = {
  '/research/optimization/andreassen-2011': () => import('./andreassen2011/TopoptPage.svelte'),
  '/research/benchmarks/mattiasson-elastica': () => import('./mattiasson1981/MattiassonPage.svelte'),
  '/research/benchmarks/shell-obstacle-course': () => import('./shell1985/ShellPage.svelte'),
  '/research/benchmarks/macneal-harder-1985': () => import('./macneal1985/MacnealPage.svelte'),
  '/research/fracture/shauer-2025': () => import('./shauer2025/ShauerPage.svelte'),
  '/research/metamaterials/grossman-2026': () => import('./grossman2026/SpringsPage.svelte'),
  '/research/stability/ferrari-sigmund-2025': () => import('./ferrari2025/FerrariPage.svelte'),
  '/research/form-finding/pastrana-2026': () => import('./pastrana2026/FormPage.svelte'),
  '/research/form-finding/adiels-williams-2025': () => import('./adielsWilliams2025/AdielsWilliamsPage.svelte'),
  '/research/mechanics/biggins-2026': () => import('./biggins2026/BigginsPage.svelte'),
  '/research/mechanics/gay-neto-2014': () => import('./gayNeto2014/RiserPage.svelte'),
  '/research/stability/feher-sipos-varkonyi-2026': () => import('./feher2026/ShapePage.svelte'),
  '/research/mechanics/heyman-1966': () => import('./heyman1966/ArchPage.svelte'),
  '/research/mechanics/vella-2024': () => import('./vella2024/VellaPage.svelte'),
  '/research/optimisation/fairclough-2026': () => import('./fairclough2026/FaircloughPage.svelte'),
  '/research/benchmarks/newmark-1959': () => import('./newmark1959/NewmarkPage.svelte'),
  '/research/benchmarks/cqc-1981': () => import('./cqc1981/CqcPage.svelte'),
  '/research/benchmarks/menun-der-kiureghian-2000b': () => import('./menunDerKiureghian2000b/EnvelopeAppPage.svelte'),
  '/research/benchmarks/strogatz-2005': () => import('./strogatz2005/StrogatzPage.svelte'),
  '/research/benchmarks/gilbert-2003': () => import('./gilbert2003/GilbertPage.svelte'),
  '/research/benchmarks/michell-1904': () => import('./michell1904/MichellPage.svelte'),
  '/research/benchmarks/schek-1974': () => import('./schek1974/SchekPage.svelte'),
  '/research/benchmarks/zheng-2014': () => import('./zheng2014/ZhengPage.svelte'),
  '/research/benchmarks/kane-2014': () => import('./kane2014/KanePage.svelte'),
  '/research/benchmarks/zienkiewicz-zhu-1987': () => import('./zienkiewiczZhu1987/ZienkiewiczZhuPage.svelte'),
  '/research/benchmarks/bathe-2000': () => import('./bathe2000/Bathe2000Page.svelte'),
  '/research/benchmarks/chapelle-1998': () => import('./chapelle1998/ChapellePage.svelte'),
  '/research/benchmarks/bathe-dvorkin-1986': () => import('./batheDvorkin1986/BatheDvorkin1986Page.svelte'),
  '/research/benchmarks/bucalem-1993': () => import('./bucalem1993/BucalemPage.svelte'),
  '/research/benchmarks/bathe-dvorkin-1985': () => import('./batheDvorkin1985/BatheDvorkinPage.svelte'),
  '/research/benchmarks/batoz-1980': () => import('./batoz1980/BatozPage.svelte'),
  '/research/benchmarks/courant-1943': () => import('./courant1943/CourantPage.svelte'),
  '/research/benchmarks/calladine-1978': () => import('./calladine1978/CalladinePage.svelte'),
  '/research/benchmarks/maxwell-1864': () => import('./maxwell1864/MaxwellPage.svelte'),
  '/research/benchmarks/hrennikoff-1941': () => import('./hrennikoff1941/HrennikoffPage.svelte'),
  '/research/benchmarks/turner-1956': () => import('./turner1956/TurnerPage.svelte'),
  '/research/benchmarks/timoshenko-1921': () => import('./timoshenko1921/TimoshenkoPage.svelte'),
  '/research/case-studies/marshall-1982': () => import('./marshall1982/MarshallPage.svelte'),
  '/research/case-studies/burland-2003': () => import('./burland2003/BurlandPage.svelte'),
  '/research/case-studies/park-2019': () => import('./park2019/ParkPage.svelte'),
  '/research/case-studies/jakobsen-1994': () => import('./jakobsen1994/JakobsenPage.svelte'),
  '/research/case-studies/billah-1991': () => import('./billah1991/BillahPage.svelte'),
  '/research/case-studies/seed-1988': () => import('./seed1988/SeedPage.svelte'),
  '/research/benchmarks/cross-1932': () => import('./cross1932/CrossPage.svelte'),
  '/research/benchmarks/mander-1988': () => import('./mander1988/ManderPage.svelte'),
  '/research/benchmarks/ormondroyd-1928': () => import('./ormondroyd1928/OrmondroydPage.svelte'),
  '/research/benchmarks/irvine-1974': () => import('./irvine1974/IrvinePage.svelte'),
  '/research/benchmarks/fajfar-2000': () => import('./fajfar2000/FajfarPage.svelte'),
  '/research/benchmarks/westergaard-1933': () => import('./westergaard1933/WestergaardPage.svelte'),
  '/research/case-studies/bazant-zhou-2002': () => import('./bazantZhou2002/BazantZhouPage.svelte'),
  '/research/benchmarks/der-kiureghian-1981': () => import('./derKiureghian1981/DkPage.svelte'),
  '/research/benchmarks/smeby-der-kiureghian-1985': () => import('./smebyDerKiureghian1985/SmebyPage.svelte'),
  '/research/benchmarks/wang-der-kiureghian-2014': () => import('./wangDerKiureghian2014/RitzPage.svelte'),
  '/research/benchmarks/igusa-der-kiureghian-1985': () => import('./igusaDerKiureghian1985/FrsPage.svelte'),
  '/research/benchmarks/pozzi-der-kiureghian-2015': () => import('./pozziDerKiureghian2015/FloorPage.svelte'),
  '/research/benchmarks/menun-der-kiureghian-2000': () => import('./menunDerKiureghian/EnvelopePage.svelte'),
  '/research/benchmarks/menun-der-kiureghian-1998': () => import('./menunDerKiureghian/Cqc3Page.svelte'),
  '/research/benchmarks/der-kiureghian-neuenhofer-1992': () => import('./derKiureghianNeuenhofer1992/MsrsPage.svelte'),
  '/research/benchmarks/plastic-collapse': () => import('./plastic-collapse/PlasticPage.svelte'),
  '/research/benchmarks/navier-plate': () => import('./navier1823/NavierPage.svelte'),
  '/research/benchmarks/lee-frame-1968': () => import('./lee1968/LeePage.svelte'),
  '/research/benchmarks/dadeppo-arch-1975': () => import('./dadeppo1975/ArchPage.svelte'),
  '/research/benchmarks/riks-crisfield': () => import('./riksCrisfield/RiksCrisfieldPage.svelte'),
  '/research/papers/first-yield-collapse': () => import('./stabileo-papers/FirstYieldCollapse.svelte'),
  '/research/papers/rigid-plastic-commutation': () => import('./stabileo-papers/RigidPlasticCommutation.svelte'),
  '/research/papers/singular-stiffness-limits': () => import('./stabileo-papers/SingularStiffnessLimits.svelte'),
  '/research/papers/legendre-shear-envelopes': () => import('./stabileo-papers/LegendreShearEnvelopes.svelte'),
  '/research/papers/worst-case-seismic-energy': () => import('./stabileo-papers/WorstCaseSeismicEnergy.svelte'),
  '/research/papers/rocking-overturning': () => import('./stabileo-papers/RockingOverturning.svelte'),
  '/research/papers/friction-pendulum': () => import('./stabileo-papers/FrictionPendulum.svelte'),
  '/research/papers/prager-synge-3d': () => import('./stabileo-papers/PragerSynge3d.svelte'),
  '/research/papers/fragility-envelopes': () => import('./stabileo-papers/FragilityEnvelopes.svelte'),
  '/research/papers/frictional-limit-analysis': () => import('./stabileo-papers/FrictionalLimitAnalysis.svelte'),
  '/research/papers/geomechanics-limit-analysis': () => import('./stabileo-papers/GeomechanicsLimitAnalysis.svelte'),
  '/research/papers/certified-truss-optimization': () => import('./stabileo-papers/CertifiedTrussOptimization.svelte'),
  '/research/papers/tensegrity-cables': () => import('./stabileo-papers/TensegrityCables.svelte'),
  '/research/papers/rare-gap-buckling': () => import('./stabileo-papers/RareGapBuckling.svelte'),
  '/research/papers/spectral-load-capacity': () => import('./stabileo-papers/SpectralLoadCapacity.svelte'),
  '/research/papers/no-preview-isolation': () => import('./stabileo-papers/NoPreviewIsolation.svelte'),
  '/research/papers/seismic-separation': () => import('./stabileo-papers/SeismicSeparation.svelte'),
  '/research/papers/biaxial-torsion': () => import('./stabileo-papers/BiaxialTorsion.svelte'),
  '/research/papers/inelastic-pounding': () => import('./stabileo-papers/InelasticPounding.svelte'),
  '/autoresearch': () => import('./codes/CodeAuditPage.svelte'),
};

const researchData: Record<string, () => Promise<unknown>> = {
  '/research/fracture/shauer-2025': () => import('./shauer2025/replay-data').then(m => m.shauerReplay()),
};

/** Resolved before the router commits, so detail content and hash targets render together. */
export const loadedResearchDetails: Record<string, Component> = {};
const pending = new Map<string, Promise<Component>>();
export function loadResearchDetail(path: string): Promise<Component | null> {
  const route = path.replace(/\/+$/, '');
  const load = researchDetails[route];
  if (!load) return Promise.resolve(null);
  if (!pending.has(route)) {
    const data = researchData[route]?.().catch(() => null);
    pending.set(route, Promise.all([load(), data]).then(([m]) => (loadedResearchDetails[route] = m.default)).catch(error => { pending.delete(route); throw error; }));
  }
  return pending.get(route)!;
}
