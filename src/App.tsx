import { useCallback, useEffect, useRef, useState } from 'react';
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
import { limitClamp } from './core/ops/limitClamp';
import { clampAxis } from './core/ops/clampAxis';
import { sliderDelta } from './core/ops/sliderDelta';
import { frame1NonZero, frame1Zero, injectTPose, removeTPose } from './core/ops/frame1';
import { writeGlobals } from './core/globals';
import { frameRate } from './core/bvhDoc';
import { openBvhDialog, readBvh, saveDialog, loadRecents, pushRecent, startupArg } from './platform/fileIo';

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

  const onSave = useCallback(
    async (forceDialog = false) => {
      const cur = useDocStore.getState();
      const target = forceDialog || !cur.path || dirty ? await saveDialog(cur.path) : cur.path;
      if (!target) return;
      await cur.save(target);
      setRecents(await pushRecent(target).catch(() => []));
    },
    [dirty]
  );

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

  useEffect(() => {
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer?.files?.[0] as (File & { path?: string }) | undefined;
      const path = file?.path;
      if (path) void openPath(path);
    };
    const stop = (e: DragEvent) => e.preventDefault();
    window.addEventListener('dragover', stop);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', stop);
      window.removeEventListener('drop', onDrop);
    };
  }, [openPath]);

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
        <button onClick={() => st.undo()} disabled={!st.undoFrames} title="Ctrl+Z">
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
            onLimit={() => apply((d) => limitClamp(d, [selIdx]))}
          />
          <GlobalsPanel
            globals={st.globals}
            dirty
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
    </div>
  );
}
