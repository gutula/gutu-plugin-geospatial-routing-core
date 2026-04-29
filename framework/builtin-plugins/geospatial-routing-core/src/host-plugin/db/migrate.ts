/** geospatial-routing-core schema. Idempotent. */
import { db } from "@gutu-host";

export function migrate(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS geo_service_areas (
      id              TEXT PRIMARY KEY,
      tenant_id       TEXT NOT NULL,
      name            TEXT NOT NULL,
      kind            TEXT NOT NULL DEFAULT 'delivery',  -- 'delivery'|'rideshare'|'pickup'
      polygon         TEXT NOT NULL,                     -- JSON: array of {lat,lng}
      avg_speed_kmh   REAL NOT NULL DEFAULT 30,
      created_at      TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS geo_service_areas_tenant_idx
      ON geo_service_areas(tenant_id, kind);

    CREATE TABLE IF NOT EXISTS geo_geofences (
      id              TEXT PRIMARY KEY,
      tenant_id       TEXT NOT NULL,
      name            TEXT NOT NULL,
      kind            TEXT NOT NULL,                     -- 'pickup-zone'|'no-fly'|'surge'|'parking'
      polygon         TEXT NOT NULL,                     -- JSON: array of {lat,lng}
      trigger         TEXT NOT NULL DEFAULT 'enter',     -- 'enter'|'exit'|'both'
      created_at      TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS geo_geofences_tenant_idx
      ON geo_geofences(tenant_id, kind);

    CREATE TABLE IF NOT EXISTS geo_points (
      id              TEXT PRIMARY KEY,
      tenant_id       TEXT NOT NULL,
      kind            TEXT NOT NULL,                     -- 'warehouse'|'pickup'|'home'|'work'
      label           TEXT NOT NULL,
      lat             REAL NOT NULL,
      lng             REAL NOT NULL,
      address         TEXT,
      created_at      TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS geo_points_tenant_idx
      ON geo_points(tenant_id, kind);

    CREATE TABLE IF NOT EXISTS geo_routes (
      id              TEXT PRIMARY KEY,
      tenant_id       TEXT NOT NULL,
      origin_lat      REAL NOT NULL,
      origin_lng      REAL NOT NULL,
      dest_lat        REAL NOT NULL,
      dest_lng        REAL NOT NULL,
      waypoints       TEXT,                              -- JSON
      distance_m      REAL NOT NULL,
      duration_s      INTEGER NOT NULL,
      computed_at     TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS geo_eta_estimates (
      tenant_id       TEXT NOT NULL,
      origin_lat      REAL NOT NULL,
      origin_lng      REAL NOT NULL,
      dest_lat        REAL NOT NULL,
      dest_lng        REAL NOT NULL,
      eta_seconds     INTEGER NOT NULL,
      distance_m      REAL NOT NULL,
      computed_at     TEXT NOT NULL,
      PRIMARY KEY (tenant_id, origin_lat, origin_lng, dest_lat, dest_lng)
    );

    CREATE TABLE IF NOT EXISTS geo_distance_matrices (
      id              TEXT PRIMARY KEY,
      tenant_id       TEXT NOT NULL,
      name            TEXT NOT NULL,
      points          TEXT NOT NULL,                     -- JSON: array of {lat,lng,label?}
      matrix          TEXT NOT NULL,                     -- JSON: 2D array of meters
      computed_at     TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS geo_distance_matrices_tenant_idx
      ON geo_distance_matrices(tenant_id);
  `);
}
