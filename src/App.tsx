import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ask } from '@tauri-apps/plugin-dialog';
import { useDocStore } from './state/useDocStore';
import { BoneTree } from './ui/BoneTree';
import { Inspector } from './ui/Inspector';
import { GlobalsPanel } from './ui/GlobalsPanel';
import { Viewport } from './viewport/Viewport';
import { noOffset } from './core/ops/noOffset';
import { centreFloor } from './core/ops/centreFloor';
import { appendPose } from './core/ops/appendPose';
import { trim } from './core/ops/trim';
import { resample } from './core/ops/resample';
import { loopFix } from './core/ops/loopFix';
import { limitClamp, limitClampPreview } from './core/ops/limitClamp';
import { clampAxis } from './core/ops/clampAxis';
import { sliderDelta } from './core/ops/sliderDelta';
import { frame1NonZero, frame1Zero, injectTPose, removeTPose } from './core/ops/frame1';
import { DEFAULT_GLOBALS, parseGlobals, writeGlobals } from './core/globals';
import { frameRate } from './core/bvhDoc';
import {
  openBvhDialog,
  readBvh,
  saveDialog,
  loadRecents,
  pushRecent,
  startupArg,
  onFileDrop,
  onCloseGuard,
  closeWindow,
} from './platform/fileIo';

