import type { InvEntry } from './Inventory';

export interface SaveData {
  version: 1;
  stage: number;
  flags: string[];
  inventory: InvEntry[];
  battery: number;
  playTime: number;
  savedAt: number;
}

export interface Settings {
  master: number;
  sfx: number;
  music: number;
  sensitivity: number;
  quality: 'low' | 'medium' | 'high';
  brightness: number;
}

const SAVE_KEY = 'kidscafe_save_v1';
const SETTINGS_KEY = 'kidscafe_settings_v1';
const ENDINGS_KEY = 'kidscafe_endings_v1';

function safeGet(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function safeSet(key: string, v: string): void {
  try { localStorage.setItem(key, v); } catch { /* storage unavailable */ }
}

export const SaveManager = {
  hasSave(): boolean { return this.load() !== null; },
  load(): SaveData | null {
    const raw = safeGet(SAVE_KEY);
    if (!raw) return null;
    try {
      const d = JSON.parse(raw) as SaveData;
      if (d.version !== 1 || typeof d.stage !== 'number') return null;
      return d;
    } catch { return null; }
  },
  save(d: SaveData): void { safeSet(SAVE_KEY, JSON.stringify(d)); },
  clear(): void { try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ } },

  defaultSettings(): Settings {
    const mobile = matchMedia('(pointer: coarse)').matches;
    return { master: 0.8, sfx: 0.9, music: 0.7, sensitivity: 1, quality: mobile ? 'low' : 'medium', brightness: 1 };
  },
  loadSettings(): Settings {
    const def = this.defaultSettings();
    const raw = safeGet(SETTINGS_KEY);
    if (!raw) return def;
    try { return { ...def, ...JSON.parse(raw) }; } catch { return def; }
  },
  saveSettings(s: Settings): void { safeSet(SETTINGS_KEY, JSON.stringify(s)); },

  endings(): string[] {
    try { return JSON.parse(safeGet(ENDINGS_KEY) ?? '[]'); } catch { return []; }
  },
  addEnding(e: string): void {
    const list = this.endings();
    if (!list.includes(e)) { list.push(e); safeSet(ENDINGS_KEY, JSON.stringify(list)); }
  },
};
