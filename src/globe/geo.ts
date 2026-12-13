import { MathUtils, Vector3 } from 'three';
import { feature } from 'topojson-client';
import type { Feature, MultiPolygon, Polygon, Position } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';

export const EARTH_RADIUS = 1.5;
export const HOME_VIEW = { latitude: 31, longitude: -30, distance: 5.75 };
export type CountryFeature = Feature<Polygon | MultiPolygon, { name: string }>;

export function globePoint(latitude: number, longitude: number, radius = EARTH_RADIUS) {
  const lat = MathUtils.degToRad(latitude);
  const lon = MathUtils.degToRad(longitude);
  return new Vector3(radius * Math.cos(lat) * Math.cos(lon), radius * Math.sin(lat), -radius * Math.cos(lat) * Math.sin(lon));
}

export function fromGlobePoint(point: Vector3): [number, number] {
  const p = point.clone().normalize();
  return [MathUtils.radToDeg(Math.atan2(-p.z, p.x)), MathUtils.radToDeg(Math.asin(p.y))];
}

let boundaries: Promise<CountryFeature[]> | undefined;
export function loadBoundaries() {
  boundaries ??= fetch('/geo/countries-110m.json').then(async response => {
    if (!response.ok) throw new Error('Country boundaries unavailable');
    const topology = await response.json() as Topology<{ countries: GeometryCollection<{ name: string }> }>;
    return feature(topology, topology.objects.countries).features.filter((item): item is CountryFeature => item.geometry?.type === 'Polygon' || item.geometry?.type === 'MultiPolygon');
  }).catch(error => { boundaries = undefined; throw error; });
  return boundaries;
}

export function borderSegments(items: CountryFeature[], radius = EARTH_RADIUS + .009) {
  const data: number[] = [];
  const vector = ([lon, lat]: Position) => globePoint(lat, lon, 1);
  for (const item of items) {
    const polygons = item.geometry.type === 'Polygon' ? [item.geometry.coordinates] : item.geometry.coordinates;
    for (const rings of polygons) for (const ring of rings) {
      for (let i = 1; i < ring.length; i++) {
        const a = vector(ring[i - 1]);
        const b = vector(ring[i]);
        const steps = Math.max(1, Math.ceil(a.angleTo(b) / .022));
        for (let j = 0; j < steps; j++) {
          for (const t of [j / steps, (j + 1) / steps]) data.push(...a.clone().lerp(b, t).setLength(radius).toArray());
        }
      }
    }
  }
  return new Float32Array(data);
}