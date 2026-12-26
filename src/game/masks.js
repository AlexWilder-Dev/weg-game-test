// Folk masks painted into an atlas. Red channel: ink. Green: vermilion. Blue: gold.
// Alpha: silhouette. The shader decides what paper and ink mean tonight.
import * as THREE from 'three';
import { TAU } from '../core/util.js';

export const MASK = { blot: 0, fox: 1, oni: 2, daruma: 3, eel: 4, eye: 5, noh: 6, seal: 7 };
const C = 256, INK = 'rgb(255,0,0)', RED = 'rgb(0,255,0)', GOLD = 'rgb(0,0,255)', BASE = 'rgb(0,0,0)';

export function maskAtlas() {
  const cv = document.createElement('canvas'); cv.width = C * 4; cv.height = C * 2;
  const x = cv.getContext('2d');
  const cell = (i, fn) => { x.save(); x.beginPath(); x.rect((i % 4) * C, (i >> 2) * C, C, C); x.clip(); x.translate((i % 4) * C + C / 2, (i >> 2) * C + C / 2); x.lineCap = x.lineJoin = 'round'; fn(); x.restore(); };
  const both = (fn) => { fn(); x.save(); x.scale(-1, 1); fn(); x.restore(); };
  const shape = (pts, fill = BASE, close = true) => { x.fillStyle = fill; x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) { const p = pts[i]; p.length === 4 ? x.quadraticCurveTo(...p) : p.length === 6 ? x.bezierCurveTo(...p) : x.lineTo(...p); } if (close) x.closePath(); x.fill(); };
  const line = (pts, w, col) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) { const p = pts[i]; p.length === 4 ? x.quadraticCurveTo(...p) : x.lineTo(...p); } x.stroke(); };
  const oval = (cx, cy, a, b, col, r = 0) => { x.fillStyle = col; x.beginPath(); x.ellipse(cx, cy, a, b, r, 0, TAU); x.fill(); };

  cell(MASK.blot, () => {
    oval(0, 0, 92, 100, BASE);
    both(() => { oval(34, -6, 15, 27, INK, 0.08); oval(38, -14, 4, 7, BASE); oval(58, 34, 13, 7, RED); line([[16, -58], [34, -68, 52, -56]], 7, INK); });
    line([[-9, 50], [0, 57, 9, 50]], 6, INK);
  });
  cell(MASK.fox, () => {
    shape([[0, 112], [46, 78, 74, 22], [98, -16, 92, -58], [96, -96, 86, -118], [56, -98, 34, -66], [0, -78, -34, -66], [-56, -98, -86, -118], [-96, -96, -92, -58], [-98, -16, -74, 22], [-46, 78, 0, 112]]);
    both(() => {
      shape([[80, -100], [84, -76, 74, -56], [58, -72, 50, -66], [62, -88, 80, -100]], RED);
      shape([[20, -8], [44, -34, 76, -32], [66, -4, 20, -8]], INK); line([[18, -4], [46, 4, 72, -18]], 6, RED);
      line([[44, 32], [62, 28, 74, 16]], 5, RED); line([[38, 48], [54, 46, 64, 38]], 5, RED);
      shape([[8, -66], [18, -50, 9, -30], [2, -48, 8, -66]], RED);
    });
    shape([[-11, 74], [0, 68, 11, 74], [6, 88, 0, 90], [-6, 88, -11, 74]], INK); line([[0, 90], [0, 98]], 4, INK);
    line([[-24, 92], [-10, 104, 0, 98], [10, 104, 24, 92]], 4, INK);
  });
  cell(MASK.oni, () => {
    both(() => shape([[38, -72], [54, -112, 40, -126], [82, -116, 76, -58]], GOLD));
    shape([[0, 104], [70, 98, 88, 34], [104, -14, 78, -62], [40, -96, 0, -90], [-40, -96, -78, -62], [-104, -14, -88, 34], [-70, 98, 0, 104]], RED);
    both(() => {
      shape([[10, -22], [40, -62, 86, -52], [74, -36, 50, -30], [28, -22, 10, -22]], INK);
      oval(42, -8, 21, 16, BASE, -0.2); oval(38, -7, 8, 9, INK); line([[20, 12], [44, 18, 66, 0]], 5, INK);
      line([[70, 20], [58, 44, 66, 66]], 6, INK); shape([[34, 40], [40, 86, 26, 74], [18, 52, 22, 42]], BASE);
    });
    shape([[-52, 42], [0, 26, 52, 42], [42, 76, 0, 78], [-42, 76, -52, 42]], INK);
    both(() => { shape([[30, 38], [38, 72], [18, 42]], BASE); shape([[14, 76], [20, 56], [28, 74]], BASE); });
    shape([[-20, 8], [0, -10, 20, 8], [14, 24, 0, 24], [-14, 24, -20, 8]], INK);
  });
  cell(MASK.daruma, () => {
    oval(0, 0, 106, 106, RED);
    shape([[0, 78], [66, 74, 72, 18], [76, -34, 30, -44], [12, -36, 0, -24], [-12, -36, -30, -44], [-76, -34, -72, 18], [-66, 74, 0, 78]], BASE);
    both(() => { oval(36, 2, 24, 24, BASE); line([[36, -22], [62, -20, 60, 2], [58, 27, 36, 26], [12, 26, 12, 2], [12, -22, 36, -22]], 5, INK); oval(36, 2, 9, 9, INK); shape([[6, -22], [34, -56, 84, -34], [94, -14, 82, -12], [50, -38, 6, -22]], INK); shape([[14, 46], [46, 34, 74, 58], [52, 62, 40, 74], [28, 58, 14, 46]], INK); line([[74, 72], [88, 60, 92, 42]], 6, GOLD); });
    line([[-16, 54], [0, 62, 16, 54]], 6, INK); line([[-8, 30], [0, 38, 8, 30]], 5, INK); line([[0, -96], [0, -58]], 7, GOLD); both(() => line([[18, -90], [22, -62]], 6, GOLD));
  });
  cell(MASK.eel, () => {
    shape([[0, 112], [40, 90, 54, 30], [78, -30, 104, -76], [58, -64, 40, -84], [18, -108, 0, -112], [-18, -108, -40, -84], [-58, -64, -104, -76], [-78, -30, -54, 30], [-40, 90, 0, 112]]);
    both(() => { shape([[14, -12], [36, -44, 62, -44], [52, -12, 14, -12]], INK); oval(38, -26, 6, 9, RED, 0.5); line([[10, 60], [22, 48, 34, 52]], 5, INK); line([[24, 20], [36, 12, 46, 14]], 5, RED); line([[20, 36], [32, 28, 42, 30]], 5, RED); });
    line([[0, -104], [0, 34]], 6, RED); oval(0, 78, 8, 5, INK);
  });
  cell(MASK.eye, () => {
    oval(0, 0, 98, 98, BASE); shape([[-86, 0], [-40, -62, 0, -62], [40, -62, 86, 0], [40, 58, 0, 58], [-40, 58, -86, 0]], INK); shape([[-72, 0], [-36, -48, 0, -48], [36, -48, 72, 0], [36, 44, 0, 44], [-36, 44, -72, 0]], BASE);
    oval(0, -2, 37, 37, RED); oval(0, -2, 17, 17, INK); oval(-11, -14, 7, 7, BASE);
    for (let i = 0; i < 9; i++) { const a = -Math.PI * (0.14 + 0.72 * (i / 8)); line([[Math.cos(a) * 72, Math.sin(a) * 66], [Math.cos(a) * 88, Math.sin(a) * 90]], 6, INK); }
  });
  cell(MASK.noh, () => {
    shape([[0, 114], [54, 96, 72, 26], [84, -44, 60, -88], [32, -112, 0, -112], [-32, -112, -60, -88], [-84, -44, -72, 26], [-54, 96, 0, 114]]);
    shape([[0, -70], [22, -96, 60, -88], [32, -114, 0, -114], [-32, -114, -60, -88], [-22, -96, 0, -70]], INK);
    both(() => { line([[16, -16], [36, -26, 56, -14]], 7, INK); oval(35, -15, 9, 6, INK); oval(34, -58, 13, 6, INK); });
    shape([[-22, 58], [-8, 50, 0, 54], [8, 50, 22, 58], [0, 78, -22, 58]], RED); line([[-20, 60], [0, 65, 20, 60]], 4, INK); line([[-6, 28], [0, 33, 6, 28]], 5, INK);
  });
  // The binding seal: a stamped disc with a broken circle struck through.
  cell(MASK.seal, () => {
    oval(0, 0, 112, 112, RED); x.strokeStyle = BASE; x.lineWidth = 9; x.beginPath(); x.arc(0, 0, 95, 0, TAU); x.stroke();
    x.lineWidth = 17; x.beginPath(); x.arc(0, 0, 54, -1.15, 4.2); x.stroke();
    line([[-46, -46], [-6, -14, 44, 46]], 19, BASE); line([[44, -50], [10, 0, -44, 46]], 14, BASE);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; oval(Math.cos(a) * 77, Math.sin(a) * 77, 5, 5, BASE); }
  });
  const t = new THREE.CanvasTexture(cv);
  t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8;
  return t;
}
export const maskCell = (i) => [(i % 4) / 4, (i >> 2) / 2];
