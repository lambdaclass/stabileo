import { PLANE_PROTOCOL, isSpaceProtocol, supportTypesFor } from './protocol';
import { AiActionError } from './limits';
import { sectionFields } from './changes/define-section';
import { concreteSectionNamed } from '../../data/common-concrete-sections';
import { defaultMaterial, defaultSection, lookupSection, type SectionProps } from './sections';

export type Snapshot = Record<string, unknown>;

export type NamedSection = SectionProps | ReturnType<typeof sectionFields>;

export const sectionToJson = (id: number, s: NamedSection): [number, Record<string, unknown>] => [id, { id, ...s }];

const noMaterial = (): never => { throw new AiActionError('a section given by its name has no material of its own'); };

export function resolveSection(name: string | undefined, fallback: () => SectionProps = defaultSection): NamedSection {
  if (name === undefined) return fallback();
  const listed = lookupSection(name);
  if (listed) return listed;
  if (concreteSectionNamed(name)) return sectionFields(name, noMaterial);
  throw new AiActionError(`Unknown section '${name}': name a steel profile ("IPE 300") or a concrete size ("H.A. Rect 30x60 cm"); a section of any other shape goes on the members afterwards with edit_model`);
}

export function resolveSupport(name: string | undefined, fallback: string, space: boolean): string {
  const type = name ?? fallback;
  if (!supportTypesFor(space).includes(type)) throw new AiActionError(`Unknown ${space ? '3D' : '2D'} support type '${type}'`);
  return type;
}

export class Builder {
  nodeId = 1;
  elemId = 1;
  supportId = 1;
  loadId = 1;
  nodes: unknown[] = [];
  elements: unknown[] = [];
  supports: unknown[] = [];
  loads: unknown[] = [];
  materials: Record<string, unknown>[] = [defaultMaterial()];
  sections: unknown[];
  readonly analysisMode: '2d' | '3d';

  private constructor(mode: '2d' | '3d', sections: unknown[]) {
    this.analysisMode = mode;
    this.sections = sections;
  }

  static new2d(beamSection: NamedSection): Builder {
    return new Builder('2d', [sectionToJson(1, beamSection)]);
  }

  static new3d(beamSection: NamedSection, colSection: NamedSection): Builder {
    return new Builder('3d', [sectionToJson(1, colSection), sectionToJson(2, beamSection)]);
  }

  addNode2d(x: number, y: number): number {
    const id = this.nodeId++;
    this.nodes.push([id, { id, x, y }]);
    return id;
  }

  addNode3d(x: number, y: number, z: number): number {
    const id = this.nodeId++;
    this.nodes.push([id, { id, x, y, z }]);
    return id;
  }

  addElement(nodeI: number, nodeJ: number, type: string, sectionId: number): number {
    const id = this.elemId++;
    this.elements.push([id, {
      id, type, nodeI, nodeJ, materialId: 1, sectionId, hingeStart: false, hingeEnd: false,
    }]);
    return id;
  }

  addFrame(nodeI: number, nodeJ: number, sectionId = 1): number {
    return this.addElement(nodeI, nodeJ, 'frame', sectionId);
  }

  addTruss(nodeI: number, nodeJ: number, sectionId: number): number {
    return this.addElement(nodeI, nodeJ, 'truss', sectionId);
  }

  addSupport(nodeId: number, type: string): void {
    const id = this.supportId++;
    this.supports.push([id, { id, nodeId, type }]);
  }

  addDistributedLoad(elementId: number, q: number): void {
    const id = this.loadId++;
    this.loads.push(isSpaceProtocol(this.analysisMode)
      ? { type: 'distributed3d', data: { id, elementId, qYI: 0, qYJ: 0, qZI: q, qZJ: q, frame: 'global' } }
      : { type: 'distributed', data: { id, elementId, qI: q, qJ: q } });
  }

  addNodalLoad2d(nodeId: number, fx: number, fz: number): void {
    const id = this.loadId++;
    this.loads.push({ type: 'nodal', data: { id, nodeId, fx, fz, my: 0 } });
  }

  addPointLoad2d(elementId: number, a: number, p: number): void {
    const id = this.loadId++;
    this.loads.push({ type: 'pointOnElement', data: { id, elementId, a, p } });
  }

  addNodalLoad3d(nodeId: number, fx: number, fy: number, fz: number): void {
    const id = this.loadId++;
    this.loads.push({ type: 'nodal3d', data: { id, nodeId, fx, fy, fz, mx: 0, my: 0, mz: 0 } });
  }

  toSnapshot(): Snapshot {
    return {
      analysisMode: this.analysisMode,
      ...(isSpaceProtocol(this.analysisMode) ? {} : { drawPlane2D: PLANE_PROTOCOL }),
      nodes: this.nodes,
      materials: [[1, this.materials[0]]],
      sections: this.sections,
      elements: this.elements,
      supports: this.supports,
      loads: this.loads,
      nextId: {
        node: this.nodeId,
        material: 2,
        section: this.sections.length + 1,
        element: this.elemId,
        support: this.supportId,
        load: this.loadId,
      },
    };
  }
}
