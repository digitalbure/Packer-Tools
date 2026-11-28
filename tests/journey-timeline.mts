import { poseAt, smooth } from "../src/journey/timeline";
import { ITEMS, CHAPTERS } from "../src/journey/items";

let pass = 0, failed = 0;
const check = (name: string, cond: boolean, extra = "") => { cond ? pass++ : failed++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : "  <- " + extra}`); };
const finite = (v: number[]) => v.every(Number.isFinite);

let allFinite = true;
for (let i = 0; i <= 1000; i++) {
  const pose = poseAt(i / 1000);
  if (pose.items.length !== ITEMS.length) allFinite = false;
  for (const it of pose.items) if (!finite(it.position) || !finite(it.rotation) || !Number.isFinite(it.visible) || !Number.isFinite(it.label)) allFinite = false;
  if (!finite([pose.lidAngle, pose.caseX, pose.tablet, pose.camera.azimuth, pose.camera.elevation, pose.camera.distance, ...pose.camera.target])) allFinite = false;
}
check("every pose value is finite across 1001 scroll positions", allFinite);
check("progress is clamped outside 0..1", poseAt(-3).chapter === 0 && poseAt(9).chapter === CHAPTERS - 1);
check("chapter index follows scroll in equal steps", Array.from({ length: CHAPTERS }, (_, c) => poseAt((c + 0.5) / CHAPTERS).chapter).every((c, i) => c === i));

const start = poseAt(0);
check("starts closed with the case lid shut", start.lidAngle === 0);
check("the missing item is hidden while the case is closed", start.items[ITEMS.findIndex(i => i.missing)].visible === 0);
check("10 of 11 are packed before the explosion", start.packed === ITEMS.length - 1);

const mid1 = poseAt(1.6 / CHAPTERS);
const camIdx = ITEMS.findIndex(i => i.id === "cam");
const camStart = start.items[camIdx].position;
const dist = Math.hypot(...mid1.items[camIdx].position.map((v, k) => v - camStart[k]) as [number, number, number]);
check("items move well away from their slots during the explosion", dist > 2, String(dist));

const packedAfterCh3 = poseAt(3 / CHAPTERS - 1e-6);
check("every present item is back in its slot by the end of the pack chapter", packedAfterCh3.packed === ITEMS.length - 1, String(packedAfterCh3.packed));
const camSlot = packedAfterCh3.items[camIdx].position;
check("a packed item sits on its slot x/z", Math.abs(camSlot[0] - ITEMS[camIdx].slot[0]) < 0.01 && Math.abs(camSlot[2] - ITEMS[camIdx].slot[1]) < 0.01);

check("labels start unstuck and are all stuck after the tag chapter", poseAt(3 / CHAPTERS).items[camIdx].label === 0 && poseAt(4 / CHAPTERS).items[camIdx].label === 1);
check("kiosk tablet appears in the sign-out chapter only", poseAt(4.4 / CHAPTERS).tablet > 0.9 && poseAt(2.5 / CHAPTERS).tablet === 0 && poseAt(5.5 / CHAPTERS).tablet === 0);
check("case travels in the road chapter", Math.abs(poseAt(5.95 / CHAPTERS).caseX) > 3);

const end = poseAt(1);
check("all 11 items are packed at the end", end.packed === ITEMS.length, String(end.packed));
check("the missing slot is counted (green) at the end and orange before", end.slotCounted === 1 && poseAt(6.2 / CHAPTERS).slotCounted === 0);
check("smoothstep is monotonic", smooth(0.2) < smooth(0.5) && smooth(0.5) < smooth(0.8));

console.log(`\n${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
