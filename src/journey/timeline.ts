import { CASE, CHAPTERS, ITEMS, Vec3 } from './items';

/**
 * Pure scroll -> pose mapping for the 3D journey. No three.js here, so it runs (and is tested) in node.
 * Scroll progress p is 0..1 over CHAPTERS equal chapters, so each DOM section lines up with its scene.
 *
 * Chapters: 0 closed case, 1 explode, 2 pack from a list, 3 tag, 4 sign out, 5 on the road, 6 back and counted.
 */
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export interface ItemPose {
  position: Vec3;
  rotation: Vec3;
  /** 0..1: fades the item in/out (the missing item is not shown while the case is closed). */
  visible: number;
  /** 0..1: how much of the tape label is stuck on. */
  label: number;
}

/** shift: -1..1, which side of the frame the case should sit on (text cards alternate sides). */
export interface CameraPose { azimuth: number; elevation: number; distance: number; target: Vec3; shift: number }

export interface Pose {
  chapter: number;
  local: number;
  items: ItemPose[];
  camera: CameraPose;
  lidAngle: number;
  foamLift: number;
  caseX: number;
  tablet: number;
  /** 0 = orange (missing), 1 = green (counted). */
  slotCounted: number;
  packed: number;
  total: number;
}

const FOAM_TOP = CASE.baseH + CASE.foamH;
const EXPLODE_DIRS: Vec3[] = ITEMS.map((it, i) => {
  const [x, z] = it.slot;
  const len = Math.hypot(x, z) || 1;
  const k = 3.1;
  return [(x / len) * k + (i % 2 ? 0.6 : -0.6), 2.6 + (i % 4) * 0.55, (z / len) * k * 0.9];
});
const TUMBLE: Vec3[] = ITEMS.map((_, i) => [Math.sin(i * 1.7) * 0.9, Math.cos(i * 2.3) * 1.2, Math.sin(i * 0.9) * 0.8]);

const CAMERA_KEYS: CameraPose[] = [
  { azimuth: 0.62, elevation: 0.5, distance: 16, target: [0, 1.0, 0], shift: -1 },
  { azimuth: 0.25, elevation: 0.62, distance: 19, target: [0, 2.2, 0], shift: 1 },
  { azimuth: -0.15, elevation: 0.95, distance: 15.5, target: [0, 1.4, 0], shift: -1 },
  { azimuth: -0.5, elevation: 0.5, distance: 12.5, target: [0, 1.5, 0], shift: 1 },
  { azimuth: 0.2, elevation: 0.3, distance: 15, target: [2.2, 1.8, 0.6], shift: -1 },
  { azimuth: 0.0, elevation: 0.22, distance: 17, target: [0, 1.0, 0], shift: 1 },
  { azimuth: 0.55, elevation: 0.75, distance: 15.5, target: [0, 1.1, 0], shift: -1 },
];

function cameraAt(p: number): CameraPose {
  const f = p * CHAPTERS - 0.5; // keys sit at chapter centres
  const i = Math.min(CAMERA_KEYS.length - 2, Math.max(0, Math.floor(f)));
  const t = smooth(f - i);
  const a = CAMERA_KEYS[Math.max(0, Math.min(CAMERA_KEYS.length - 1, f < 0 ? 0 : i))];
  const b = CAMERA_KEYS[Math.max(0, Math.min(CAMERA_KEYS.length - 1, f < 0 ? 0 : i + 1))];
  const tt = f < 0 ? 0 : f > CAMERA_KEYS.length - 1 ? 1 : t;
  return {
    azimuth: lerp(a.azimuth, b.azimuth, tt),
    elevation: lerp(a.elevation, b.elevation, tt),
    distance: lerp(a.distance, b.distance, tt),
    target: [lerp(a.target[0], b.target[0], tt), lerp(a.target[1], b.target[1], tt), lerp(a.target[2], b.target[2], tt)],
    shift: lerp(a.shift, b.shift, tt),
  };
}

