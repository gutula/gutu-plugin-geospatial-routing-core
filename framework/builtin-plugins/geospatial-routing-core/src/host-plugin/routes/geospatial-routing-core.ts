/** geospatial-routing-core REST API — placeholder.
 *
 *  TODO: implement routes for the actions listed in
 *  docs/internet-products/01-todo.md §1.x for this plugin. */

import { Hono, requireAuth } from "@gutu-host";

export const geospatialRoutingCoreRoutes = new Hono();
geospatialRoutingCoreRoutes.use("*", requireAuth);

geospatialRoutingCoreRoutes.get("/", (c) => c.json({
  plugin: "geospatial-routing-core",
  status: "scaffold",
  resources: ["geo.service-areas","geo.geofences","geo.points","geo.routes","geo.eta-estimates","geo.distance-matrices"],
}));
