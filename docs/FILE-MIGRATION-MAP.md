# Repository migration map

| Existing area | Status in this package | Rule |
|---|---|---|
| `server.js` | Active public web gateway | Serves website and proxies same-origin `/api/*` requests to `API_ORIGIN`. |
| `api/` | Active account/payment API | Canonical auth and Razorpay API service; CommonJS isolated by `api/package.json`. |
| `src/` | Retained legacy/domain foundation | Do not mount wholesale. Former `src/server.js` is archived at `legacy/src-server-reference.js`; port individual domains after tests and authorization review. |
| `database/postgresql/migrations/` | Canonical | Only migration directory used by `api/scripts/migrate.js`. |
| `database/legacy/` | Archived | MySQL adapter/migrations are reference-only; never run in production. |
| `account/` | Active frontend pages | Existing login/register/verification/forgot/reset/checkout pages retained and connected to API routes where implemented. |
| `admin/` | UI retained; privileged API not fully certified | Treat as unavailable for production administration until backend authorization is implemented and tested. |
| `assets/` | Active shared assets | Existing CSS/JS/data preserved; keep auth scripts aligned with API contracts. |
| `scripts/`, `tools/` | Retained automation | Run audit/validation in read-only mode first; destructive repair scripts require review. |
| `.github/` | Retained workflows | Review permissions and secrets before enabling production deployment. |

## Removal policy

No broad source directory was deleted as part of this correction. Competing MySQL files are isolated under `database/legacy/` rather than destroyed. Duplicate route/service files must be removed only after import/reference analysis and migration tests.
