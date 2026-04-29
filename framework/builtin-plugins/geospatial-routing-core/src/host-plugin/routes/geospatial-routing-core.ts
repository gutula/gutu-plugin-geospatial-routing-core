/** geospatial-routing-core REST API. */
import { Hono, requireAuth, currentUser, getTenantContext } from "@gutu-host";
import {
  serviceAreaCreate, serviceAreaContains,
  geofenceCreate, pointCreate, routePlan, etaEstimate, distanceMatrixCompute,
} from "../actions";

export const geospatialRoutingCoreRoutes = new Hono();
geospatialRoutingCoreRoutes.use("*", requireAuth);

const tid = (): string => getTenantContext()?.tenantId ?? "default";
const errResp = (e: unknown) => ({
  status: 400,
  body: { error: e instanceof Error ? e.message : String(e), code: "geo/error" },
});

geospatialRoutingCoreRoutes.post("/service-areas", async (c) => {
  try { return c.json(serviceAreaCreate({ tenantId: tid(), actor: currentUser(c).email, ...await c.req.json() }), 201); }
  catch (e) { const r = errResp(e); return c.json(r.body, r.status as 400); }
});

geospatialRoutingCoreRoutes.post("/service-areas/contains", async (c) => {
  try { return c.json(serviceAreaContains({ tenantId: tid(), ...await c.req.json() })); }
  catch (e) { const r = errResp(e); return c.json(r.body, r.status as 400); }
});

geospatialRoutingCoreRoutes.post("/geofences", async (c) => {
  try { return c.json(geofenceCreate({ tenantId: tid(), actor: currentUser(c).email, ...await c.req.json() }), 201); }
  catch (e) { const r = errResp(e); return c.json(r.body, r.status as 400); }
});

geospatialRoutingCoreRoutes.post("/points", async (c) => {
  try { return c.json(pointCreate({ tenantId: tid(), actor: currentUser(c).email, ...await c.req.json() }), 201); }
  catch (e) { const r = errResp(e); return c.json(r.body, r.status as 400); }
});

geospatialRoutingCoreRoutes.post("/routes/plan", async (c) => {
  try { return c.json(routePlan({ tenantId: tid(), actor: currentUser(c).email, ...await c.req.json() })); }
  catch (e) { const r = errResp(e); return c.json(r.body, r.status as 400); }
});

geospatialRoutingCoreRoutes.post("/eta", async (c) => {
  try { return c.json(etaEstimate({ tenantId: tid(), actor: currentUser(c).email, ...await c.req.json() })); }
  catch (e) { const r = errResp(e); return c.json(r.body, r.status as 400); }
});

geospatialRoutingCoreRoutes.post("/distance-matrix", async (c) => {
  try { return c.json(distanceMatrixCompute({ tenantId: tid(), actor: currentUser(c).email, ...await c.req.json() })); }
  catch (e) { const r = errResp(e); return c.json(r.body, r.status as 400); }
});
