import type { Globals } from '../core/globals';
import { PRIORITY_NAMES } from '../core/globals';

interface Props {
  globals: Globals;
  dirty: boolean;
  onChange: (g: Globals) => void;
  onApply: () => void;
  disabled: boolean;
}

export function GlobalsPanel({ globals, dirty, onChange, onApply, disabled }: Props) {
  const set = (patch: Partial<Globals>) => onChange({ ...globals, ...patch });
  return (
    <div className="panel globals">
      <h3>[GLOBALS]</h3>
      <label className="row">
        priority
        <select value={globals.priority} onChange={(e) => set({ priority: Number(e.target.value) })}>
          {Object.entries(PRIORITY_NAMES).map(([v, name]) => (
            <option key={v} value={v}>
              {v} {name}
            </option>
          ))}
        </select>
      </label>
      <label className="row">
        loop
        <input
          type="checkbox"
          checked={globals.loop.enabled}
          onChange={(e) => set({ loop: { ...globals.loop, enabled: e.target.checked } })}
        />
      </label>
      {globals.loop.enabled && (
        <div className="row two">
          <input
            type="number"
            step={0.1}
            value={globals.loop.in}
            onChange={(e) => set({ loop: { ...globals.loop, in: Number(e.target.value) } })}
          />
          <input
            type="number"
            step={0.1}
            value={globals.loop.out}
            onChange={(e) => set({ loop: { ...globals.loop, out: Number(e.target.value) } })}
          />
        </div>
      )}
      <div className="row two">
        <label>
          easeIn
          <input
            type="number"
            step={0.05}
            value={globals.easeIn}
            onChange={(e) => set({ easeIn: Number(e.target.value) })}
          />
        </label>
        <label>
          easeOut
          <input
            type="number"
            step={0.05}
            value={globals.easeOut}
            onChange={(e) => set({ easeOut: Number(e.target.value) })}
          />
        </label>
      </div>
      <button className="wide" disabled={disabled || !dirty} onClick={onApply}>
        Write globals to file
      </button>
      <p className="muted small">SL needs two tokens for easeIn/easeOut; the tool appends "in"/"out".</p>
    </div>
  );
}
