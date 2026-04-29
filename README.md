# Geospatial Routing

Service areas, geofences, ETA estimates, route + distance matrices.

**Status**: scaffold-only. Resources are declared and the plugin loads
into HOST_PLUGINS, but actions/events/jobs/workflows are TODOs. See
[docs/internet-products/01-todo.md](../../docs/internet-products/01-todo.md)
for per-plugin acceptance criteria.

## Resources

- `geo.service-areas`
- `geo.geofences`
- `geo.points`
- `geo.routes`
- `geo.eta-estimates`
- `geo.distance-matrices`

## Hard dependencies

- `auth-core`

## Author guide

Use `gutu-plugin-entitlements-core` as the canonical reference. Mirror
its structure: actions/, events/, jobs/, services/, tests/. Every action
returns `CommandResult<T>`; every state change emits a domain event via
`recordAudit`.
