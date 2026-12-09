export {};

type Simulation = {
  topology(): string;
  positions(): Float64Array;
  set_positions(p: Float64Array): void;
  step(n: number): boolean;
  residual(): number;
  iterations(): number;
  converged(): boolean;
  history(): Float64Array;
  fields(): string;
  dxf(): string;
  engine_model(span: number): string;
  free(): void;
};
type Module = { default: (opts: { module_or_path: string }) => Promise<unknown>; Simulation: new (params: string) => Simulation };

type Request =
  | { type: 'run'; base: string; params: unknown; warm: Float64Array | null; run: number }
  | { type: 'export'; what: 'dxf' | 'engine'; span: number }
  | { type: 'stop' };

let module: Module | null = null;
let sim: Simulation | null = null;
let current = 0;

const pause = () => new Promise((resolve) => setTimeout(resolve, 0));

async function run(request: Extract<Request, { type: 'run' }>) {
  current = request.run;
  if (!module) {
    module = (await import(/* @vite-ignore */ `${request.base}form.js`)) as Module;
    await module.default({ module_or_path: `${request.base}form_bg.wasm` });
  }
  sim?.free();
  sim = new module.Simulation(JSON.stringify(request.params));
  const topology = JSON.parse(sim.topology());
  if (request.warm && request.warm.length === 3 * topology.nodes) sim.set_positions(request.warm);
  self.postMessage({ type: 'topology', run: request.run, topology });
  const send = (type: 'frame' | 'done', extra: Record<string, unknown> = {}) => {
    const positions = new Float32Array(sim!.positions());
    self.postMessage({ type, run: request.run, positions, iteration: sim!.iterations(), residual: sim!.residual(), ...extra }, { transfer: [positions.buffer] });
  };
  send('frame');
  let chunk = 20;
  let record = 1;
  let rested = performance.now();
  const started = rested;
  let stalled = false;
  let done = false;
  for (;;) {
    const t = performance.now();
    const target = Math.min(chunk, Math.max(1, record - sim.iterations()));
    done = sim.step(target);
    const spent = performance.now() - t;
    if (target === chunk) chunk = Math.max(5, Math.min(4000, Math.round(chunk * (25 / Math.max(spent, 1)))));
    if (current !== request.run) return;
    if (!(sim.residual() < 1e6)) break;
    if (done) break;
    if (sim.iterations() >= record) {
      send('frame');
      record = Math.max(record + 1, Math.ceil(record * 1.12));
    }
    if (performance.now() - started > 30000) { stalled = true; break; }
    if (performance.now() - rested > 30) {
      await pause();
      rested = performance.now();
      if (current !== request.run) return;
    }
  }
  const converged = sim.converged();
  send('done', { stalled, converged, seconds: (performance.now() - started) / 1000, history: sim.history(), fields: converged ? JSON.parse(sim.fields()) : null });
}

self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    if (data.type === 'run') await run(data);
    else if (data.type === 'stop') current = -1;
    else if (sim) self.postMessage({ type: 'export', what: data.what, text: data.what === 'dxf' ? sim.dxf() : sim.engine_model(data.span) });
  } catch (error) {
    self.postMessage({ type: 'error', message: String(error) });
  }
};
