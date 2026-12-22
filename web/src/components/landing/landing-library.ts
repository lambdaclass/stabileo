/**
 * The library's examples the landing shows: its id, its collection's label and its own name and
 * purpose, as keys of the public dictionary (the app's `ex.*` and `library.col.*` are not in it).
 * Their previews are `landing-previews.generated.json`.
 */
export const LANDING_LIBRARY: ReadonlyArray<{ id: string; col: string; name: string; purpose: string }> = [
  { id: 'pro-rc-party-wall', col: 'landing.libColEdif', name: 'landing.libExPartyWall', purpose: 'landing.libExPartyWallP' },
  { id: 'pro-steel-building-slabs', col: 'landing.libColEdif', name: 'landing.libExSteelBuilding', purpose: 'landing.libExSteelBuildingP' },
  { id: 'pro-simple-shed', col: 'landing.libColInd', name: 'landing.libExSimpleShed', purpose: 'landing.libExSimpleShedP' },
  { id: 'pro-bridge-parker', col: 'landing.libColPue', name: 'landing.libExParker', purpose: 'landing.libExParkerP' },
  { id: 'pro-arch-network', col: 'landing.libColPue', name: 'landing.libExNetworkArch', purpose: 'landing.libExNetworkArchP' },
  { id: 'pro-stayed-fan', col: 'landing.libColPue', name: 'landing.libExStayedFan', purpose: 'landing.libExStayedFanP' },
  { id: 'pro-full-stadium', col: 'landing.libColEst', name: 'landing.libExStadium', purpose: 'landing.libExStadiumP' },
  { id: 'pro-giant-wheel', col: 'landing.libColEst', name: 'landing.libExWheel', purpose: 'landing.libExWheelP' },
  { id: 'pro-cable-net-saddle', col: 'landing.libColCab', name: 'landing.libExCableNet', purpose: 'landing.libExCableNetP' },
  { id: 'pro-guyed-tower', col: 'landing.libColTor', name: 'landing.libExGuyedTower', purpose: 'landing.libExGuyedTowerP' },
  { id: 'pro-glulam-arches', col: 'landing.libColMad', name: 'landing.libExGlulam', purpose: 'landing.libExGlulamP' },
  { id: 'pro-footings-strap-combined', col: 'landing.libColFun', name: 'landing.libExFootings', purpose: 'landing.libExFootingsP' },
];

export const LANDING_COLLECTIONS = [
  'landing.libColEdif', 'landing.libColInd', 'landing.libColCub', 'landing.libColPue', 'landing.libColTor', 'landing.libColCab',
  'landing.libColFun', 'landing.libColTq', 'landing.libColEst', 'landing.libColMad', 'landing.libColVer',
] as const;
