/** geospatial-routing-core actions.
 *
 *  Geometry helpers (haversine, ray-casting point-in-polygon) are
 *  implemented locally so the plugin works without external map APIs.
 *  Real deployments override `etaEstimate` and `routePlan` with calls
 *  to Google Maps / Mapbox / OSRM. Defaults give a usable approximation
 *  for serviceability checks and rough delivery ETAs. */

import { db, nowIso, uuid, recordAudit } from "@gutu-host";
import { z } from "zod";

const LatLng = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
const Polygon = z.array(LatLng).min(3);

export const ServiceAreaCreateSchema = z.object({
  tenantId: z.string().min(1),
  actor: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(["delivery", "rideshare", "pickup"]).default("delivery"),
  polygon: Polygon,
  avgSpeedKmh: z.number().positive().optional(),
});

export const ServiceAreaContainsSchema = z.object({
  tenantId: z.string().min(1),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  kind: z.enum(["delivery", "rideshare", "pickup"]).optional(),
});

export const GeofenceCreateSchema = z.object({
  tenantId: z.string().min(1),
  actor: z.string().min(1),
  name: z.string().min(1),
  kind: z.string().min(1),
  polygon: Polygon,
  trigger: z.enum(["enter", "exit", "both"]).default("enter"),
});

export const PointCreateSchema = z.object({
  tenantId: z.string().min(1),
  actor: z.string().min(1),
  kind: z.string().min(1),
  label: z.string().min(1),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  address: z.string().optional(),
});

export const RoutePlanSchema = z.object({
  tenantId: z.string().min(1),
  actor: z.string().min(1),
  originLat: z.number(),
  originLng: z.number(),
  destLat: z.number(),
  destLng: z.number(),
  waypoints: z.array(LatLng).optional(),
  avgSpeedKmh: z.number().positive().optional(),
});

export const EtaEstimateSchema = z.object({
  tenantId: z.string().min(1),
  actor: z.string().min(1),
  originLat: z.number(),
  originLng: z.number(),
  destLat: z.number(),
  destLng: z.number(),
  serviceAreaId: z.string().optional(),
});

export const DistanceMatrixComputeSchema = z.object({
  tenantId: z.string().min(1),
  actor: z.string().min(1),
  name: z.string().min(1),
  points: z.array(z.object({
    lat: z.number(), lng: z.number(), label: z.string().optional(),
  })).min(2),
});

export interface CommandResult<T> { actionId: string; status: "succeeded"|"failed"; resource?: T; events: string[] }

const EARTH_R = 6_371_000; // meters

/** Great-circle distance in meters between two lat/lng points. */
export function haversine(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Ray-casting point-in-polygon (lat/lng treated as planar; OK for city-scale). */
export function pointInPolygon(lat: number, lng: number, ring: { lat: number; lng: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i].lng, yi = ring[i].lat;
    const xj = ring[j].lng, yj = ring[j].lat;
    const intersects = ((yi > lat) !== (yj > lat))
      && (lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi);
    if (intersects) inside = !inside;
  }
  return inside;
}

