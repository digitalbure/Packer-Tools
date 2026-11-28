/** Sample kit for the 3D journey. Same set as the landing hero case (src/components/landing/CaseHero.tsx). */
export type Vec3 = [number, number, number];

export interface JourneyItem {
  id: string;
  tag: string;
  name: string;
  shape: 'box' | 'cylinder';
  /** box: [w, h, d]; cylinder: [radius, height, 0] */
  size: Vec3;
  /** Rest position on the foam: x, z (y comes from the foam surface plus half the height). */
  slot: [number, number];
  color: string;
  /** The item that is missing at the start; it only gets packed in the last chapter. */
  missing?: boolean;
}

export const ITEMS: JourneyItem[] = [
  { id: 'cam', tag: 'CAM-014', name: 'Cinema camera body', shape: 'box', size: [1.5, 0.7, 1.0], slot: [-2.0, -0.95], color: '#7b858b' },
  { id: 'mon', tag: 'MON-02', name: 'Field monitor', shape: 'box', size: [1.3, 0.22, 0.9], slot: [0.0, -1.0], color: '#68737a' },
  { id: 'chg', tag: 'CHG-05', name: 'Battery charger', shape: 'box', size: [0.9, 0.4, 0.9], slot: [1.9, -0.95], color: '#68737a' },
  { id: 'lensA', tag: 'LNS-07', name: '24-70mm zoom', shape: 'cylinder', size: [0.33, 0.75, 0], slot: [-2.1, 0.9], color: '#98a2a8' },
  { id: 'lensB', tag: 'LNS-11', name: '50mm prime', shape: 'cylinder', size: [0.28, 0.6, 0], slot: [-1.2, 0.9], color: '#98a2a8' },
  { id: 'lensC', tag: 'LNS-03', name: '85mm prime', shape: 'cylinder', size: [0.3, 0.68, 0], slot: [-0.4, 0.9], color: '#98a2a8' },
  { id: 'b1', tag: 'BAT-21', name: 'Battery pack', shape: 'box', size: [0.45, 0.3, 0.7], slot: [0.6, 0.85], color: '#566066' },
  { id: 'b2', tag: 'BAT-22', name: 'Battery pack', shape: 'box', size: [0.45, 0.3, 0.7], slot: [1.2, 0.85], color: '#566066' },
  { id: 'b3', tag: 'BAT-23', name: 'Battery pack', shape: 'box', size: [0.45, 0.3, 0.7], slot: [1.8, 0.85], color: '#566066' },
  { id: 'pouch', tag: 'CBL-01', name: 'Cable pouch', shape: 'box', size: [0.7, 0.3, 1.1], slot: [2.4, 0.05], color: '#a8a493' },
  { id: 'rx', tag: 'WRX-03', name: 'Wireless receiver', shape: 'box', size: [0.55, 0.25, 0.55], slot: [0.2, -0.05], color: '#7b858b', missing: true },
];

export const CASE = { w: 7.0, d: 4.6, baseH: 0.9, foamH: 0.6, wall: 0.18, rim: 0.85, lid: 0.3 };
export const CHAPTERS = 7;
