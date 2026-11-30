import * as THREE from 'three';
import { CASE, ITEMS } from './items';
import { Pose } from './timeline';

const INK = '#14181B';
const CONCRETE = '#DDE0DC';
const FOAM = '#1a1d20';
const CUT = '#0a0c0e';
const TAPE = '#F2F0E6';
const HAZARD = '#FF5500';
const OK = '#2F8F5B';
const FOAM_TOP = CASE.baseH + CASE.foamH;

export interface JourneyScene {
  update(pose: Pose): void;
  render(): void;
  resize(width: number, height: number): void;
  refreshTextures(): void;
  dispose(): void;
}

function drawLabel(c: HTMLCanvasElement, text: string) {
  c.width = 256; c.height = 80;
  const g = c.getContext('2d')!;
  g.fillStyle = TAPE; g.fillRect(0, 0, 256, 80);
  g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, 70, 256, 10);
  g.fillStyle = '#1a1d20';
  g.font = '34px "Permanent Marker", cursive';
  g.textBaseline = 'middle';
  g.fillText(text, 14, 42);
}

function drawTablet(c: HTMLCanvasElement) {
  c.width = 640; c.height = 420;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0b0d0f'; g.fillRect(0, 0, 640, 420);
  g.fillStyle = TAPE; g.fillRect(24, 24, 592, 372);
  g.fillStyle = '#14181B';
  g.font = '800 34px "Big Shoulders Display", sans-serif';
  g.fillText('CHECK OUT  CAM-014', 44, 76);
  g.font = '600 20px Barlow, sans-serif';
  g.fillStyle = '#4A5257';
  g.fillText('Sample screen', 44, 104);
  g.fillStyle = '#14181B';
  g.font = '700 18px "Barlow Semi Condensed", sans-serif';
  g.fillText('Name', 44, 150); g.fillText('Signature', 44, 222); g.fillText('Return date', 44, 330);
  g.strokeStyle = '#14181B'; g.lineWidth = 2;
  g.strokeRect(44, 160, 330, 38); g.strokeRect(44, 232, 330, 70); g.strokeRect(44, 340, 200, 36);
  g.strokeStyle = '#14181B'; g.lineWidth = 3; g.beginPath();
  g.moveTo(60, 285); g.bezierCurveTo(90, 235, 110, 290, 140, 255); g.bezierCurveTo(165, 235, 180, 285, 230, 262); g.stroke();
  g.fillStyle = HAZARD; g.fillRect(410, 330, 190, 48); g.strokeRect(410, 330, 190, 48);
  g.fillStyle = '#14181B'; g.font = '700 22px Barlow, sans-serif'; g.fillText('Check out', 450, 362);
}

