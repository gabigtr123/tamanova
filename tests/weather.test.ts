import { describe, expect, it, vi } from 'vitest';
import { fetchLiveWeather, mapWmoCodeToWeather } from '../src/engine/weather';

describe('Live Weather WMO Mapping', () => {
  it('maps Open-Meteo WMO codes to sanctuary weather conditions accurately', () => {
    expect(mapWmoCodeToWeather(0).condition).toBe('clear');
    expect(mapWmoCodeToWeather(3).condition).toBe('cloudy');
    expect(mapWmoCodeToWeather(61).condition).toBe('rain');
    expect(mapWmoCodeToWeather(73).condition).toBe('snow');
    expect(mapWmoCodeToWeather(95).condition).toBe('storm');
    expect(mapWmoCodeToWeather(999).condition).toBe('clear');
  });

  it('parses valid Open-Meteo responses and returns null when offline', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ current: { temperature_2m: 21.4, weather_code: 61 } }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await fetchLiveWeather(44.426, 26.102, 12345);
    expect(res).toEqual({
      condition: 'rain',
      tempC: 21,
      label: 'Gentle Rain',
      updatedAt: 12345,
    });

    fetchMock.mockRejectedValueOnce(new Error('offline'));
    const offline = await fetchLiveWeather(44.426, 26.102, 12346);
    expect(offline).toBeNull();
    vi.unstubAllGlobals();
  });
});
