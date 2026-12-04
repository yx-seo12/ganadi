import * as THREE from 'three';

/** Procedurally generated canvas textures – no external files are required. */

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;

let maxAniso = 4;
export function setMaxAnisotropy(v: number): void { maxAniso = v; }

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvasTex(w: number, h: number, draw: Draw, repeat = 1, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = maxAniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function grime(g: CanvasRenderingContext2D, w: number, h: number, seed: number, amount = 60, dark = 0.18): void {
  const r = rng(seed);
  for (let i = 0; i < amount; i++) {
    const x = r() * w, y = r() * h, rad = 4 + r() * w * 0.12;
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, `rgba(30,22,15,${dark * r()})`);
    grad.addColorStop(1, 'rgba(30,22,15,0)');
    g.fillStyle = grad;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // speckles
  for (let i = 0; i < amount * 8; i++) {
    g.fillStyle = `rgba(0,0,0,${r() * 0.12})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
}

const cache = new Map<string, THREE.Texture>();
function cached(key: string, make: () => THREE.Texture): THREE.Texture {
  let t = cache.get(key);
  if (!t) { t = make(); cache.set(key, t); }
  return t;
}

export const Tex = {
  foamMat(colors: string[], seed = 1): THREE.Texture {
    return cached('foam' + colors.join() + seed, () => canvasTex(256, 256, (g, w, h) => {
      const n = 2, s = w / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        g.fillStyle = colors[(i + j * 3) % colors.length];
        g.fillRect(i * s, j * s, s, s);
        // puzzle teeth
        g.fillStyle = colors[(i + j * 3 + 1) % colors.length];
        for (let k = 1; k < 4; k++) {
          g.fillRect(i * s + k * s / 4 - 6, j * s - 4, 12, 8);
          g.fillRect(i * s - 4, j * s + k * s / 4 - 6, 8, 12);
        }
      }
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2;
      for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, h); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); }
      grime(g, w, h, seed, 30, 0.35);
    }));
  },
  tiles(a = '#d8d2c4', b = '#a9a294', seed = 2): THREE.Texture {
    return cached('tiles' + a + b + seed, () => canvasTex(256, 256, (g, w, h) => {
      const n = 4, s = w / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        g.fillStyle = (i + j) % 2 ? a : b; g.fillRect(i * s, j * s, s, s);
      }
      g.strokeStyle = 'rgba(40,40,40,0.5)'; g.lineWidth = 2;
      for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, h); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); }
      grime(g, w, h, seed, 40, 0.3);
      const r = rng(seed + 9);
      g.strokeStyle = 'rgba(20,20,20,0.5)'; g.lineWidth = 1;
      for (let k = 0; k < 6; k++) { // cracks
        let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y);
        for (let q = 0; q < 6; q++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 40; g.lineTo(x, y); }
        g.stroke();
      }
    }));
  },
  wallpaper(base: string, accent: string, motif: 'stars' | 'clouds' | 'balloons' | 'stripes', seed = 3): THREE.Texture {
    return cached('wp' + base + accent + motif + seed, () => canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      const r = rng(seed);
      g.fillStyle = accent;
      if (motif === 'stripes') {
        for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 28, h);
      } else {
        for (let i = 0; i < 14; i++) {
          const x = r() * w, y = r() * h, s = 14 + r() * 26;
          g.save(); g.translate(x, y); g.rotate(r() * 6);
          if (motif === 'stars') {
            g.beginPath();
            for (let k = 0; k < 10; k++) {
              const rad = k % 2 ? s * 0.45 : s;
              g.lineTo(Math.cos(k * Math.PI / 5) * rad, Math.sin(k * Math.PI / 5) * rad);
            }
            g.closePath(); g.fill();
          } else if (motif === 'clouds') {
            for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(k * s * 0.5, (k % 2) * -s * 0.3, s * 0.45, 0, 7); g.fill(); }
          } else {
            g.beginPath(); g.ellipse(0, 0, s * 0.6, s * 0.75, 0, 0, 7); g.fill();
            g.strokeStyle = accent; g.beginPath(); g.moveTo(0, s * 0.75); g.lineTo(3, s * 2); g.stroke();
          }
          g.restore();
        }
      }
      // wainscot band
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, h * 0.78, w, h * 0.22);
      // water stains dripping from top
      for (let i = 0; i < 8; i++) {
        const x = r() * w, len = h * (0.2 + r() * 0.6), ww = 10 + r() * 40;
        const grad = g.createLinearGradient(0, 0, 0, len);
        grad.addColorStop(0, 'rgba(60,40,20,0.45)'); grad.addColorStop(1, 'rgba(60,40,20,0)');
        g.fillStyle = grad; g.fillRect(x, 0, ww, len);
      }
      grime(g, w, h, seed, 50, 0.28);
      // peeling patches
      for (let i = 0; i < 5; i++) {
        g.fillStyle = 'rgba(120,110,95,0.8)';
        g.beginPath(); const x = r() * w, y = r() * h;
        g.moveTo(x, y); for (let k = 0; k < 7; k++) g.lineTo(x + (r() - 0.3) * 40, y + (r() - 0.3) * 40);
        g.fill();
      }
    }));
  },
  concrete(seed = 4, tone = 92): THREE.Texture {
    return cached('conc' + seed + tone, () => canvasTex(256, 256, (g, w, h) => {
      const r = rng(seed);
      g.fillStyle = `rgb(${tone},${tone},${tone - 4})`; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 4000; i++) {
        const v = tone + (r() - 0.5) * 40;
        g.fillStyle = `rgba(${v},${v},${v - 5},0.5)`;
        g.fillRect(r() * w, r() * h, 2, 2);
      }
      grime(g, w, h, seed, 50, 0.4);
    }));
  },
  wood(seed = 5, base = '#8a5a35'): THREE.Texture {
    return cached('wood' + seed + base, () => canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      const r = rng(seed);
      for (let y = 0; y < h; y += 2) {
        g.fillStyle = `rgba(40,20,5,${0.08 + 0.12 * Math.abs(Math.sin(y * 0.07 + r()))})`;
        g.fillRect(0, y, w, 1);
      }
      for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(30,15,5,0.4)'; g.fillRect(0, (i + 1) * h / 4, w, 2); }
      grime(g, w, h, seed, 20, 0.3);
    }));
  },
  metal(seed = 6, base = '#6f7478'): THREE.Texture {
    return cached('metal' + seed + base, () => canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      const r = rng(seed);
      for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,255,255,${r() * 0.05})`; g.fillRect(0, r() * h, w, 1); }
      for (let i = 0; i < 40; i++) { // rust
        const x = r() * w, y = r() * h, rad = 5 + r() * 30;
        const grad = g.createRadialGradient(x, y, 0, x, y, rad);
        grad.addColorStop(0, 'rgba(110,50,20,0.5)'); grad.addColorStop(1, 'rgba(110,50,20,0)');
        g.fillStyle = grad; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    }));
  },
  carpet(seed = 7): THREE.Texture {
    return cached('carpet' + seed, () => canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#5a2340'; g.fillRect(0, 0, w, h);
      const r = rng(seed);
      const cols = ['#e6c84f', '#4fb3c9', '#e86a7a', '#8bd06a'];
      for (let i = 0; i < 40; i++) {
        g.fillStyle = cols[i % 4];
        const x = r() * w, y = r() * h;
        g.beginPath(); g.arc(x, y, 3 + r() * 6, 0, 7); g.fill();
      }
      for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.15})`; g.fillRect(r() * w, r() * h, 1, 1); }
      grime(g, w, h, seed, 30, 0.4);
    }));
  },
  shutter(): THREE.Texture {
    return cached('shutter', () => canvasTex(128, 256, (g, w, h) => {
      g.fillStyle = '#7d8286'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) {
        const grad = g.createLinearGradient(0, y, 0, y + 16);
        grad.addColorStop(0, '#9aa0a4'); grad.addColorStop(0.5, '#6c7175'); grad.addColorStop(1, '#4a4e51');
        g.fillStyle = grad; g.fillRect(0, y, w, 16);
      }
      grime(g, w, h, 33, 30, 0.4);
    }));
  },
  net(): THREE.Texture {
    return cached('net', () => {
      const t = canvasTex(128, 128, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        g.strokeStyle = '#e7e2d0'; g.lineWidth = 5;
        g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke();
        g.strokeRect(0, 0, w, h);
      });
      return t;
    });
  },
  /** Big text sign texture */
  sign(lines: string[], opts: { bg?: string; fg?: string; w?: number; h?: number; font?: number; border?: string; stain?: boolean } = {}): THREE.CanvasTexture {
    const W = opts.w ?? 512, H = opts.h ?? 256;
    return canvasTex(W, H, (g, w, h) => {
      g.fillStyle = opts.bg ?? '#f5efe0'; g.fillRect(0, 0, w, h);
      if (opts.border) { g.strokeStyle = opts.border; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14); }
      g.fillStyle = opts.fg ?? '#222';
      const fs = opts.font ?? 44;
      g.font = `bold ${fs}px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Nanum Gothic",sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const total = lines.length * fs * 1.25;
      lines.forEach((ln, i) => g.fillText(ln, w / 2, h / 2 - total / 2 + fs * 0.62 + i * fs * 1.25));
      if (opts.stain !== false) grime(g, w, h, lines.join().length, 25, 0.35);
    }, 1);
  },
  /** cheerful-turned-creepy mural */
  mural(seed = 11): THREE.CanvasTexture {
    return canvasTex(1024, 512, (g, w, h) => {
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#7fd0e8'); sky.addColorStop(1, '#bfe9d6');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      g.fillStyle = '#7ccf6a';
      g.beginPath(); g.moveTo(0, h * 0.75);
      for (let x = 0; x <= w; x += 32) g.lineTo(x, h * 0.72 + Math.sin(x * 0.01) * 30);
      g.lineTo(w, h); g.lineTo(0, h); g.fill();
      // sun with scratched eyes
      g.fillStyle = '#ffd34e'; g.beginPath(); g.arc(w * 0.12, h * 0.22, 70, 0, 7); g.fill();
      g.strokeStyle = '#ffd34e'; g.lineWidth = 10;
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.beginPath(); g.moveTo(w * 0.12 + Math.cos(a) * 85, h * 0.22 + Math.sin(a) * 85); g.lineTo(w * 0.12 + Math.cos(a) * 115, h * 0.22 + Math.sin(a) * 115); g.stroke(); }
      g.strokeStyle = '#300'; g.lineWidth = 5;
      for (let k = 0; k < 2; k++) for (let i = 0; i < 6; i++) { const x = w * 0.12 + (k ? 22 : -22); g.beginPath(); g.moveTo(x - 12 + Math.random() * 6, h * 0.2 - 12); g.lineTo(x + 12, h * 0.2 + 12 + Math.random() * 4); g.stroke(); }
      g.beginPath(); g.arc(w * 0.12, h * 0.25, 30, 0.2, Math.PI - 0.2); g.stroke();
      // animals (rabbit + bear) holding hands
      const animal = (x: number, col: string, ears: 'rabbit' | 'bear') => {
        g.fillStyle = col;
        if (ears === 'rabbit') { g.beginPath(); g.ellipse(x - 25, h * 0.4, 14, 50, -0.2, 0, 7); g.ellipse(x + 25, h * 0.4, 14, 50, 0.2, 0, 7); g.fill(); }
        else { g.beginPath(); g.arc(x - 38, h * 0.47, 20, 0, 7); g.arc(x + 38, h * 0.47, 20, 0, 7); g.fill(); }
        g.beginPath(); g.arc(x, h * 0.53, 55, 0, 7); g.fill();
        g.beginPath(); g.ellipse(x, h * 0.75, 50, 70, 0, 0, 7); g.fill();
        g.fillStyle = '#111'; g.beginPath(); g.arc(x - 20, h * 0.51, 8, 0, 7); g.arc(x + 20, h * 0.51, 8, 0, 7); g.fill();
        g.strokeStyle = '#111'; g.lineWidth = 4; g.beginPath(); g.arc(x, h * 0.55, 22, 0.1, Math.PI - 0.1); g.stroke();
      };
      animal(w * 0.42, '#f4b6c8', 'rabbit');
      animal(w * 0.62, '#c69062', 'bear');
      animal(w * 0.82, '#f4b6c8', 'rabbit');
      // child scribbles in red
      g.strokeStyle = 'rgba(150,10,10,0.85)'; g.lineWidth = 6;
      g.font = 'bold 54px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
      g.fillStyle = 'rgba(140,10,10,0.85)';
      g.fillText('같이 놀자', w * 0.3, h * 0.92);
      const r = rng(seed);
      for (let i = 0; i < 6; i++) { g.beginPath(); let x = w * 0.5 + r() * w * 0.4, y = h * 0.3; g.moveTo(x, y); for (let k = 0; k < 10; k++) { x += (r() - 0.5) * 40; y += r() * 20; g.lineTo(x, y); } g.stroke(); }
      grime(g, w, h, seed, 120, 0.5);
    }, 1);
  },
  /** stars on a dark sky for the jungle gym ceiling */
  nightSky(): THREE.Texture {
    return cached('night', () => canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#121a33'; g.fillRect(0, 0, w, h);
      const r = rng(77);
      for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,240,180,${0.3 + r() * 0.7})`; g.beginPath(); g.arc(r() * w, r() * h, 0.5 + r() * 2, 0, 7); g.fill(); }
      grime(g, w, h, 4, 30, 0.4);
    }));
  },
  /** soft radial glow for sprites */
  glow(): THREE.Texture {
    return cached('glow', () => canvasTex(64, 64, (g, w, h) => {
      const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.25, 'rgba(255,255,255,0.6)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
    }));
  },
  fur(base: string, seed = 21): THREE.Texture {
    return cached('fur' + base + seed, () => canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      const r = rng(seed);
      for (let i = 0; i < 2500; i++) {
        g.strokeStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.12})`;
        const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y + 4); g.stroke();
      }
      grime(g, w, h, seed, 25, 0.55);
    }));
  },
  fabric(base: string, seed = 31): THREE.Texture {
    return cached('fab' + base + seed, () => canvasTex(128, 128, (g, w, h) => {
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 2) { g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(0, y, w, 1); }
      for (let x = 0; x < w; x += 2) { g.fillStyle = 'rgba(255,255,255,0.04)'; g.fillRect(x, 0, 1, h); }
      grime(g, w, h, seed, 12, 0.25);
    }));
  },
};