export default function App() {
  const st = useDocStore();
  const { doc, selectedNode, frame, dirty, playing, lastReport } = st;
  const [recents, setRecents] = useState<string[]>([]);
  const [trimRange, setTrimRange] = useState<[number, number]>([0, 0]);

  useEffect(() => {
    if (doc) setTrimRange([0, Math.max(0, doc.frameCount - 1)]);
  }, [doc?.frameCount, doc?.nodes.length]);
  const playRef = useRef<number | null>(null);

  useEffect(() => {
    loadRecents().then(setRecents).catch(() => setRecents([]));
    startupArg()
      .then((p) => (p ? openPath(p) : null))
      .catch(() => null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // playback
  useEffect(() => {
    if (!doc || !playing) {
      if (playRef.current) window.clearInterval(playRef.current);
      playRef.current = null;
      return;
    }
    const fps = frameRate(doc);
    playRef.current = window.setInterval(() => {
      const cur = useDocStore.getState().frame;
      useDocStore.getState().setFrame(cur + 1 >= doc.frameCount ? 0 : cur + 1);
    }, Math.max(16, 1000 / Math.min(60, fps)));
    return () => {
      if (playRef.current) window.clearInterval(playRef.current);
    };
  }, [playing, doc]);

  const openPath = useCallback(async (path: string) => {
    const { text } = await readBvh(path);
    useDocStore.getState().load(text, path);
    setRecents(await pushRecent(path).catch(() => []));
  }, []);

  const onOpen = useCallback(async () => {
    const picked = await openBvhDialog();
    if (!picked) return;
    useDocStore.getState().load(picked.text, picked.path);
    setRecents(await pushRecent(picked.path).catch(() => []));
  }, []);

  const onSave = useCallback(async (forceDialog = false) => {
    const cur = useDocStore.getState();
    // Ctrl+S overwrites the file that is already open; only an unnamed document
    // (or an explicit "save as") asks for a path.
    const target = forceDialog || !cur.path ? await saveDialog(cur.path) : cur.path;
    if (!target) return;
    try {
      await cur.save(target);
      setRecents(await pushRecent(target).catch(() => []));
    } catch (e) {
      useDocStore.setState({ lastReport: [`Kaydedilemedi: ${(e as Error)?.message ?? e}`] });
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const meta = e.ctrlKey || e.metaKey;
      if (meta && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void onOpen();
      } else if (meta && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void onSave(!e.shiftKey ? false : true);
      } else if (meta && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        useDocStore.getState().undo();
      } else if (e.key === ' ') {
        e.preventDefault();
        useDocStore.getState().setPlaying(!useDocStore.getState().playing);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onOpen, onSave]);

  // Drag-drop: on Windows the webview swallows HTML5 drop events while Tauri's
  // handler is on, so listen on the native event. The DOM handler stays as a
  // fallback for a plain browser (vite dev without Tauri).
  useEffect(() => {
    let unlisten: (() => void) | null = null;
    onFileDrop((p) => void openPath(p))
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => null);
    const onDomDrop = (e: DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer?.files?.[0] as (File & { path?: string }) | undefined;
      if (file?.path) void openPath(file.path);
    };
    const stop = (e: DragEvent) => e.preventDefault();
    window.addEventListener('dragover', stop);
    window.addEventListener('drop', onDomDrop);
    return () => {
      unlisten?.();
      window.removeEventListener('dragover', stop);
      window.removeEventListener('drop', onDomDrop);
    };
  }, [openPath]);

  // Never throw away unsaved edits on close: the guard asks in-app so the safe
  // answer (Vazgeç) is the one that holds focus.
  useEffect(() => {
    void onCloseGuard(
      () => useDocStore.getState().dirty,
      () => setCloseAsk(true)
    ).catch(() => null);
  }, []);

  const [closeAsk, setCloseAsk] = useState(false);
  const selIdxForPreview = selectedNode ?? 0;
  const limitPreview = useMemo(
    () => (doc ? limitClampPreview(doc, [selIdxForPreview]) : undefined),
    [doc, selIdxForPreview]
  );
  const globalsDirty = useMemo(() => {
    if (!doc) return false;
    const applied = parseGlobals(doc.globalsRaw) ?? DEFAULT_GLOBALS;
    return JSON.stringify(applied) !== JSON.stringify(st.globals);
  }, [doc, st.globals]);

  if (!doc) {
    return (
      <div className="empty">
        <h1>BVH QuickFix</h1>
        <p>Bir BVH dosyası aç veya pencereye sürükle.</p>
        <button onClick={onOpen}>Dosya aç…</button>
        {recents.length > 0 && (
          <div className="recents">
            <div className="muted">Son açılanlar</div>
            {recents.map((r) => (
              <button key={r} className="link" onClick={() => void openPath(r)}>
                {r}
              </button>
            ))}
          </div>
        )}
        {lastReport.length > 0 && <pre className="report">{lastReport.join('\n')}</pre>}
      </div>
    );
  }

  const apply = st.apply;
  const disabled = !doc.editable;
  const selIdx = selectedNode ?? 0;

  return (
    <div className="app">
      <header className="toolbar">
        <button onClick={onOpen} title="Ctrl+O">
          Aç
        </button>
        <button onClick={() => void onSave(false)} title="Ctrl+S">
          Kaydet
        </button>
        <button onClick={() => void onSave(true)}>Farklı kaydet</button>
        <span className="sep" />
        <button disabled={disabled} onClick={() => apply((d) => noOffset(d))} title="Kök offseti temizle">
          NoOffset
        </button>
        <button disabled={disabled} onClick={() => apply((d) => centreFloor(d))} title="Ayakları merkezle ve zemine indir">
          Centre
        </button>
        <button
          disabled={disabled}
          onClick={() => apply((d) => frame1Zero(d, [selIdx]))}
          title="Seçili jointin 1. frame rotasyonlarını 0 yap (SL serbest bırakır)"
        >
          !Zero
        </button>
        <button
          disabled={disabled}
          onClick={() => apply((d) => frame1NonZero(d))}
          title="1. frame'de 0 olan tüm rotasyonları !Zero yap"
        >
          !Zero all
        </button>
        <button disabled={disabled} onClick={() => apply((d) => injectTPose(d))} title="Başa T-pose referans karesi ekle">
          T-Pose
        </button>
        <button disabled={disabled} onClick={() => apply((d) => removeTPose(d))} title="T-pose karesini kaldır">
          -T-Pose
        </button>
        <button disabled={disabled} onClick={() => apply((d) => loopFix(d))} title="Döngü dikişini hizala">
          LoopFix
        </button>
        <button
          disabled={disabled}
          onClick={() => apply((d) => trim(d, trimRange[0], trimRange[1]))}
          title="Aralık dışını sil"
        >
          Trim
        </button>
        <button
          disabled={disabled}
          onClick={() => apply((d) => resample(d, { frameTime: 1 / 30 }))}
          title="Frame Time'ı 30 fps yap"
        >
          30fps
        </button>
        <button disabled={disabled} onClick={() => apply((d) => appendPose(d, 'hold', 10))} title="Sona 10 kare donma ekle">
          +10 kare
        </button>
        <button disabled={disabled} onClick={() => apply((d) => appendPose(d, 'first', 10))} title="Sona ilk pozu ekle">
          +loop
        </button>
        <span className="sep" />
        <button onClick={() => st.undo()} disabled={!st.undoDoc} title="Ctrl+Z">
          Geri al
        </button>
        <span className="spacer" />
        <span className={`dirty ${dirty ? 'on' : ''}`}>{dirty ? '● değişti' : 'kayıtlı'}</span>
      </header>

      <div className="body">
        <BoneTree doc={doc} selected={selectedNode} onSelect={(i) => st.select(i)} />
        <div className="center">
          <Viewport doc={doc} frame={frame} selectedNode={selectedNode} />
          <div className="transport">
            <button onClick={() => st.setPlaying(!playing)}>{playing ? 'Duraklat' : 'Oynat'}</button>
            <input
              type="range"
              min={0}
              max={Math.max(0, doc.frameCount - 1)}
              value={frame}
              onChange={(e) => st.setFrame(Number(e.target.value))}
            />
            <span className="muted">
              {frame + 1}/{doc.frameCount}
            </span>
            <label className="muted small">
              Trim {trimRange[0]}–{trimRange[1]}
              <input
                type="number"
                value={trimRange[0]}
                onChange={(e) => setTrimRange([Number(e.target.value), trimRange[1]])}
              />
              <input
                type="number"
                value={trimRange[1]}
                onChange={(e) => setTrimRange([trimRange[0], Number(e.target.value)])}
              />
            </label>
          </div>
        </div>
        <div className="right">
          <Inspector
            doc={doc}
            nodeIndex={selIdx}
            frame={frame}
            disabled={disabled}
            onDelta={(axis, delta, only) => apply((d) => sliderDelta(d, selIdx, axis, delta, only ? frame : undefined))}
            onClamp={(axis) => apply((d) => clampAxis(d, selIdx, axis))}
            onLimit={async () => {
              const n = limitPreview?.cells ?? 0;
              if (n > 200) {
                const ok = await ask(`${n} hücre değişecek. Devam edilsin mi?`, {
                  title: "Limit'e çek",
                  kind: 'warning',
                  okLabel: 'Uygula',
                  cancelLabel: 'Vazgeç',
                });
                if (!ok) return;
              }
              apply((d) => limitClamp(d, [selIdx]));
            }}
            limitPreview={limitPreview}
          />
          <GlobalsPanel
            globals={st.globals}
            dirty={globalsDirty}
            disabled={disabled}
            onChange={(g) => st.setGlobals(g)}
            onApply={() => apply((d) => writeGlobals(d, st.globals))}
          />
        </div>
      </div>

      <footer className="status">
        <span className="path">{st.path ?? '(kaydedilmedi)'}</span>
        <span className="spacer" />
        {doc.warnings.length > 0 && <span className="warn">{doc.warnings.length} uyarı</span>}
        <span className="report-line">{lastReport.join(' · ')}</span>
      </footer>

      {closeAsk && (
        <div className="modal-backdrop">
          <div className="modal" role="dialog" aria-modal="true">
            <h2>Kaydedilmemiş değişiklikler var</h2>
            <p>
              Kapatırsan son düzenlemeler kaybolur. Önce kaydetmek için Vazgeç'e
              bas, sonra Ctrl+S.
            </p>
            <div className="actions">
              {/* Focus lands here on purpose: Enter must not discard an edit. */}
              <button autoFocus onClick={() => setCloseAsk(false)}>
                Vazgeç
              </button>
              <button className="danger" onClick={() => void closeWindow()}>
                Kaydetmeden kapat
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
