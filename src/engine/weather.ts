import type { LiveWeatherInfo, WeatherCondition } from './types';

export function mapWmoCodeToWeather(code: number): { condition: WeatherCondition; label: string } {
  if (code === 0 || code === 1) return { condition: 'clear', label: 'Clear Sky' };
  if (code === 2 || code === 3 || code === 45 || code === 48) {
    return { condition: 'cloudy', label: 'Soft Clouds' };
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { condition: 'rain', label: 'Gentle Rain' };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { condition: 'snow', label: 'Snowfall' };
  }
  if (code >= 95 && code <= 99) {
    return { condition: 'storm', label: 'Thunderstorm' };
  }
  return { condition: 'clear', label: 'Calm Sky' };
}

export async function fetchLiveWeather(
  latitude: number,
  longitude: number,
  nowMs = Date.now()
): Promise<LiveWeatherInfo | null> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
    latitude.toFixed(3)
  )}&longitude=${encodeURIComponent(longitude.toFixed(3))}&current=temperature_2m,weather_code`;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number };
    };
    const temp = data.current?.temperature_2m;
    const code = data.current?.weather_code;
    if (typeof temp !== 'number' || typeof code !== 'number') return null;

    const mapped = mapWmoCodeToWeather(code);
    return {
      condition: mapped.condition,
      tempC: Math.round(temp),
      label: mapped.label,
      updatedAt: nowMs,
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function requestBrowserCoordinates(): Promise<{
  latitude: number;
  longitude: number;
} | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 600_000 }
    );
  });
}