function canvasTexture(draw: (c: HTMLCanvasElement) => void) {
  const c = document.createElement('canvas');
  draw(c);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createJourneyScene(canvas: HTMLCanvasElement, opts: { lowPower: boolean }): JourneyScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !opts.lowPower, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.lowPower ? 1.25 : 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = opts.lowPower ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(CONCRETE);
  scene.fog = new THREE.Fog(CONCRETE, 26, 48);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);

  scene.add(new THREE.HemisphereLight('#ffffff', '#a9aeaa', 1.5));
  const sun = new THREE.DirectionalLight('#ffffff', 2.2);
  sun.position.set(7, 14, 9);
  sun.castShadow = true;
  const sm = opts.lowPower ? 1024 : 1536;
  sun.shadow.mapSize.set(sm, sm);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 10, bottom: -10, near: 1, far: 40 });
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const disposables: { dispose(): void }[] = [];
  const mat = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.05, flatShading: true, ...extra });
    disposables.push(m);
    return m;
  };
  const box = (w: number, h: number, d: number, m: THREE.Material) => {
    const g = new THREE.BoxGeometry(w, h, d);
    disposables.push(g);
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = true; mesh.receiveShadow = true;
    return mesh;
  };

  // Ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 80), mat('#d3d6d2', { flatShading: false }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  disposables.push(ground.geometry);
  scene.add(ground);

  // Road dashes (hazard tape stripes), only a motion cue for the "on the road" chapter
  const dashes = new THREE.Group();
  const dashMat = mat(INK, { flatShading: false });
  for (let i = -12; i <= 12; i++) {
    const d = box(1.4, 0.02, 0.18, dashMat);
    d.castShadow = false;
    d.position.set(i * 3, 0.011, 4.2);
    dashes.add(d);
  }
  scene.add(dashes);

  // Case
  const caseGroup = new THREE.Group();
  scene.add(caseGroup);
  const shell = mat('#0B0D0F');
  const base = box(CASE.w, CASE.baseH, CASE.d, shell);
  base.position.y = CASE.baseH / 2;
  caseGroup.add(base);

  const rimH = CASE.rim;
  const rimY = FOAM_TOP + rimH / 2 - CASE.foamH * 0;
  const walls = [
    box(CASE.w, rimH, CASE.wall, shell), box(CASE.w, rimH, CASE.wall, shell),
    box(CASE.wall, rimH, CASE.d, shell), box(CASE.wall, rimH, CASE.d, shell),
  ];
  walls[0].position.set(0, rimY, -CASE.d / 2 + CASE.wall / 2);
  walls[1].position.set(0, rimY, CASE.d / 2 - CASE.wall / 2);
  walls[2].position.set(-CASE.w / 2 + CASE.wall / 2, rimY, 0);
  walls[3].position.set(CASE.w / 2 - CASE.wall / 2, rimY, 0);
  walls.forEach(w => caseGroup.add(w));

  // Foam layer (lifts during the explosion) with cut-outs
  const foamGroup = new THREE.Group();
  caseGroup.add(foamGroup);
  const foam = box(CASE.w - CASE.wall * 2, CASE.foamH, CASE.d - CASE.wall * 2, mat(FOAM));
  foam.position.y = CASE.baseH + CASE.foamH / 2;
  foamGroup.add(foam);

  const slotMats: THREE.MeshStandardMaterial[] = [];
  ITEMS.forEach((it) => {
    const [w, , d] = it.shape === 'cylinder' ? [it.size[0] * 2, 0, it.size[0] * 2] : it.size;
    if (it.missing) {
      const ring = box(w + 0.16, 0.012, d + 0.16, mat(HAZARD, { flatShading: false }));
      ring.castShadow = false;
      ring.position.set(it.slot[0], FOAM_TOP + 0.007, it.slot[1]);
      slotMats.push(ring.material as THREE.MeshStandardMaterial);
      foamGroup.add(ring);
    }
    const cut = box(w + 0.04, 0.02, d + 0.04, mat(CUT, { flatShading: false }));
    cut.castShadow = false;
    cut.position.set(it.slot[0], FOAM_TOP + 0.01, it.slot[1]);
    foamGroup.add(cut);
  });

  // Lid (hinged at the back edge)
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, FOAM_TOP + rimH, -CASE.d / 2);
  const lid = box(CASE.w, CASE.lid, CASE.d, shell);
  lid.position.set(0, CASE.lid / 2, CASE.d / 2);
  lidPivot.add(lid);
  // tape stripe on the lid, same hazard-tape idea as the landing page
  const stripe = box(CASE.w * 0.9, 0.012, 0.32, mat(TAPE, { flatShading: false }));
  stripe.castShadow = false;
  stripe.position.set(0, CASE.lid + 0.007, CASE.d / 2);
  lidPivot.add(stripe);
  caseGroup.add(lidPivot);

  // Items
  const itemGroups: THREE.Group[] = [];
  const itemMats: THREE.MeshStandardMaterial[][] = [];
  const labels: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; top: number; text: string }[] = [];
  const labelPlane = new THREE.PlaneGeometry(0.9, 0.28);
  disposables.push(labelPlane);
  ITEMS.forEach((it) => {
    const g = new THREE.Group();
    const m = mat(it.color, { transparent: true });
    const fade: THREE.MeshStandardMaterial[] = [m];
    itemMats.push(fade);
    let top: number;
    if (it.shape === 'box') {
      const b = box(it.size[0], it.size[1], it.size[2], m);
      g.add(b);
      top = it.size[1] / 2;
      if (it.id === 'cam') {
        const mount = new THREE.CylinderGeometry(0.34, 0.34, 0.3, 20);
        disposables.push(mount);
        const mm = new THREE.Mesh(mount, mat('#14181B', { transparent: true }));
        fade.push(mm.material as THREE.MeshStandardMaterial);
        mm.rotation.x = Math.PI / 2; mm.position.set(0.15, 0, it.size[2] / 2 + 0.1);
        mm.castShadow = true;
        g.add(mm);
      }
    } else {
      const cg = new THREE.CylinderGeometry(it.size[0], it.size[0], it.size[1], 24);
      disposables.push(cg);
      const c = new THREE.Mesh(cg, m);
      c.castShadow = true; c.receiveShadow = true;
      g.add(c);
      top = it.size[1] / 2;
    }
    const lm = new THREE.MeshBasicMaterial({ map: canvasTexture(c => drawLabel(c, it.tag)), transparent: true, side: THREE.DoubleSide });
    disposables.push(lm);
    const lab = new THREE.Mesh(labelPlane, lm);
    lab.rotation.x = -Math.PI / 2;
    lab.position.set(0, top + 0.012, 0);
    lab.scale.setScalar(it.shape === 'cylinder' ? 0.55 : it.size[0] < 0.6 ? 0.5 : 0.75);
    g.add(lab);
    labels.push({ mesh: lab, mat: lm, top, text: it.tag });
    caseGroup.add(g);
    itemGroups.push(g);
  });

  // Kiosk tablet
  const tabletGroup = new THREE.Group();
  const tabTex = canvasTexture(drawTablet);
  disposables.push(tabTex);
  const tabBody = box(3.2, 2.1, 0.12, mat('#0B0D0F'));
  const screenMat = new THREE.MeshBasicMaterial({ map: tabTex });
  disposables.push(screenMat);
  const screenGeo = new THREE.PlaneGeometry(3.0, 1.95);
  disposables.push(screenGeo);
  const screen = new THREE.Mesh(screenGeo, screenMat);
  screen.position.z = 0.07;
  tabletGroup.add(tabBody, screen);
  tabletGroup.position.set(4.9, 3.5, 0.2);
  tabletGroup.rotation.y = -0.45;
  scene.add(tabletGroup);

  const sphere = { az: 0, el: 0, dist: 12, tx: 0, ty: 1, tz: 0, shift: 0 };
  let viewW = 1, viewH = 1, distMul = 1;
  let inited = false;

  function update(pose: Pose) {
    caseGroup.position.x = pose.caseX;
    foamGroup.position.y = pose.foamLift;
    lidPivot.rotation.x = -pose.lidAngle;
    dashes.position.x = (-pose.caseX * 0.55) % 3;
    dashes.visible = pose.chapter >= 5;

    ITEMS.forEach((it, i) => {
      const ip = pose.items[i];
      // item poses already include caseX; the group is a child of caseGroup, so remove it again
      itemGroups[i].position.set(ip.position[0] - pose.caseX, ip.position[1], ip.position[2]);
      itemGroups[i].rotation.set(ip.rotation[0], ip.rotation[1], ip.rotation[2]);
      itemGroups[i].visible = ip.visible > 0.01;
      itemMats[i].forEach(mm => { mm.opacity = ip.visible; });
      const l = labels[i];
      l.mesh.visible = ip.label > 0.01;
      l.mat.opacity = Math.min(1, ip.label * 1.4);
      l.mesh.position.y = l.top + 0.012 + (1 - ip.label) * 0.9;
    });

    const counted = pose.slotCounted;
    slotMats.forEach(m => m.color.set(HAZARD).lerp(new THREE.Color(OK), counted));

    tabletGroup.visible = pose.tablet > 0.01;
    tabletGroup.scale.setScalar(0.6 + 0.4 * pose.tablet);
    tabletGroup.position.y = 3.5 - (1 - pose.tablet) * 1.2;

    const c = pose.camera;
    if (!inited) { sphere.az = c.azimuth; sphere.el = c.elevation; sphere.dist = c.distance; [sphere.tx, sphere.ty, sphere.tz] = c.target; sphere.shift = c.shift; inited = true; }
    const k = 0.14; // damping
    sphere.az += (c.azimuth - sphere.az) * k;
    sphere.el += (c.elevation - sphere.el) * k;
    sphere.dist += (c.distance - sphere.dist) * k;
    sphere.tx += (c.target[0] - sphere.tx) * k;
    sphere.ty += (c.target[1] - sphere.ty) * k;
    sphere.tz += (c.target[2] - sphere.tz) * k;
    sphere.shift += (c.shift - sphere.shift) * k;
    // Put the case opposite the text card: sideways on wide screens, upward on tall ones (cards sit at the bottom there).
    if (camera.aspect >= 0.9) camera.setViewOffset(viewW, viewH, sphere.shift * viewW * 0.11, 0, viewW, viewH);
    else camera.setViewOffset(viewW, viewH, 0, viewH * 0.2, viewW, viewH);
    const dist = sphere.dist * distMul;
    camera.position.set(
      sphere.tx + Math.sin(sphere.az) * Math.cos(sphere.el) * dist,
      sphere.ty + Math.sin(sphere.el) * dist,
      sphere.tz + Math.cos(sphere.az) * Math.cos(sphere.el) * dist,
    );
    camera.lookAt(sphere.tx, sphere.ty, sphere.tz);
  }

  return {
    update,
    render: () => renderer.render(scene, camera),
    resize(width, height) {
      renderer.setSize(width, height, false);
      viewW = width; viewH = Math.max(1, height);
      camera.aspect = width / Math.max(1, height);
      // keep the case in frame on tall/narrow screens
      camera.fov = camera.aspect < 0.8 ? 46 : camera.aspect < 1.2 ? 40 : 34;
      distMul = camera.aspect < 0.6 ? 1.75 : camera.aspect < 0.9 ? 1.45 : camera.aspect < 1.2 ? 1.15 : 1;
      camera.updateProjectionMatrix();
    },
    refreshTextures() {
      labels.forEach(l => {
        const tex = l.mat.map as THREE.CanvasTexture;
        drawLabel(tex.image as HTMLCanvasElement, l.text);
        tex.needsUpdate = true;
      });
      drawTablet(tabTex.image as HTMLCanvasElement);
      tabTex.needsUpdate = true;
    },
    dispose() {
      disposables.forEach(d => d.dispose());
      labels.forEach(l => l.mat.map?.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
