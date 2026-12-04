/**
 * The bridge's roadway drawn on its deck while bridge mode is open: the edges of the deck and
 * of the roadway, and the design lanes between them, following the axis in plan and profile.
 * Lines only, never picked.
 */
import * as THREE from 'three';
import { ink3 } from '../theme/ink';
import { offsetPoint } from '../bridge/alignment';
import { designLanes, roadway, totalLength, type BridgeSpec } from '../bridge/spec';

const noRaycast = () => {};

export function bridgeOverlay(spec: BridgeSpec): THREE.Group {
  const group = new THREE.Group();
  group.name = 'bridgeOverlay';
  const road = roadway(spec.deck), lanes = designLanes(road.width);
  const lw = lanes > 0 ? Math.min(3.6, road.width / lanes) : 0;
  const L = totalLength(spec), n = Math.max(24, Math.ceil(L));
  const line = (t: number, color: number, dashed: boolean) => {
    const pts = Array.from({ length: n + 1 }, (_, i) => new THREE.Vector3(...offsetPoint(spec.alignment, (L * i) / n, t, 0.03)));
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = dashed
      ? new THREE.LineDashedMaterial({ color, dashSize: 3, gapSize: 2, transparent: true, opacity: 0.9 })
      : new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 });
    const obj = new THREE.Line(geo, mat);
    if (dashed) obj.computeLineDistances();
    obj.raycast = noRaycast;
    obj.renderOrder = 5;
    group.add(obj);
  };
  line(spec.deck.width / 2, ink3(0x8a8f98), false);
  line(-spec.deck.width / 2, ink3(0x8a8f98), false);
  line(road.left, ink3(0xf2b134), false);
  line(road.right, ink3(0xf2b134), false);
  for (let k = 1; k < lanes; k++) line(road.left - k * lw, ink3(0xf2f2f2), true);
  return group;
}
