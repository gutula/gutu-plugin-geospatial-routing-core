/** Host-plugin contribution for geospatial-routing-core.
 *
 *  Service areas, geofences, ETA estimates, route + distance matrices.
 *
 *  STATUS: scaffold-only. Resources declared; actions/events/jobs/
 *  workflows TODO. Reference implementation lives in
 *  gutu-plugin-entitlements-core. */

import type { HostPlugin } from "@gutu-host/plugin-contract";
import { migrate } from "./db/migrate";
import { geospatialRoutingCoreRoutes } from "./routes/geospatial-routing-core";

export const hostPlugin: HostPlugin = {
  id: "geospatial-routing-core",
  version: "1.0.0",
  manifest: {
    label: "Geospatial Routing",
    description: "Service areas, geofences, ETA estimates, route + distance matrices.",
    icon: "Map",
    vendor: "gutu",
    permissions: ["db.read", "db.write", "audit.write"],
  },
  dependsOn: ["auth-core"],
  resources: [
      "geo.service-areas",
      "geo.geofences",
      "geo.points",
      "geo.routes",
      "geo.eta-estimates",
      "geo.distance-matrices"
  ],
  migrate,
  routes: [
    { mountPath: "/geospatial-routing", router: geospatialRoutingCoreRoutes },
  ],
  health: async () => ({ ok: true }),
};

export * from "./lib";
