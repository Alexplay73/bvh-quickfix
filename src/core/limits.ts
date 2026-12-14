import type { AxisRangeDeg, JointLimitDef } from './types';

/**
 * Legit legacy BVH joint name to the SL Bento bone whose anatomy applies.
 * The names still drive the file; this table only decides WHERE a limit comes
 * from, so a legacy clip gets anatomical clamping without being renamed.
 */
export const LEGACY_TO_SL: Record<string, string> = {
  hip: 'mPelvis',
  hips: 'mPelvis',
  pelvis: 'mPelvis',
  abdomen: 'mTorso',
  waist: 'mTorso',
  spine: 'mTorso',
  spine1: 'mTorso',
  chest: 'mChest',
  spine2: 'mChest',
  neck: 'mNeck',
  head: 'mHead',
  lCollar: 'mCollarLeft',
  leftShoulder: 'mCollarLeft',
  rCollar: 'mCollarRight',
  rightShoulder: 'mCollarRight',
  lShldr: 'mShoulderLeft',
  leftArm: 'mShoulderLeft',
  rShldr: 'mShoulderRight',
  rightArm: 'mShoulderRight',
  lForeArm: 'mElbowLeft',
  leftForeArm: 'mElbowLeft',
  rForeArm: 'mElbowRight',
  rightForeArm: 'mElbowRight',
  lHand: 'mWristLeft',
  leftHand: 'mWristLeft',
  rHand: 'mWristRight',
  rightHand: 'mWristRight',
  lThigh: 'mHipLeft',
  leftUpLeg: 'mHipLeft',
  rThigh: 'mHipRight',
  rightUpLeg: 'mHipRight',
  lShin: 'mKneeLeft',
  leftLeg: 'mKneeLeft',
  rShin: 'mKneeRight',
  rightLeg: 'mKneeRight',
  lFoot: 'mAnkleLeft',
  leftFoot: 'mAnkleLeft',
  rFoot: 'mAnkleRight',
  rightFoot: 'mAnkleRight',
  leftToeBase: 'mToeLeft',
  rightToeBase: 'mToeRight',
};

/** Anatomical limits in local degrees, carried from the BentoForge engine.
 *  This is the tool's own authoring layer: SL itself clamps nothing. */
const EXPLICIT_LIMITS: Record<string, JointLimitDef> = {
  mPelvis: { x: { min: -180, max: 180 }, y: { min: -180, max: 180 }, z: { min: -180, max: 180 } },
  mTorso: { x: { min: -30, max: 55 }, y: { min: -45, max: 45 }, z: { min: -35, max: 35 } },
  mChest: { x: { min: -25, max: 45 }, y: { min: -40, max: 40 }, z: { min: -30, max: 30 } },
  mNeck: { x: { min: -40, max: 45 }, y: { min: -55, max: 55 }, z: { min: -30, max: 30 } },
  mHead: { x: { min: -35, max: 45 }, y: { min: -60, max: 60 }, z: { min: -30, max: 30 } },
  mCollarLeft: { x: { min: -15, max: 15 }, y: { min: -25, max: 20 }, z: { min: -15, max: 30 } },
  mCollarRight: { x: { min: -15, max: 15 }, y: { min: -20, max: 25 }, z: { min: -30, max: 15 } },
  mShoulderLeft: { x: { min: -90, max: 90 }, y: { min: -120, max: 45 }, z: { min: -85, max: 90 } },
  mShoulderRight: { x: { min: -90, max: 90 }, y: { min: -45, max: 120 }, z: { min: -90, max: 85 } },
  mElbowLeft: { x: { min: -10, max: 10 }, y: { min: -145, max: 0 }, z: { min: -5, max: 5 } },
  mElbowRight: { x: { min: -10, max: 10 }, y: { min: 0, max: 145 }, z: { min: -5, max: 5 } },
  mWristLeft: { x: { min: -80, max: 80 }, y: { min: -35, max: 25 }, z: { min: -75, max: 75 } },
  mWristRight: { x: { min: -80, max: 80 }, y: { min: -25, max: 35 }, z: { min: -75, max: 75 } },
  mHipLeft: { x: { min: -125, max: 35 }, y: { min: -45, max: 45 }, z: { min: -20, max: 70 } },
  mHipRight: { x: { min: -125, max: 35 }, y: { min: -45, max: 45 }, z: { min: -70, max: 20 } },
  mKneeLeft: { x: { min: 0, max: 145 }, y: { min: -5, max: 5 }, z: { min: -5, max: 5 } },
  mKneeRight: { x: { min: 0, max: 145 }, y: { min: -5, max: 5 }, z: { min: -5, max: 5 } },
  mAnkleLeft: { x: { min: -35, max: 55 }, y: { min: -15, max: 15 }, z: { min: -20, max: 20 } },
  mAnkleRight: { x: { min: -35, max: 55 }, y: { min: -15, max: 15 }, z: { min: -20, max: 20 } },
  mFootLeft: { x: { min: -30, max: 35 }, y: { min: -10, max: 10 }, z: { min: -10, max: 10 } },
  mFootRight: { x: { min: -30, max: 35 }, y: { min: -10, max: 10 }, z: { min: -10, max: 10 } },
  mFaceJaw: { x: { min: 0, max: 35 }, y: { min: -8, max: 8 }, z: { min: -5, max: 5 } },
};

const DEFAULT_LIMIT: JointLimitDef = {
  x: { min: -45, max: 45 },
  y: { min: -45, max: 45 },
  z: { min: -45, max: 45 },
};

export function resolveLimitName(raw: string): string {
  return LEGACY_TO_SL[raw] ?? raw;
}

/** True when the table actually knows this bone (not the ±45 fallback). */
export function hasLimit(boneName: string): boolean {
  return (
    !!EXPLICIT_LIMITS[boneName] ||
    (/^mHand(Left|Right)$/.test(boneName) || boneName.startsWith('mFace'))
  );
}

export function getLimit(boneName: string): JointLimitDef {
  if (EXPLICIT_LIMITS[boneName]) return EXPLICIT_LIMITS[boneName];
  if (boneName.startsWith('mHand') && boneName.endsWith('Left')) {
    return { x: { min: -5, max: 5 }, y: { min: -18, max: 18 }, z: { min: -100, max: 15 } };
  }
  if (boneName.startsWith('mHand') && boneName.endsWith('Right')) {
    return { x: { min: -5, max: 5 }, y: { min: -18, max: 18 }, z: { min: -15, max: 100 } };
  }
  if (boneName.startsWith('mFace')) {
    return { x: { min: -25, max: 25 }, y: { min: -25, max: 25 }, z: { min: -20, max: 20 } };
  }
  return DEFAULT_LIMIT;
}

export function normalizeDeg(angle: number): number {
  return (((angle + 180) % 360) + 360) % 360 - 180;
}

export function clampToLimit(v: number, r: AxisRangeDeg): number {
  const n = normalizeDeg(v);
  return Math.max(r.min, Math.min(r.max, n));
}
