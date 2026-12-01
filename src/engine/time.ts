export type DayPhase = 'dawn' | 'day' | 'dusk' | 'night';

export interface SkyPalette {
  phase: DayPhase;
  top: string;
  mid: string;
  bottom: string;
  celestialColor: string;
  starOpacity: number;
  ambientOverlay: string;
}

export function getDayPhase(date: Date): DayPhase {
  const hour = date.getHours() + date.getMinutes() / 60;
  if (hour >= 5.5 && hour < 8.5) return 'dawn';
  if (hour >= 8.5 && hour < 17.5) return 'day';
  if (hour >= 17.5 && hour < 20.5) return 'dusk';
  return 'night';
}

export function getSkyPalette(date: Date, forceNight = false): SkyPalette {
  const phase: DayPhase = forceNight ? 'night' : getDayPhase(date);

  switch (phase) {
    case 'dawn':
      return {
        phase,
        top: '#526A99',
        mid: '#D98E7C',
        bottom: '#F6CFA8',
        celestialColor: '#FFE5A8',
        starOpacity: 0.25,
        ambientOverlay: 'rgba(248, 198, 152, 0.12)',
      };
    case 'day':
      return {
        phase,
        top: '#5A9BE2',
        mid: '#8EC5F5',
        bottom: '#DCEFFF',
        celestialColor: '#FFF5C4',
        starOpacity: 0,
        ambientOverlay: 'rgba(255, 250, 235, 0.06)',
      };
    case 'dusk':
      return {
        phase,
        top: '#2F3F6B',
        mid: '#B76868',
        bottom: '#EFA975',
        celestialColor: '#FFD59A',
        starOpacity: 0.45,
        ambientOverlay: 'rgba(220, 120, 90, 0.14)',
      };
    case 'night':
      return {
        phase,
        top: '#11192B',
        mid: '#1B2845',
        bottom: '#2C3E64',
        celestialColor: '#F5F0D6',
        starOpacity: 0.95,
        ambientOverlay: 'rgba(14, 22, 42, 0.32)',
      };
  }
}

export function formatAge(bornAt: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - bornAt) / 1000));
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export function formatDuration(ms: number): string {
  const mins = Math.max(1, Math.round(ms / 60000));
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours > 0 && remMins > 0) return `${hours}h ${remMins}m`;
  if (hours > 0) return `${hours}h`;
  return `${mins}m`;
}
