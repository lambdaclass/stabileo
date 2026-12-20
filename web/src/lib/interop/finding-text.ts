import { tp } from '../i18n';
import type { Finding } from './report';

/**
 * The message each finding code is told with. Several codes share one: they differ for the
 * reader of the code, not for the engineer reading the report, who gets the source line beside it.
 */
const KEY: Record<string, string> = {
  'staad.notRead': 'interop.f.notRead',
  'staad.jointSystem': 'interop.f.notSupported', 'staad.solids': 'interop.f.notSupported',
  'staad.combinationKind': 'interop.f.notSupported', 'staad.definitionNotRead': 'interop.f.notSupported',
  'staad.analysisNotRead': 'interop.f.notSupported', 'staad.userTableType': 'interop.f.notSupported',
  'staad.propertyKind': 'interop.f.notSupported', 'staad.betaKind': 'interop.f.notSupported',
  'staad.enforced': 'interop.f.notSupported', 'staad.supportKind': 'interop.f.notSupported',
  'staad.memberLoadKind': 'interop.f.notSupported', 'staad.elementLoadKind': 'interop.f.notSupported',
  'staad.loadKind': 'interop.f.notSupported', 'staad.tableKindUnsupported': 'interop.f.notSupported',
  'staad.prismaticTee': 'interop.f.notSupported', 'staad.prismaticIncomplete': 'interop.f.notSupported',
  'staad.rigidLinks': 'interop.f.notSupported', 'staad.diaphragm': 'interop.f.notSupported',
  'staad.repeatGeometry': 'interop.f.repeatGeometry',
  'staad.designNotRead': 'interop.f.designNotRead',
  'staad.defaultUnits': 'interop.f.defaultUnits',
  'staad.zUp': 'interop.f.zUp',
  'staad.unknownTable': 'interop.f.unknownTable',
  'staad.orthotropic': 'interop.f.orthotropic',
  'staad.cableAsTruss': 'interop.f.cableAsTruss',
  'staad.parametricMesh': 'interop.f.parametricMesh',
  'staad.profileUnknown': 'interop.f.profileUnknown', 'staad.userTableMissing': 'interop.f.profileUnknown',
  'staad.profileByPrefix': 'interop.f.profileMatched', 'staad.profileByNominal': 'interop.f.profileMatched',
  'staad.shortLegsBack': 'interop.f.shortLegsBack',
  'staad.unknownMaterial': 'interop.f.unknownMaterial',
  'staad.materialWithoutE': 'interop.f.materialWithoutE',
  'staad.defaultMaterial': 'interop.f.defaultMaterial',
  'staad.noProperty': 'interop.f.noProperty',
  'staad.noThickness': 'interop.f.noThickness',
  'staad.variableThickness': 'interop.f.variableThickness',
  'staad.partialRelease': 'interop.f.partialRelease',
  'staad.forceRelease': 'interop.f.forceRelease',
  'staad.mixedOffsetFrames': 'interop.f.mixedOffsetFrames',
  'staad.unknownPmember': 'interop.f.unknownItem', 'staad.unknownMember': 'interop.f.unknownItem',
  'staad.unknownLoad': 'interop.f.unknownItem', 'staad.unknownReference': 'interop.f.unknownItem',
  'staad.loadTargetMissing': 'interop.f.unknownItem', 'staad.memberWithoutJoint': 'interop.f.unknownItem',
  'staad.pointOutside': 'interop.f.unknownItem',
  'staad.loadEccentricity': 'interop.f.loadEccentricity',
  'staad.partialPressure': 'interop.f.partialPressure',
  'staad.selfWeightTwice': 'interop.f.selfWeightTwice',
  'staad.referenceSelfWeight': 'interop.f.referenceSelfWeight',
  'staad.reversedPiece': 'interop.f.reversedPiece',
  'staad.unusedJoints': 'interop.f.unusedJoints',
  'staad.repeatLoad': 'interop.f.repeatLoad',
  'staad.repeatLoadPdelta': 'interop.f.repeatLoadPdelta',
  'staad.mixedCombinationKinds': 'interop.f.mixedCombinationKinds',
  'staad.pdeltaPrimaryCases': 'interop.f.pdeltaPrimaryCases',
  'staad.pdeltaAlgebraicCombinations': 'interop.f.pdeltaAlgebraicCombinations',
  'staadOut.prismatic': 'interop.f.prismaticOut',
  'interop.singleCaseCombinations': 'interop.f.singleCaseCombinations',
  'out.variableSection': 'interop.f.outVariableSection',
  'out.joints': 'interop.f.outJoints',
  'out.inactive': 'interop.f.outInactive',
  'out.shellOffset': 'interop.f.outShellOffset',
  'out.localSupport': 'interop.f.outLocalSupport',
  'out.support': 'interop.f.outSupport',
  'out.selfWeightRules': 'interop.f.outSelfWeightRules',
  'out.surfaceShape': 'interop.f.outSurfaceShape',
  'out.loadKind': 'interop.f.notSupported',
};

/** The i18n key a finding is told with; exported so a test can hold every code to a key. */
export const findingKey = (code: string): string => KEY[code] ?? (code.startsWith('interop.f.') ? code : 'interop.f.notRead');

export function findingText(f: Pick<Finding, 'code' | 'params' | 'source'>): string {
  const p = f.params ?? {};
  const what = (p.what ?? p.kind ?? p.type ?? p.system ?? p.name ?? f.source ?? '') as string;
  return tp(findingKey(f.code), { ...p, what });
}

export const FINDING_CODES = Object.keys(KEY);
