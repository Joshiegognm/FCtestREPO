import React, { useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { DEFAULT_KEYBINDINGS } from '../engine/gameLogic';
import { KeyBindings } from '../types/game';

interface ControlsModalProps {
  bindings: KeyBindings;
  onSave: (updated: KeyBindings) => void;
  onClose: () => void;
}

type KeyField = Exclude<
  keyof KeyBindings,
  'mouseMoveEnabled' | 'mouseAimEnabled' | 'mouseClickPassShoot'
>;

const BINDING_ROWS: Array<{ field: KeyField; label: string; category: string }> = [
  { field: 'sprint', label: 'Sprint (Hold with Mouse Move)', category: 'Shortcuts' },
  { field: 'tackle', label: 'Stand Tackle / Shield Ball', category: 'Shortcuts' },
  { field: 'switchPlayer', label: 'Switch Active Player', category: 'Shortcuts' },
  { field: 'lobCross', label: 'Lob Pass / Cross (Direct or Hold + L-Click)', category: 'Passing & Shooting' },
  { field: 'throughBall', label: 'Through Ball (Direct or Hold + L-Click)', category: 'Passing & Shooting' },
  { field: 'finesseMod', label: 'Finesse Shot (Direct or Hold + R-Click)', category: 'Passing & Shooting' },
  { field: 'powerShotMod', label: 'Power Shot (Direct or Hold + R-Click)', category: 'Passing & Shooting' },
  { field: 'pass', label: 'Keyboard Pass Fallback', category: 'Passing & Shooting' },
  { field: 'shoot', label: 'Keyboard Shoot Fallback', category: 'Passing & Shooting' },
  { field: 'moveUp', label: 'Keyboard Move Up (Optional)', category: 'Optional Fallback Move' },
  { field: 'moveDown', label: 'Keyboard Move Down (Optional)', category: 'Optional Fallback Move' },
  { field: 'moveLeft', label: 'Keyboard Move Left (Optional)', category: 'Optional Fallback Move' },
  { field: 'moveRight', label: 'Keyboard Move Right (Optional)', category: 'Optional Fallback Move' },
  { field: 'skillBallRoll', label: 'Skill Move: Ball Roll', category: 'Skill Shortcuts' },
  { field: 'skillStepover', label: 'Skill Move: Stepover Burst', category: 'Skill Shortcuts' },
  { field: 'skillRoulette', label: 'Skill Move: 360 Roulette', category: 'Skill Shortcuts' },
  { field: 'skillElastico', label: 'Skill Move: Elastico Whip', category: 'Skill Shortcuts' },
];

function formatKeyCode(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'ShiftLeft') return 'Left Shift';
  if (code === 'ShiftRight') return 'Right Shift';
  return code;
}

export const ControlsModal: React.FC<ControlsModalProps> = ({
  bindings,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<KeyBindings>({ ...bindings });
  const [listeningField, setListeningField] = useState<KeyField | null>(null);

  useEffect(() => {
    if (!listeningField) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setListeningField(null);
        return;
      }
      setDraft((prev) => ({ ...prev, [listeningField]: e.code }));
      setListeningField(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [listeningField]);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#090d16]/88 p-4">
      <div className="anim-modal w-full max-w-4xl max-h-[90vh] bg-slate-900 border border-slate-700 rounded-xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div>
            <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-white">
              FIFA 20 Keyboard &amp; Mouse Controls
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Click any binding below and press a new key to customize. Changes save automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close controls"
            className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Mouse Options */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-950/60 border border-slate-800 rounded-lg p-4">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-white">Mouse Move &amp; Dribble</div>
                <div className="text-xs text-slate-400">
                  Player runs &amp; dribbles smoothly toward your cursor on the pitch
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.mouseMoveEnabled}
                onChange={(e) => setDraft({ ...draft, mouseMoveEnabled: e.target.checked })}
                className="w-5 h-5 accent-amber-400 cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-white">Mouse Cursor Aiming</div>
                <div className="text-xs text-slate-400">
                  Aim passes, lobs, through balls, and shots toward your cursor
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.mouseAimEnabled}
                onChange={(e) => setDraft({ ...draft, mouseAimEnabled: e.target.checked })}
                className="w-5 h-5 accent-amber-400 cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-white">Mouse Click Pass &amp; Shoot</div>
                <div className="text-xs text-slate-400">
                  Left-click: Pass / Tackle · Hold Right-click: Charge Shot
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.mouseClickPassShoot}
                onChange={(e) => setDraft({ ...draft, mouseClickPassShoot: e.target.checked })}
                className="w-5 h-5 accent-amber-400 cursor-pointer shrink-0"
              />
            </label>
          </div>

          {/* Keybindings Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {BINDING_ROWS.map((row) => {
              const isListening = listeningField === row.field;
              return (
                <div
                  key={row.field}
                  className="flex items-center justify-between bg-slate-950/50 border border-slate-800 rounded-lg px-4 py-2.5"
                >
                  <div>
                    <div className="text-sm font-medium text-slate-100">{row.label}</div>
                    <div className="text-[11px] text-slate-500">{row.category}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setListeningField(row.field)}
                    className={`min-w-[104px] px-3 py-1.5 rounded font-mono-tabular text-xs font-bold border transition-colors cursor-pointer ${
                      isListening
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border-slate-600'
                    }`}
                  >
                    {isListening ? 'Press key...' : formatKeyCode(draft[row.field])}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-800 bg-slate-950/50">
          <button
            type="button"
            onClick={() => setDraft({ ...DEFAULT_KEYBINDINGS })}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Defaults</span>
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onSave(draft);
                onClose();
              }}
              className="px-6 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-bold cursor-pointer"
            >
              Save Controls
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
