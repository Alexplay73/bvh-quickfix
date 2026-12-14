import { create } from 'zustand';
import type { BVHDoc, Result } from '../core/types';
import { cloneDoc, parseBVH, serializeBVH } from '../core/bvhDoc';
import { DEFAULT_GLOBALS, parseGlobals, type Globals } from '../core/globals';

interface DocState {
  doc: BVHDoc | null;
  path: string | null;
  selectedNode: number | null;
  frame: number;
  playing: boolean;
  dirty: boolean;
  lastReport: string[];
  /** Single-step undo: the whole document as it was before the last op. */
  undoDoc: BVHDoc | null;
  /** Dirty flag as it was before the last op. */
  undoDirty: boolean;
  globals: Globals;

  load: (text: string, path: string | null) => void;
  loadDoc: (doc: BVHDoc, path: string | null) => void;
  apply: (fn: (doc: BVHDoc) => Result) => void;
  undo: () => void;
  save: (path?: string) => Promise<string>;
  text: () => string;
  select: (i: number | null) => void;
  setFrame: (f: number) => void;
  setPlaying: (p: boolean) => void;
  setGlobals: (g: Globals) => void;
}

export const useDocStore = create<DocState>((set, get) => ({
  doc: null,
  path: null,
  selectedNode: null,
  frame: 0,
  playing: false,
  dirty: false,
  lastReport: [],
  undoDoc: null,
  undoDirty: false,
  globals: DEFAULT_GLOBALS,

  load: (text, path) => {
    try {
      get().loadDoc(parseBVH(text), path);
    } catch (e) {
      set({ lastReport: [`Açılamadı: ${(e as Error).message}`], doc: null, path });
    }
  },

  loadDoc: (doc, path) =>
    set({
      doc,
      path,
      frame: 0,
      dirty: false,
      undoDoc: null,
      undoDirty: false,
      selectedNode: doc.nodes[0]?.index ?? null,
      lastReport: doc.warnings,
      globals: parseGlobals(doc.globalsRaw) ?? DEFAULT_GLOBALS,
    }),

  apply: (fn) => {
    const { doc, dirty } = get();
    if (!doc) return;
    if (!doc.editable) {
      set({ lastReport: ['Dosya salt-okunur açıldı, düzenleme kapalı.'] });
      return;
    }
    // Snapshot the *whole* document, not just the frame buffer: ops that change
    // the frame count also rewrite rawRows/lineFrame/dirty and the Frames: line,
    // and a frames-only undo would save NaN rows.
    const before = cloneDoc(doc);
    const res = fn(doc);
    if (res.doc === doc) {
      set({ lastReport: res.report });
      return;
    }
    set({
      doc: res.doc,
      dirty: true,
      undoDoc: before,
      undoDirty: dirty,
      lastReport: res.report,
      frame: Math.min(get().frame, Math.max(0, res.doc.frameCount - 1)),
    });
  },

  undo: () => {
    const { doc, undoDoc, undoDirty } = get();
    if (!doc || !undoDoc) return;
    set({
      doc: cloneDoc(undoDoc),
      undoDoc: null,
      dirty: undoDirty,
      lastReport: ['Geri alındı.'],
      frame: 0,
      selectedNode: undoDoc.nodes[Math.min(get().selectedNode ?? 0, undoDoc.nodes.length - 1)]?.index ?? null,
    });
  },

  text: () => {
    const doc = get().doc;
    return doc ? serializeBVH(doc) : '';
  },

  save: async (path) => {
    const target = path ?? get().path;
    if (!target) throw new Error('Kayıt yolu yok');
    const { writeBvh } = await import('../platform/fileIo');
    await writeBvh(target, get().text());
    set({ path: target, dirty: false, lastReport: [`Kaydedildi: ${target}`] });
    return target;
  },

  select: (i) => set({ selectedNode: i }),
  setFrame: (f) => {
    const { doc } = get();
    set({ frame: doc ? Math.max(0, Math.min(f, doc.frameCount - 1)) : 0 });
  },
  setPlaying: (p) => set({ playing: p }),
  setGlobals: (g) => set({ globals: g }),
}));