export function poseAt(progress: number): Pose {
  const p = clamp01(progress);
  const raw = p * CHAPTERS;
  const chapter = Math.min(CHAPTERS - 1, Math.floor(raw));
  const t = chapter === CHAPTERS - 1 && p >= 1 ? 1 : raw - chapter;

  // Case-level state
  let lidOpen = 0;
  let caseX = 0;
  let tablet = 0;
  let slotCounted = 0;

  if (chapter === 0) lidOpen = smooth((t - 0.55) / 0.45);
  else if (chapter <= 4) lidOpen = 1;
  else if (chapter === 5) { lidOpen = 1 - smooth(t / 0.3); caseX = 4.5 * smooth((t - 0.3) / 0.7); }
  else { lidOpen = smooth(t / 0.25); caseX = 4.5 * (1 - smooth(t / 0.35)); }
  if (chapter === 4) tablet = smooth(t / 0.25) * (1 - smooth((t - 0.8) / 0.2));
  if (chapter === 6) slotCounted = smooth((t - 0.88) / 0.12);

  const foamLift = chapter === 1 ? smooth(t / 0.6) * 0.9 : chapter === 2 ? (1 - smooth((t - 0.7) / 0.3)) * 0.9 : 0;

  const items: ItemPose[] = ITEMS.map((it, i) => {
    // a: 1 = sitting in its slot, 0 = fully exploded
    let a = 1;
    if (it.missing) a = 0;
    else if (chapter === 0) a = 1;
    else if (chapter === 1) a = 1 - smooth((t - 0.05 - i * 0.025) / 0.55);
    else if (chapter === 2) a = smooth((t - i * 0.07) / 0.3);
    if (it.missing && chapter === 6) a = smooth((t - 0.5) / 0.3);

    const [sx, sz] = it.slot;
    const sy = FOAM_TOP + (it.shape === 'cylinder' ? it.size[1] / 2 : it.size[1] / 2) - 0.02;
    const ex = EXPLODE_DIRS[i];
    const e = 1 - a;
    const pos: Vec3 = [sx + ex[0] * e, sy + ex[1] * e + foamLift * (a), sz + ex[2] * e];
    const rot: Vec3 = [TUMBLE[i][0] * e, TUMBLE[i][1] * e, TUMBLE[i][2] * e];

    // Sign-out: the camera body lifts toward the kiosk tablet
    if (it.id === 'cam' && chapter === 4) {
      const so = smooth(t / 0.3) * (1 - smooth((t - 0.75) / 0.25));
      pos[0] += 5.0 * so; pos[1] += 1.6 * so; pos[2] += 2.0 * so; rot[1] += 0.6 * so;
    }

    let visible = 1;
    if (it.missing) {
      // Hovering outside the case from the explosion on; hidden while the case is closed
      visible = chapter === 0 ? smooth((t - 0.7) / 0.3) : 1;
      if (chapter >= 2 && chapter < 6) { pos[0] = sx + 0.2; pos[1] = FOAM_TOP + 2.4; pos[2] = sz - 0.2; rot[1] = 0.8; }
    }
    if (chapter === 5) visible = it.missing ? 0 : 1;

    let label = 0;
    if (chapter === 3) label = smooth((t - i * 0.05) / 0.3);
    else if (chapter >= 4) label = 1;
    if (it.missing && chapter < 6) label = chapter >= 3 ? label : 0;

    pos[0] += caseX;
    return { position: pos, rotation: rot, visible, label };
  });

  const packed = items.reduce((n, it, i) => {
    const a = ITEMS[i].missing ? (chapter === 6 ? smooth((t - 0.5) / 0.3) : 0) : (chapter === 1 ? 1 - smooth((t - 0.05 - i * 0.025) / 0.55) : chapter === 2 ? smooth((t - i * 0.07) / 0.3) : chapter === 0 ? 1 : 1);
    return n + (a > 0.98 ? 1 : 0);
  }, 0);

  const cam = cameraAt(p);
  cam.target = [cam.target[0] + (chapter >= 5 ? caseX * 0.9 : 0), cam.target[1], cam.target[2]];

  return {
    chapter, local: t, items, camera: cam,
    lidAngle: lidOpen * 1.95,
    foamLift,
    caseX,
    tablet,
    slotCounted,
    packed,
    total: ITEMS.length,
  };
}
