import React from 'react';
import { CameraPreset } from '../types/game';

interface PauseModalProps {
  cameraPreset: CameraPreset;
  onChangeCamera: (preset: CameraPreset) => void;
  onResume: () => void;
  onOpenControls: () => void;
  onRestart: () => void;
  onQuitToMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  cameraPreset,
  onChangeCamera,
  onResume,
  onOpenControls,
  onRestart,
  onQuitToMenu,
}) => {
  return (
    <div className="fc23-dialog-backdrop fixed inset-0 z-30 flex items-center justify-center bg-[#090d16]/85 p-4">
      <div className="fc23-dialog anim-modal w-full max-w-md bg-slate-900 border border-slate-700 rounded-xl p-6 space-y-5 shadow-2xl">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
            Match Paused
          </div>
          <h2 className="font-display text-4xl font-extrabold uppercase text-white mt-0.5">
            Tactical Break
          </h2>
        </div>

        {/* Camera Angle Picker */}
        <div>
          <div className="text-xs font-semibold text-slate-400 mb-1.5">Camera Angle</div>
          <div className="grid grid-cols-4 gap-1.5">
            {(['tele', 'broadcast', 'dynamic', 'pro'] as CameraPreset[]).map((cam) => (
              <button
                key={cam}
                type="button"
                onClick={() => onChangeCamera(cam)}
                className={`py-1.5 rounded text-xs font-bold uppercase cursor-pointer ${
                  cameraPreset === cam
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {cam}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xl font-extrabold uppercase tracking-wider cursor-pointer"
          >
            Resume Match
          </button>
          <button
            type="button"
            onClick={onOpenControls}
            className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold cursor-pointer"
          >
            Keyboard, Mouse &amp; Skill Controls
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold cursor-pointer"
          >
            Restart Match
          </button>
          <button
            type="button"
            onClick={onQuitToMenu}
            className="w-full py-2.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-800/60 text-rose-100 text-sm font-semibold cursor-pointer"
          >
            Exit to Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};
