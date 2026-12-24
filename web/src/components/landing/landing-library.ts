/**
 * The library's examples the landing shows, four to a collection: its id, its collection and its own
 * name and purpose, as keys of the public dictionary (the app's `ex.*` and `library.col.*` are not in
 * it). Their previews are `landing-previews.generated.json`.
 */
export type LandingCollection = 'edif' | 'ind' | 'cub' | 'pue' | 'tor' | 'cab' | 'fun' | 'tq' | 'est' | 'mad' | 'ver';

export const LANDING_LIBRARY: ReadonlyArray<{ id: string; col: LandingCollection; name: string; purpose: string }> = [
  { id: 'pro-rc-party-wall', col: 'edif', name: 'landing.libRcPartyWall', purpose: 'landing.libRcPartyWallP' },
  { id: 'pro-twin-towers', col: 'edif', name: 'landing.libTwinTowers', purpose: 'landing.libTwinTowersP' },
  { id: 'pro-steel-chevron', col: 'edif', name: 'landing.libSteelChevron', purpose: 'landing.libSteelChevronP' },
  { id: 'pro-car-park', col: 'edif', name: 'landing.libCarPark', purpose: 'landing.libCarParkP' },
  { id: 'pro-simple-shed', col: 'ind', name: 'landing.libSimpleShed', purpose: 'landing.libSimpleShedP' },
  { id: 'pro-crane-hangar', col: 'ind', name: 'landing.libCraneHangar', purpose: 'landing.libCraneHangarP' },
  { id: 'pro-aircraft-hangar', col: 'ind', name: 'landing.libAircraftHangar', purpose: 'landing.libAircraftHangarP' },
  { id: 'pipe-rack', col: 'ind', name: 'landing.libPipeRack', purpose: 'landing.libPipeRackP' },
  { id: 'space-frame', col: 'cub', name: 'landing.libSpaceFrame', purpose: 'landing.libSpaceFrameP' },
  { id: 'pro-canopy-fuel', col: 'cub', name: 'landing.libCanopyFuel', purpose: 'landing.libCanopyFuelP' },
  { id: 'pro-lattice-hypar', col: 'cub', name: 'landing.libLatticeHypar', purpose: 'landing.libLatticeHyparP' },
  { id: 'pro-hyperboloid-pavilion', col: 'cub', name: 'landing.libHyperboloidPavilion', purpose: 'landing.libHyperboloidPavilionP' },
  { id: 'pro-bridge-parker', col: 'pue', name: 'landing.libBridgeParker', purpose: 'landing.libBridgeParkerP' },
  { id: 'pro-arch-network', col: 'pue', name: 'landing.libArchNetwork', purpose: 'landing.libArchNetworkP' },
  { id: 'pro-stayed-fan', col: 'pue', name: 'landing.libStayedFan', purpose: 'landing.libStayedFanP' },
  { id: 'pro-balanced-cantilever', col: 'pue', name: 'landing.libBalancedCantilever', purpose: 'landing.libBalancedCantileverP' },
  { id: 'pro-guyed-tower', col: 'tor', name: 'landing.libGuyedTower', purpose: 'landing.libGuyedTowerP' },
  { id: 'pro-tower-crane', col: 'tor', name: 'landing.libTowerCrane', purpose: 'landing.libTowerCraneP' },
  { id: 'pro-sign-gantry', col: 'tor', name: 'landing.libSignGantry', purpose: 'landing.libSignGantryP' },
  { id: 'pro-billboard-monopole', col: 'tor', name: 'landing.libBillboardMonopole', purpose: 'landing.libBillboardMonopoleP' },
  { id: 'pro-cable-net-saddle', col: 'cab', name: 'landing.libCableNetSaddle', purpose: 'landing.libCableNetSaddleP' },
  { id: 'pro-geiger-dome', col: 'cab', name: 'landing.libGeigerDome', purpose: 'landing.libGeigerDomeP' },
  { id: 'pro-hanging-roof', col: 'cab', name: 'landing.libHangingRoof', purpose: 'landing.libHangingRoofP' },
  { id: 'pro-suspension-three-span', col: 'cab', name: 'landing.libSuspensionThreeSpan', purpose: 'landing.libSuspensionThreeSpanP' },
  { id: 'pro-footings-strap-combined', col: 'fun', name: 'landing.libFootingsStrapCombined', purpose: 'landing.libFootingsStrapCombinedP' },
  { id: 'pro-pile-cap-four', col: 'fun', name: 'landing.libPileCapFour', purpose: 'landing.libPileCapFourP' },
  { id: 'pro-wind-turbine-footing', col: 'fun', name: 'landing.libWindTurbineFooting', purpose: 'landing.libWindTurbineFootingP' },
  { id: 'pro-anchored-sheet-pile', col: 'fun', name: 'landing.libAnchoredSheetPile', purpose: 'landing.libAnchoredSheetPileP' },
  { id: 'pro-steel-silo', col: 'tq', name: 'landing.libSteelSilo', purpose: 'landing.libSteelSiloP' },
  { id: 'pro-elevated-tank', col: 'tq', name: 'landing.libElevatedTank', purpose: 'landing.libElevatedTankP' },
  { id: 'pro-gas-sphere', col: 'tq', name: 'landing.libGasSphere', purpose: 'landing.libGasSphereP' },
  { id: 'pro-buried-tank', col: 'tq', name: 'landing.libBuriedTank', purpose: 'landing.libBuriedTankP' },
  { id: 'pro-grandstand-truss-roof', col: 'est', name: 'landing.libGrandstandTrussRoof', purpose: 'landing.libGrandstandTrussRoofP' },
  { id: 'pro-full-stadium', col: 'est', name: 'landing.libFullStadium', purpose: 'landing.libFullStadiumP' },
  { id: 'pro-giant-wheel', col: 'est', name: 'landing.libGiantWheel', purpose: 'landing.libGiantWheelP' },
  { id: 'pro-velodrome', col: 'est', name: 'landing.libVelodrome', purpose: 'landing.libVelodromeP' },
  { id: 'pro-glulam-arches', col: 'mad', name: 'landing.libGlulamArches', purpose: 'landing.libGlulamArchesP' },
  { id: 'pro-timber-roof-truss', col: 'mad', name: 'landing.libTimberRoofTruss', purpose: 'landing.libTimberRoofTrussP' },
  { id: 'pro-timber-frame-house', col: 'mad', name: 'landing.libTimberFrameHouse', purpose: 'landing.libTimberFrameHouseP' },
  { id: 'pro-confined-masonry-house', col: 'mad', name: 'landing.libConfinedMasonryHouse', purpose: 'landing.libConfinedMasonryHouseP' },
  { id: 'pro-scordelis-lo', col: 'ver', name: 'landing.libScordelisLo', purpose: 'landing.libScordelisLoP' },
  { id: 'pro-euler-column', col: 'ver', name: 'landing.libEulerColumn', purpose: 'landing.libEulerColumnP' },
];

export const LANDING_COLLECTIONS: ReadonlyArray<{ id: LandingCollection; label: string }> = [
  { id: 'edif', label: 'landing.libColEdif' }, { id: 'ind', label: 'landing.libColInd' }, { id: 'cub', label: 'landing.libColCub' },
  { id: 'pue', label: 'landing.libColPue' }, { id: 'tor', label: 'landing.libColTor' }, { id: 'cab', label: 'landing.libColCab' },
  { id: 'fun', label: 'landing.libColFun' }, { id: 'tq', label: 'landing.libColTq' }, { id: 'est', label: 'landing.libColEst' },
  { id: 'mad', label: 'landing.libColMad' }, { id: 'ver', label: 'landing.libColVer' },
];
