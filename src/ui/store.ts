import { openDB, type IDBPDatabase } from 'idb';
import type { Vec } from '../core/geometry';
import type { Project } from '../core/types';
import { History } from '../model/history';
import { createProject, deserializeProject, newId, serializeProject } from '../model/project';
import type { Lang } from '../i18n/messages';


/* ---------- the version ring ----------
 * The last few saves of a project, kept beside it in IndexedDB so a project that has been damaged (a bad drag, a
 * wrong import) can be rolled back one step without a file on the phone. The pure part lives here, at the top of the
 * store it belongs to, so it can be tested without a browser.
 */
export interface VersionRow {
  key: string;
  projectId: string;
  ts: number;
  json: string;
}

/** How many versions of one project are kept. Five is a step back, not an archive. */
export const KEEP_VERSIONS = 5;

/**
 * Which rows are too old to keep. Newest `keep` stay; everything older goes, so the store cannot grow without
 * bound. Ties on `ts` fall back to the key, so the answer never depends on the order the rows arrived in.
 */
export function staleVersions(rows: VersionRow[], keep = KEEP_VERSIONS): string[] {
  const sorted = [...rows].sort((a, b) => b.ts - a.ts || a.key.localeCompare(b.key));
  return sorted.slice(Math.max(0, keep)).map((r) => r.key);
}

const pad = (n: number): string => String(n).padStart(2, '0');

