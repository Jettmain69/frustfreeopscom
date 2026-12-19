import { feature } from "topojson-client";
import { geoEquirectangular, geoPath } from "d3-geo";
import { codeFromNumeric, latLngToVec } from "@/lib/connecting/geo";

export type Land = {
  /** xyz of every land dot on the unit sphere. */
  positions: Float32Array; seeds: Float32Array;
  /** Country number of every dot (0 when unknown), matched by `indexOf`. */
  ids: Float32Array;
  countryAt: (lat: number, lng: number) => string | null;
  indexOf: (code: string | null) => number;
};

/**
 * Builds the globe's land from Natural Earth 1:110m country outlines (public domain, packaged as world-atlas, ISC).
 * The outlines are painted once onto an off-screen map where each country has its own number; the dots and the
 * "which country is under the pointer" lookup both read that map, so nothing is a picture of a globe.
 */
export async function loadLand(step = 0.72): Promise<Land> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const world = (await import("world-atlas/countries-110m.json")).default as any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const countries = (feature(world, world.objects.countries) as any).features as { id?: string }[];
  const W = 2048, H = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas is not available");
  const path = geoPath(geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, H / 2]), ctx);
  const codes = countries.map(c => codeFromNumeric(c.id));
  countries.forEach((c, i) => { const n = i + 1; ctx.fillStyle = `rgb(${n & 255},${n >> 8},255)`; ctx.beginPath(); path(c as never); ctx.fill(); });
  const data = ctx.getImageData(0, 0, W, H).data;
  const offset = (lat: number, lng: number) => {
    const x = ((Math.floor(((lng + 180) / 360) * W) % W) + W) % W, y = Math.max(0, Math.min(H - 1, Math.floor(((90 - lat) / 180) * H)));
    return (y * W + x) * 4;
  };
  const numberAt = (o: number) => (data[o + 3] < 250 || data[o + 2] < 250 ? 0 : data[o] | (data[o + 1] << 8));
  // On a border two colours blend into a third; a number only counts when its neighbour agrees.
  const sure = (lat: number, lng: number) => { const o = offset(lat, lng), n = numberAt(o); return n && n === numberAt(Math.min(data.length - 4, o + 4)) && n <= codes.length ? n : 0; };

  const pos: number[] = [], seeds: number[] = [], ids: number[] = [];
  let row = 0;
  for (let lat = -88; lat <= 88; lat += step, row++) {
    const count = Math.max(1, Math.round((360 * Math.cos((lat * Math.PI) / 180)) / step));
    for (let k = 0; k < count; k++) {
      const lng = -180 + ((k + (row % 2 ? 0.5 : 0)) * 360) / count;
      if (data[offset(lat, lng) + 3] < 128) continue;
      pos.push(...latLngToVec(lat, lng, 1.003)); seeds.push(Math.random()); ids.push(sure(lat, lng));
    }
  }
  return {
    positions: new Float32Array(pos), seeds: new Float32Array(seeds), ids: new Float32Array(ids),
    countryAt: (lat, lng) => { const n = sure(lat, lng); return n ? codes[n - 1] : null; },
    indexOf: code => (code ? codes.indexOf(code) + 1 : 0),
  };
}

export const webglAvailable = () => {
  try { const c = document.createElement("canvas"); return Boolean(c.getContext("webgl2") ?? c.getContext("webgl")); } catch { return false; }
};
