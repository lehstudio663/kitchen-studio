import { openDB, type IDBPDatabase } from 'idb';
import type { Vec } from '../core/geometry';
import type { Project } from '../core/types';
import { History } from '../model/history';
import { createProject, deserializeProject, newId, serializeProject } from '../model/project';
import type { Lang } from '../i18n/messages';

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
      this.db = await openDB('kcad', 1, {
        upgrade(db) {
          db.createObjectStore('projects', { keyPath: 'id' });
          db.createObjectStore('meta');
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
      await this.db.put('projects', { id: p.id, json: serializeProject(p), updated });
      await this.db.put('meta', p.id, 'current');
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
      if (next) await this.openById(next.id); else await this.newBlank('Kitchen');
    }
    this.emit();
  }
  async importText(text: string): Promise<void> {
    const p = deserializeProject(text);
    await this.openProject({ ...p, id: this.projects.some((m) => m.id === p.id) ? newId('prj') : p.id });
  }
}
