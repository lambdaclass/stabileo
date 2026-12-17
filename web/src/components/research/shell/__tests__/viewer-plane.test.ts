import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const research = fileURLToPath(new URL('../..', import.meta.url));

function svelteFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : svelteFiles(path);
    return entry.name.endsWith('.svelte') ? [path] : [];
  });
}

const usages = svelteFiles(research)
  .filter((file) => !file.endsWith('shell/StabileoViewer.svelte'))
  .flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/<(StabileoViewer|ScalarFieldViewer)\b([\s\S]*?)\/>/g)].map((m) => ({
    file: relative(research, file),
    plane: m[2].match(/\bplane=(?:"([^"]*)"|\{([^}]*)\})/)?.slice(1).find((v) => v !== undefined)?.trim() ?? null,
  })));

const expected: Record<string, string[]> = {
  'adielsWilliams2025/AdielsWilliamsPage.svelte': ['plan'],
  'menunDerKiureghian2000b/EnvelopeAppPage.svelte': ['elevation'],
  'strogatz2005/StrogatzPage.svelte': ['plan'],
  'gilbert2003/GilbertPage.svelte': ['elevation'],
  'michell1904/MichellPage.svelte': ['elevation'],
  'schek1974/SchekPage.svelte': ['plan'],
  'zheng2014/ZhengPage.svelte': ['plan'],
  'kane2014/KanePage.svelte': ['plan'],
  'zienkiewiczZhu1987/ZienkiewiczZhuPage.svelte': ['plan'],
  'bathe2000/Bathe2000Page.svelte': ['plan'],
  'chapelle1998/ChapellePage.svelte': ['plan'],
  'batheDvorkin1986/BatheDvorkin1986Page.svelte': ['plan'],
  'bucalem1993/BucalemPage.svelte': ['plan'],
  'burland2003/BurlandPage.svelte': ['elevation'],
  'park2019/ParkPage.svelte': ['elevation'],
  'jakobsen1994/JakobsenPage.svelte': ['plan'],
  'billah1991/BillahPage.svelte': ['elevation'],
  'seed1988/SeedPage.svelte': ['elevation'],
  'cross1932/CrossPage.svelte': ['elevation'],
  'mander1988/ManderPage.svelte': ['plan'],
  'ormondroyd1928/OrmondroydPage.svelte': ['elevation'],
  'irvine1974/IrvinePage.svelte': ['elevation'],
  'fajfar2000/FajfarPage.svelte': ['elevation'],
  'westergaard1933/WestergaardPage.svelte': ['elevation'],
  'bazantZhou2002/BazantZhouPage.svelte': ['elevation'],
  'batheDvorkin1985/BatheDvorkinPage.svelte': ['plan'],
  'batoz1980/BatozPage.svelte': ['plan'],
  'courant1943/CourantPage.svelte': ['plan'],
  'calladine1978/CalladinePage.svelte': ['plan'],
  'maxwell1864/MaxwellPage.svelte': ['plan'],
  'hrennikoff1941/HrennikoffPage.svelte': ['plan'],
  'turner1956/TurnerPage.svelte': ['plan'],
  'timoshenko1921/TimoshenkoPage.svelte': ['elevation'],
  'marshall1982/MarshallPage.svelte': ['elevation'],
  'andreassen2011/TopoptPage.svelte': ['elevation'],
  'biggins2026/BigginsPage.svelte': ['elevation'],
  'cqc1981/CqcPage.svelte': ['elevation'],
  'dadeppo1975/ArchPage.svelte': ['elevation'],
  'derKiureghian1981/DkPage.svelte': ['elevation'],
  'smebyDerKiureghian1985/SmebyPage.svelte': ['elevation'],
  'wangDerKiureghian2014/RitzPage.svelte': ['elevation'],
  'igusaDerKiureghian1985/FrsPage.svelte': ['elevation'],
  'pozziDerKiureghian2015/FloorPage.svelte': ['elevation'],
  'menunDerKiureghian/MultiPage.svelte': ['elevation'],
  'derKiureghianNeuenhofer1992/MsrsPage.svelte': ['elevation'],
  'fairclough2026/FaircloughPage.svelte': ["plan ? 'plan' : 'elevation'"],
  'feher2026/ShapePage.svelte': ['elevation'],
  'ferrari2025/FerrariPage.svelte': ['elevation'],
  'gayNeto2014/RiserPage.svelte': ['elevation', 'elevation'],
  'grossman2026/SpringsPage.svelte': ['elevation'],
  'heyman1966/ArchPage.svelte': ['elevation'],
  'vella2024/VellaPage.svelte': ['elevation'],
  'lee1968/LeePage.svelte': ['elevation'],
  'macneal1985/MacnealPage.svelte': ["current.dimension === 2 ? 'elevation' : 'plan'"],
  'mattiasson1981/MattiassonPage.svelte': ['elevation'],
  'navier1823/NavierPage.svelte': ['plan'],
  'newmark1959/NewmarkPage.svelte': ['elevation'],
  'pastrana2026/FormPage.svelte': ['elevation'],
  'plastic-collapse/PlasticPage.svelte': ['elevation'],
  'riksCrisfield/RiksCrisfieldPage.svelte': ['elevation'],
  'shauer2025/ShauerPage.svelte': ['elevation'],
  'shell1985/ShellPage.svelte': ['elevation'],
};

it('every research viewer declares the plane its paper draws the model in', () => {
  const undeclared = usages.filter((u) => u.plane === null).map((u) => u.file);
  expect(undeclared).toEqual([]);
  for (const u of usages) {
    if (!/[?:]/.test(u.plane!)) expect(['plan', 'elevation'], u.file).toContain(u.plane);
  }
});

it('keeps the audited plane of each paper, and a new viewer must be audited here', () => {
  const declared: Record<string, string[]> = {};
  for (const u of usages) (declared[u.file] ??= []).push(u.plane!);
  expect(declared).toEqual(expected);
});

it('the research shell passes the plane through and types it as required', () => {
  const shell = readFileSync(join(research, 'shell/StabileoViewer.svelte'), 'utf8');
  expect(shell).toMatch(/\bplane: ScalarFieldPlane;/);
  expect(shell).not.toMatch(/\bplane\?: /);
  expect(shell).toMatch(/\.\.\.props, plane \}/);
});

it('gives the viewer a whole number of nodes per cell: 2 for bars, 3 for triangles, 4 for quads', () => {
  const literal = svelteFiles(research).flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/\bcellSize=\{\s*([\d.]+)\s*\}/g)].map((m) => ({ file: relative(research, file), size: Number(m[1]) })));
  expect(literal.length).toBeGreaterThan(0);
  expect(literal.filter(({ size }) => ![2, 3, 4].includes(size))).toEqual([]);
});
