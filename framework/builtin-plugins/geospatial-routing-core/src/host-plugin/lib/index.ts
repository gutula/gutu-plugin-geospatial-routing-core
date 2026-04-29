/** Cross-plugin API surface for geospatial-routing-core. */
export {
  serviceAreaCreate, serviceAreaContains,
  geofenceCreate, pointCreate,
  routePlan, etaEstimate, distanceMatrixCompute,
  isServiceable, haversine, pointInPolygon,
  ServiceAreaCreateSchema, ServiceAreaContainsSchema,
  GeofenceCreateSchema, PointCreateSchema,
  RoutePlanSchema, EtaEstimateSchema, DistanceMatrixComputeSchema,
  type CommandResult,
} from "../actions";
