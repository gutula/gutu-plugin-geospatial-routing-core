import { describe, it, expect, beforeAll } from "bun:test";
import { db } from "@gutu-host";

let migrate: typeof import("../db/migrate").migrate;
let actions: typeof import("../actions");

beforeAll(async () => {
  process.env.DB_PATH ??= ":memory:";
  process.env.NODE_ENV = "test";
  await import("@gutu-host");
  const { migrate: hostMigrate } = await import("../../../../../../../../admin-panel/backend/src/migrations");
  hostMigrate();
  ({ migrate } = await import("../db/migrate"));
  actions = await import("../actions");
  migrate();
});

const t = (s: string) => `t-${s}-${Date.now()}`;

// A small square polygon around lat 12.97, lng 77.59 (Bangalore-ish)
const square = [
  { lat: 12.96, lng: 77.58 },
  { lat: 12.96, lng: 77.60 },
  { lat: 12.98, lng: 77.60 },
  { lat: 12.98, lng: 77.58 },
];

describe("geospatial-routing", () => {
  it("haversine distance is symmetric and ~0 for identical points", () => {
    const d = actions.haversine(0, 0, 0, 0);
    expect(d).toBeCloseTo(0, 6);
    const d12 = actions.haversine(12.97, 77.59, 12.99, 77.61);
    const d21 = actions.haversine(12.99, 77.61, 12.97, 77.59);
    expect(d12).toBeCloseTo(d21, 4);
    // ~3.1 km between those two points
    expect(d12).toBeGreaterThan(2500);
    expect(d12).toBeLessThan(3500);
  });

  it("pointInPolygon: inside vs outside detection", () => {
    expect(actions.pointInPolygon(12.97, 77.59, square)).toBe(true);
    expect(actions.pointInPolygon(13.10, 77.59, square)).toBe(false);
    expect(actions.pointInPolygon(12.97, 78.00, square)).toBe(false);
  });

  it("service-area.create + service-area.contains round-trip", () => {
    const tenant = t("svc");
    const r = actions.serviceAreaCreate({
      tenantId: tenant, actor: "ops",
      name: "Bangalore Central", kind: "delivery",
      polygon: square, avgSpeedKmh: 25,
    });
    const inside = actions.serviceAreaContains({
      tenantId: tenant, lat: 12.97, lng: 77.59,
    });
    expect(inside.resource!.inside).toBe(true);
    expect(inside.resource!.areaId).toBe(r.resource!.id);
    const outside = actions.serviceAreaContains({
      tenantId: tenant, lat: 12.50, lng: 77.59,
    });
    expect(outside.resource!.inside).toBe(false);
  });

  it("isServiceable helper for cross-plugin lookup", () => {
    const tenant = t("able");
    actions.serviceAreaCreate({
      tenantId: tenant, actor: "ops",
      name: "Zone A", kind: "rideshare",
      polygon: square,
    });
    expect(actions.isServiceable(tenant, 12.97, 77.59, "rideshare")).toBe(true);
    expect(actions.isServiceable(tenant, 12.97, 77.59, "delivery")).toBe(false);
    expect(actions.isServiceable(tenant, 0, 0)).toBe(false);
  });

  it("eta.estimate uses the service area's avgSpeedKmh when provided", () => {
    const tenant = t("eta");
    const r = actions.serviceAreaCreate({
      tenantId: tenant, actor: "ops",
      name: "Slow zone", kind: "delivery",
      polygon: square, avgSpeedKmh: 10,
    });
    const eta = actions.etaEstimate({
      tenantId: tenant, actor: "u",
      originLat: 12.97, originLng: 77.59,
      destLat: 12.98, destLng: 77.60,
      serviceAreaId: r.resource!.id,
    });
    // ~1.5km at 10 km/h = ~540 seconds — give a generous range
    expect(eta.resource!.eta_seconds).toBeGreaterThan(300);
    expect(eta.resource!.eta_seconds).toBeLessThan(900);
  });

  it("eta.estimate upserts on repeat", () => {
    const tenant = t("upsert");
    actions.etaEstimate({
      tenantId: tenant, actor: "u",
      originLat: 1.0, originLng: 2.0, destLat: 3.0, destLng: 4.0,
    });
    actions.etaEstimate({
      tenantId: tenant, actor: "u",
      originLat: 1.0, originLng: 2.0, destLat: 3.0, destLng: 4.0,
    });
    const cnt = db.prepare(
      `SELECT COUNT(*) as c FROM geo_eta_estimates WHERE tenant_id=?`,
    ).get(tenant) as { c: number };
    expect(cnt.c).toBe(1);
  });

  it("route.plan adds waypoint distances and stores duration", () => {
    const tenant = t("route");
    const r = actions.routePlan({
      tenantId: tenant, actor: "u",
      originLat: 12.97, originLng: 77.59,
      destLat: 12.99, destLng: 77.61,
      waypoints: [{ lat: 12.98, lng: 77.60 }],
      avgSpeedKmh: 30,
    });
    expect(r.resource!.distance_m).toBeGreaterThan(0);
    expect(r.resource!.duration_s).toBeGreaterThan(0);
  });

  it("distance-matrix: NxN with zero diagonals", () => {
    const tenant = t("dm");
    const r = actions.distanceMatrixCompute({
      tenantId: tenant, actor: "u", name: "test",
      points: [
        { lat: 0, lng: 0, label: "a" },
        { lat: 0, lng: 1, label: "b" },
        { lat: 1, lng: 0, label: "c" },
      ],
    });
    expect(r.resource!.matrix.length).toBe(3);
    expect(r.resource!.matrix[0][0]).toBeCloseTo(0, 6);
    expect(r.resource!.matrix[1][1]).toBeCloseTo(0, 6);
    expect(r.resource!.matrix[0][1]).toBeCloseTo(r.resource!.matrix[1][0], 4);
  });
});
