import { describe, expect, it } from 'vitest';
import { arcPoints, connectionJourney, latLngToVec, locationLatLng, locationName, markerLatLng, stateRegion, vecToLatLng } from './geo';

describe('public state journeys with private cities', () => {
  it('recognises state aliases within the correct country only', () => {
    expect(stateRegion('IN', ' karnataka ')).toBe(stateRegion('IN', 'IN-KA'));
    expect(stateRegion('US', 'Karnataka')).toBeNull();
    expect(locationName('IN', 'Karnataka')).toBe('Karnataka, India');
  });
  it('does not claim geographic precision for ambiguous state names or identifiers', () => {
    expect(stateRegion('UA', 'Kyiv')).toBeNull();
    expect(stateRegion('KZ', 'KZ-ALA')).toBeNull();
    expect(stateRegion('UA', 'UA-30')).not.toBeNull();
  });
  it('places both endpoints and the whole same-state surface route inside the conservative state disk', () => {
    const region = stateRegion('IN', 'Karnataka')!;
    const [, , [lat, lng], radius] = region;
    for (let i = 0; i < 100; i++) {
      const route = connectionJourney({ id: `worker-${i}`, task_id: `task-${i}`, worker_country: 'IN', client_country: 'IN', worker_state: 'Karnataka', client_state: 'IN-KA' });
      expect(route.sameState).toBe(true);
      const arc = arcPoints(latLngToVec(...route.from!), latLngToVec(...route.to!));
      for (const p of arc) {
        const [a, b] = vecToLatLng(p);
        expect(Math.hypot(a - lat, b - lng)).toBeLessThan(radius);
      }
      expect(vecToLatLng(arc.at(-1)!)[0]).toBeCloseTo(route.to![0], 6);
      expect(vecToLatLng(arc.at(-1)!)[1]).toBeCloseTo(route.to![1], 6);
    }
  });
  it('keeps nearby but distinct endpoints exact instead of moving the client outside the state', () => {
    const a = latLngToVec(15, 75), b = latLngToVec(15.001, 75.001);
    const points = arcPoints(a, b);
    expect(points[0]).toEqual(a);
    points.at(-1)!.forEach((value, i) => expect(value).toBeCloseTo(b[i], 10));
  });
  it('uses separate recorded states for a domestic journey', () => {
    const route = connectionJourney({ id: 'w', task_id: 't', worker_country: 'IN', client_country: 'IN', worker_state: 'Karnataka', client_state: 'Kerala' });
    expect(route.sameState).toBe(false); expect(route.statePrecise).toBe(true);
    expect(route.from).not.toEqual(route.to);
  });
  it('falls back honestly when a state is missing or unrecognised', () => {
    expect(locationLatLng('IN', null, 'w')).toEqual(markerLatLng('IN', 'w'));
    expect(locationLatLng('IN', 'Unknown state', 'w')).toEqual(markerLatLng('IN', 'w'));
    expect(connectionJourney({ id: 'w', task_id: 't', worker_country: 'IN', client_country: 'IN' }).statePrecise).toBe(false);
  });
  it('does not use city information to position a journey', () => {
    const c = { id: 'w', task_id: 't', worker_country: 'IN', client_country: 'IN', worker_state: 'Karnataka', client_state: 'Karnataka', city: 'Dharwar' };
    const differentCity = { ...c, city: 'Bengaluru' };
    expect(connectionJourney(c)).toEqual(connectionJourney(differentCity));
  });
});
