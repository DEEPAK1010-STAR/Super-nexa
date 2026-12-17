export const NEXA_VOLUME_EVENT = 'nexa:volume-control';
const STORAGE_KEY_VOL = 'nexa_master_volume_v1';
const STORAGE_KEY_MUTED = 'nexa_master_muted_v1';

export interface VolumeState {
  volume: number; // 0..100
  muted: boolean;
}

export type VolumeAction =
  | { type: 'increase'; step?: number }
  | { type: 'decrease'; step?: number }
  | { type: 'set'; volume: number }
  | { type: 'mute' }
  | { type: 'unmute' }
  | { type: 'toggle_mute' };

let currentVolumeState: VolumeState = (() => {
  if (typeof window === 'undefined') return { volume: 85, muted: false };
  try {
    const savedVol = Number(localStorage.getItem(STORAGE_KEY_VOL));
    const savedMuted = localStorage.getItem(STORAGE_KEY_MUTED) === 'true';
    return {
      volume: Number.isFinite(savedVol) ? Math.max(0, Math.min(100, savedVol)) : 85,
      muted: savedMuted,
    };
  } catch {
    return { volume: 85, muted: false };
  }
})();

export function getVolumeState(): VolumeState {
  return { ...currentVolumeState };
}

function persistAndBroadcast(next: VolumeState) {
  currentVolumeState = next;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY_VOL, String(next.volume));
      localStorage.setItem(STORAGE_KEY_MUTED, String(next.muted));
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent<VolumeState>(NEXA_VOLUME_EVENT, { detail: next }));
  }
}

export function adjustMasterVolume(action: VolumeAction): VolumeState {
  const step = 'step' in action && typeof action.step === 'number' ? action.step : 15;
  let nextVol = currentVolumeState.volume;
  let nextMuted = currentVolumeState.muted;

  switch (action.type) {
    case 'increase':
      nextVol = Math.min(100, (nextMuted ? 0 : nextVol) + step);
      nextMuted = false;
      break;
    case 'decrease':
      nextVol = Math.max(0, nextVol - step);
      if (nextVol === 0) nextMuted = true;
      break;
    case 'set':
      nextVol = Math.max(0, Math.min(100, Math.round(action.volume)));
      nextMuted = nextVol === 0;
      break;
    case 'mute':
      nextMuted = true;
      break;
    case 'unmute':
      nextMuted = false;
      if (nextVol === 0) nextVol = 65;
      break;
    case 'toggle_mute':
      nextMuted = !nextMuted;
      if (!nextMuted && nextVol === 0) nextVol = 65;
      break;
  }

  const nextState: VolumeState = { volume: nextVol, muted: nextMuted };
  persistAndBroadcast(nextState);
  return nextState;
}