/** Local date and time as `YYYY-MM-DD-HHMM`, in the phone's own clock, never UTC. */
export function backupStamp(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

/** The backup file name: the project, then the moment it was taken, so two backups never overwrite each other. */
export function backupFileName(name: string, d: Date = new Date()): string {
  const base = name.trim() || 'مطبخ';
  return `${base}-نسخة-${backupStamp(d)}.kcad.json`;
}

export type Tab = 'room' | 'units' | 'elev' | 'materials' | '3d' | 'export';

export interface UiState {
  tab: Tab;
  /** Wall the unit catalogue adds to. Kept here so the heading, the highlight and the next unit cannot drift apart. */
  wall: number;
  lang: Lang;
  selUnit: string | null;
  selOpening: string | null;
  message: string;
  sheet: null | 'projects' | 'issues';
  /** The tape: on/off, and the two points it has taken so far (view state, never part of the document). */
  measure: { on: boolean; a: Vec | null; b: Vec | null };
}

export interface ProjectMeta { id: string; name: string; updated: number }

type Cmd = (p: Project) => Project;

/** One store: History<Project> is the document; everything else here is view state that never enters it. */
export class Store {
  history: History<Project>;
  draft: Project | null = null;
  ui: UiState = { tab: 'room', wall: 0, lang: 'ar', selUnit: null, selOpening: null, message: '', sheet: null, measure: { on: false, a: null, b: null } };
  projects: ProjectMeta[] = [];
  saveState: 'idle' | 'saving' | 'saved' | 'error' = 'idle';
  version = 0;
  private listeners = new Set<() => void>();
  private db: IDBPDatabase | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(initial: Project) {
    this.history = new History(initial);
  }

  get project(): Project {
    return this.draft ?? this.history.present;
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getVersion = (): number => this.version;
  private emit(): void {
    this.version++;
    this.listeners.forEach((l) => l());
  }

  /** Every document edit goes through here as a pure command. */
  apply(cmd: Cmd): boolean {
    try {
      this.history.apply(cmd);
      this.draft = null;
      this.ui.message = '';
      this.scheduleSave();
      this.emit();
      return true;
    } catch (e) {
      this.ui.message = e instanceof Error ? e.message : String(e);
      this.emit();
      return false;
    }
  }
  /** Live preview while dragging; nothing is recorded until apply(). */
  setDraft(cmd: Cmd | null): void {
    try {
      this.draft = cmd ? cmd(this.history.present) : null;
    } catch {
      this.draft = null;
    }
    this.emit();
  }
  undo(): void { this.history.undo(); this.draft = null; this.scheduleSave(); this.emit(); }
  redo(): void { this.history.redo(); this.draft = null; this.scheduleSave(); this.emit(); }

  setUi(patch: Partial<UiState>): void {
    this.ui = { ...this.ui, ...patch };
    this.emit();
  }

  /* ---------- storage (IndexedDB) ---------- */
  async init(): Promise<void> {
    try {
      this.db = await openDB('kcad', 2, {
        upgrade(db) {
          if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
          // The local version ring. A project that has been damaged can be rolled back one step without a file.
          if (!db.objectStoreNames.contains('versions')) db.createObjectStore('versions', { keyPath: 'key' });
        },
      });
      try { await navigator.storage?.persist?.(); } catch { /* not supported */ }
      const all = (await this.db.getAll('projects')) as Array<{ id: string; json: string; updated: number }>;
      const cur = (await this.db.get('meta', 'current')) as string | undefined;
      this.projects = all.map((r) => ({ id: r.id, name: this.nameOf(r.json), updated: r.updated }));
      const hit = all.find((r) => r.id === cur) ?? all.sort((a, b) => b.updated - a.updated)[0];
      if (hit) this.history = new History(deserializeProject(hit.json));
      const lang = (await this.db.get('meta', 'lang')) as Lang | undefined;
      if (lang) this.ui.lang = lang;
      await this.saveNow();
    } catch (e) {
      this.saveState = 'error';
      this.ui.message = 'IndexedDB: ' + (e instanceof Error ? e.message : String(e));
    }
    this.emit();
  }
  private nameOf(json: string): string {
    try { return (JSON.parse(json) as { name?: string }).name ?? ''; } catch { return ''; }
  }
  private scheduleSave(): void {
    this.saveState = 'saving';
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.saveNow(), 400);
  }
  async saveNow(): Promise<void> {
    if (!this.db) return;
    const p = this.history.present;
    try {
      const updated = Date.now();
      const json = serializeProject(p);
      await this.db.put('projects', { id: p.id, json, updated });
      await this.db.put('meta', p.id, 'current');
      await this.pushVersion(p.id, json, updated);
      const i = this.projects.findIndex((m) => m.id === p.id);
      const meta = { id: p.id, name: p.name, updated };
      if (i >= 0) this.projects[i] = meta; else this.projects.push(meta);
      this.saveState = 'saved';
    } catch (e) {
      this.saveState = 'error';
      this.ui.message = 'Save failed: ' + (e instanceof Error ? e.message : String(e));
    }
    this.emit();
  }
  /**
   * Keep the last few saves of this project. Called from saveNow, so the ring follows the work with no button to
   * press; a save that changed nothing is not a version, which is what keeps five saves worth having.
   */
  private async pushVersion(projectId: string, json: string, ts: number): Promise<void> {
    if (!this.db) return;
    try {
      const all = (await this.db.getAll('versions')) as VersionRow[];
      const mine = all.filter((r) => r.projectId === projectId).sort((a, b) => b.ts - a.ts);
      if (mine[0]?.json === json) return;
      const row: VersionRow = { key: `${projectId}:${ts}`, projectId, ts, json };
      await this.db.put('versions', row);
      for (const key of staleVersions([...mine, row], KEEP_VERSIONS)) await this.db.delete('versions', key);
    } catch { /* a version ring that cannot be written must not stop the save */ }
  }

  /** The versions kept for the open project, newest first. */
  async versions(): Promise<VersionRow[]> {
    if (!this.db) return [];
    const id = this.history.present.id;
    const all = (await this.db.getAll('versions')) as VersionRow[];
    return all.filter((r) => r.projectId === id).sort((a, b) => b.ts - a.ts);
  }

  /** Roll the open project back to one of its kept versions. */
  async restoreVersion(key: string): Promise<void> {
    const row = (await this.db?.get('versions', key)) as VersionRow | undefined;
    if (row) await this.openProject(deserializeProject(row.json));
  }

  /** What the app is using on the device, in bytes, for the storage line in the export tab. */
  async storageBytes(): Promise<number | null> {
    try {
      const est = await navigator.storage?.estimate?.();
      return typeof est?.usage === 'number' ? est.usage : null;
    } catch { return null; }
  }

  async setLang(lang: Lang): Promise<void> {
    this.ui.lang = lang;
    await this.db?.put('meta', lang, 'lang');
    this.emit();
  }

  /** Open any project (user file, new, sample) through one path: save the outgoing one, switch, save. */
  async openProject(p: Project): Promise<void> {
    await this.saveNow();
    this.history = new History(p);
    this.draft = null;
    this.ui = { ...this.ui, selUnit: null, selOpening: null, message: '', sheet: null };
    await this.saveNow();
  }
  async openById(id: string): Promise<void> {
    const r = (await this.db?.get('projects', id)) as { json: string } | undefined;
    if (r) await this.openProject(deserializeProject(r.json));
  }
  /** A brand-new project: empty room, no units, and a name that is not already in the list. */
  async newBlank(name: string): Promise<void> {
    const base = name.trim() || 'مطبخ';
    let unique = base;
    for (let i = 2; this.projects.some((m) => m.name === unique); i++) unique = `${base} ${i}`;
    await this.openProject(createProject({ name: unique, width: 4100, length: 3600 }));
  }
  async duplicate(): Promise<void> {
    const p = this.history.present;
    await this.openProject({ ...p, id: newId('prj'), name: p.name + ' (copy)' });
  }
  async remove(id: string): Promise<void> {
    await this.db?.delete('projects', id);
    this.projects = this.projects.filter((m) => m.id !== id);
    if (id === this.history.present.id) {
      const next = this.projects[0];
      if (next) await this.openById(next.id); else await this.newBlank('مطبخ');
    }
    this.emit();
  }
  async importText(text: string): Promise<void> {
    const p = deserializeProject(text);
    await this.openProject({ ...p, id: this.projects.some((m) => m.id === p.id) ? newId('prj') : p.id });
  }
}