export function serviceAreaCreate(input: z.infer<typeof ServiceAreaCreateSchema>): CommandResult<{ id: string }> {
  const a = ServiceAreaCreateSchema.parse(input);
  const id = uuid();
  db.prepare(
    `INSERT INTO geo_service_areas (id, tenant_id, name, kind, polygon, avg_speed_kmh, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, a.tenantId, a.name, a.kind, JSON.stringify(a.polygon), a.avgSpeedKmh ?? 30, nowIso());
  recordAudit({ actor: a.actor, action: "geo.service-area.created",
    resource: "geo.service-areas", recordId: id });
  return { actionId: "geo.service-area.create", status: "succeeded",
    resource: { id }, events: ["geo.service-area.created"] };
}

export function serviceAreaContains(input: z.infer<typeof ServiceAreaContainsSchema>):
  CommandResult<{ inside: boolean; areaId?: string; areaName?: string }> {
  const a = ServiceAreaContainsSchema.parse(input);
  const sql = a.kind
    ? `SELECT id, name, polygon FROM geo_service_areas WHERE tenant_id=? AND kind=?`
    : `SELECT id, name, polygon FROM geo_service_areas WHERE tenant_id=?`;
  const params = a.kind ? [a.tenantId, a.kind] : [a.tenantId];
  const rows = db.prepare(sql).all(...params) as { id: string; name: string; polygon: string }[];
  for (const row of rows) {
    const ring = JSON.parse(row.polygon) as { lat: number; lng: number }[];
    if (pointInPolygon(a.lat, a.lng, ring)) {
      return { actionId: "geo.service-area.contains", status: "succeeded",
        resource: { inside: true, areaId: row.id, areaName: row.name }, events: [] };
    }
  }
  return { actionId: "geo.service-area.contains", status: "succeeded",
    resource: { inside: false }, events: [] };
}

export function geofenceCreate(input: z.infer<typeof GeofenceCreateSchema>): CommandResult<{ id: string }> {
  const a = GeofenceCreateSchema.parse(input);
  const id = uuid();
  db.prepare(
    `INSERT INTO geo_geofences (id, tenant_id, name, kind, polygon, trigger, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, a.tenantId, a.name, a.kind, JSON.stringify(a.polygon), a.trigger, nowIso());
  recordAudit({ actor: a.actor, action: "geo.geofence.created",
    resource: "geo.geofences", recordId: id });
  return { actionId: "geo.geofence.create", status: "succeeded",
    resource: { id }, events: ["geo.geofence.created"] };
}

export function pointCreate(input: z.infer<typeof PointCreateSchema>): CommandResult<{ id: string }> {
  const a = PointCreateSchema.parse(input);
  const id = uuid();
  db.prepare(
    `INSERT INTO geo_points (id, tenant_id, kind, label, lat, lng, address, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, a.tenantId, a.kind, a.label, a.lat, a.lng, a.address ?? null, nowIso());
  return { actionId: "geo.point.create", status: "succeeded", resource: { id }, events: [] };
}

function computeRouteDistance(
  origin: { lat: number; lng: number },
  dest: { lat: number; lng: number },
  waypoints: { lat: number; lng: number }[],
): number {
  const all = [origin, ...waypoints, dest];
  let m = 0;
  for (let i = 0; i < all.length - 1; i++) m += haversine(all[i].lat, all[i].lng, all[i + 1].lat, all[i + 1].lng);
  return m;
}

export function routePlan(input: z.infer<typeof RoutePlanSchema>):
  CommandResult<{ id: string; distance_m: number; duration_s: number }> {
  const a = RoutePlanSchema.parse(input);
  const distance = computeRouteDistance(
    { lat: a.originLat, lng: a.originLng },
    { lat: a.destLat, lng: a.destLng },
    a.waypoints ?? [],
  );
  const speed = (a.avgSpeedKmh ?? 30) * 1000 / 3600; // m/s
  const duration = Math.round(distance / Math.max(speed, 0.1));
  const id = uuid();
  db.prepare(
    `INSERT INTO geo_routes (id, tenant_id, origin_lat, origin_lng, dest_lat, dest_lng,
                             waypoints, distance_m, duration_s, computed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, a.tenantId, a.originLat, a.originLng, a.destLat, a.destLng,
        a.waypoints ? JSON.stringify(a.waypoints) : null, distance, duration, nowIso());
  return { actionId: "geo.route.plan", status: "succeeded",
    resource: { id, distance_m: distance, duration_s: duration }, events: [] };
}

export function etaEstimate(input: z.infer<typeof EtaEstimateSchema>):
  CommandResult<{ eta_seconds: number; distance_m: number }> {
  const a = EtaEstimateSchema.parse(input);
  let speedKmh = 30;
  if (a.serviceAreaId) {
    const row = db.prepare(`SELECT avg_speed_kmh FROM geo_service_areas WHERE id=? AND tenant_id=?`)
      .get(a.serviceAreaId, a.tenantId) as { avg_speed_kmh: number } | undefined;
    if (row) speedKmh = row.avg_speed_kmh;
  }
  const distance = haversine(a.originLat, a.originLng, a.destLat, a.destLng);
  const speed = (speedKmh * 1000) / 3600;
  const eta = Math.round(distance / Math.max(speed, 0.1));
  db.prepare(
    `INSERT INTO geo_eta_estimates
       (tenant_id, origin_lat, origin_lng, dest_lat, dest_lng, eta_seconds, distance_m, computed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(tenant_id, origin_lat, origin_lng, dest_lat, dest_lng) DO UPDATE SET
       eta_seconds=excluded.eta_seconds, distance_m=excluded.distance_m, computed_at=excluded.computed_at`,
  ).run(a.tenantId, a.originLat, a.originLng, a.destLat, a.destLng, eta, distance, nowIso());
  return { actionId: "geo.eta-estimate.compute", status: "succeeded",
    resource: { eta_seconds: eta, distance_m: distance }, events: [] };
}

export function distanceMatrixCompute(input: z.infer<typeof DistanceMatrixComputeSchema>):
  CommandResult<{ id: string; matrix: number[][] }> {
  const a = DistanceMatrixComputeSchema.parse(input);
  const matrix: number[][] = a.points.map((p1) =>
    a.points.map((p2) => haversine(p1.lat, p1.lng, p2.lat, p2.lng)),
  );
  const id = uuid();
  db.prepare(
    `INSERT INTO geo_distance_matrices (id, tenant_id, name, points, matrix, computed_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(id, a.tenantId, a.name, JSON.stringify(a.points), JSON.stringify(matrix), nowIso());
  recordAudit({ actor: a.actor, action: "geo.distance-matrix.computed",
    resource: "geo.distance-matrices", recordId: id });
  return { actionId: "geo.distance-matrix.compute", status: "succeeded",
    resource: { id, matrix }, events: ["geo.distance-matrix.computed"] };
}

/** Cross-plugin helper: is this lat/lng inside any matching service area? */
export function isServiceable(tenantId: string, lat: number, lng: number, kind?: string): boolean {
  const r = serviceAreaContains({ tenantId, lat, lng, kind: kind as "delivery" | "rideshare" | "pickup" | undefined });
  return !!r.resource?.inside;
}
