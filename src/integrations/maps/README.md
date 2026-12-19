# MedOrbits — Maps Integration Documentation

**Directory:** `/src/integrations/maps/`  
**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Runtime:** Node.js >= 22.19.0  
**Module System:** ES Modules (ESM)  
**Integration Type:** Maps, Geolocation, Places and Directions

—

## 1. Purpose

The maps integration provides a centralized interface for location-related functionality across MedOrbits.

It supports:

- Medical college and university locations.
- Hospital and healthcare institution locations.
- Educational institution discovery.
- Location-based college search.
- Distance and travel-time calculations.
- Directions and route information.
- Student service locations.
- Consultancy office locations.
- Location visualization.
- Geographic search and filtering.
- Optional geocoding and reverse geocoding.

The integration must isolate external maps providers from the core application.

**Architecture principle:** The actual repository implementation is the source of truth. This documentation defines the intended integration architecture and does not imply that a provider, API key, or endpoint is already configured.

—

## 2. Architecture

Use a provider-neutral integration layer.

```text
src/
└── integrations/
    └── maps/
        ├── README.md
        ├── maps.config.js
        ├── maps.constants.js
        ├── maps.errors.js
        ├── maps.provider.js
        ├── maps.factory.js
        ├── maps.service.js
        ├── maps.validator.js
        ├── maps.utils.js
        │
        ├── providers/
        │   ├── google-maps.provider.js
        │   ├── mapbox.provider.js
        │   ├── openstreetmap.provider.js
        │   └── README.md
        │
        └── schemas/
            ├── coordinates.schema.js
            ├── place.schema.js
            ├── route.schema.js
            └── README.md
```

Create only the files required by implemented functionality.

Do not create duplicate provider implementations or configuration files if equivalent modules already exist elsewhere.

—

## 3. Supported Provider Architecture

The integration should support replaceable provider adapters.

### 3.1 Google Maps Platform

Potential capabilities:

- Maps JavaScript API.
- Places API.
- Geocoding API.
- Routes API.
- Place details.
- Distance calculations.

Official documentation:

https://developers.google.com/maps/documentation

### 3.2 Mapbox

Potential capabilities:

- Interactive maps.
- Geocoding.
- Search.
- Directions.
- Route visualization.
- Geographic data services.

Official documentation:

https://docs.mapbox.com/

### 3.3 OpenStreetMap

Potential capabilities:

- Open geographic map data.
- Map visualization through compatible rendering libraries.
- Location lookup through compatible geocoding services.
- Route calculation through compatible routing services.

Official website:

https://www.openstreetmap.org/

Important:

OpenStreetMap is geographic data, not a single universal geocoding, tile, or routing API.

Use compatible services and comply with their individual usage policies, attribution requirements, and rate limits.

—

## 4. Provider Selection

The active provider must be selected through validated environment configuration.

Example:

```env
MAPS_ENABLED=true
MAPS_PROVIDER=google
MAPS_DEFAULT_COUNTRY=IN
MAPS_LANGUAGE=en
MAPS_REQUEST_TIMEOUT_MS=10000
MAPS_CACHE_TTL=3600
```

Possible provider identifiers:

```text
google
mapbox
openstreetmap
```

These identifiers are architectural conventions. They must match the actual adapter implementation.

### Configuration requirements

- Keep provider credentials outside source code.
- Validate required environment variables at startup.
- Do not expose private API credentials to browser clients.
- Use separate credentials for development and production.
- Restrict API keys by application, API, domain, or server IP where supported.
- Apply request timeouts.
- Respect provider rate limits.
- Support disabling maps integration without breaking unrelated application functionality.

Browser-visible map keys, where required, must be separately restricted and must never contain server-side secrets.

—

## 5. Core Responsibilities

### 5.1 Map rendering

Display geographic locations for:

- Medical colleges.
- Universities.
- Hospitals.
- Educational institutions.
- Consultancy offices.
- Student service centers.
- Other approved public locations.

Map rendering should be implemented in the frontend using an appropriate map SDK or library.

The backend should provide validated location data and authorized API operations.

### 5.2 Geocoding

Convert a verified address into geographic coordinates.

Example:

```javascript
{
  address: “Example Medical College, Kolkata, India”
}
```

Expected normalized result:

```json
{
  “latitude”: 22.5726,
  “longitude”: 88.3639,
  “formattedAddress”: “Verified address”,
  “provider”: “google”
}
```

The coordinates above are illustrative and must not be treated as a verified college location.

### 5.3 Reverse geocoding

Convert geographic coordinates into an address representation.

Requirements:

- Validate coordinate ranges.
- Avoid unnecessary requests.
- Respect user consent and privacy.
- Do not treat approximate results as verified postal addresses.

### 5.4 Places and location search

Support discovery of:

- Medical colleges.
- Universities.
- Hospitals.
- Educational institutions.
- Student services.
- Other approved categories.

Search results should contain normalized location data and provider attribution where required.

Do not assume that a place returned by an external provider has been verified by MedOrbits.

### 5.5 Directions and routing

Support route requests where the configured provider offers routing functionality.

Potential travel modes:

- Driving.
- Walking.
- Cycling.
- Public transportation.

A routing adapter must document unsupported modes rather than silently substituting another mode.

—

## 6. Standard Geographic Data Format

All provider responses should be normalized before entering application services.

### 6.1 Coordinates

```json
{
  “latitude”: 22.5726,
  “longitude”: 88.3639
}
```

Validation rules:

| Field | Type | Valid range |
|—|—|—|
| latitude | number | -90 to 90 |
| longitude | number | -180 to 180 |

Use WGS 84 coordinates unless a specific provider requires another documented coordinate reference system.

### 6.2 Place representation

```json
{
  “id”: “place-example-001”,
  “name”: “Example Medical College”,
  “category”: “medical_college”,
  “address”: {
    “line1”: “Example Road”,
    “city”: “Kolkata”,
    “state”: “West Bengal”,
    “postalCode”: “700000”,
    “country”: “India”
  },
  “coordinates”: {
    “latitude”: 22.5726,
    “longitude”: 88.3639
  },
  “source”: {
    “provider”: “example”,
    “externalId”: null,
    “verified”: false,
    “lastVerifiedAt”: null
  }
}
```

All values are illustrative.

### 6.3 Route representation

```json
{
  “origin”: {
    “latitude”: 22.5726,
    “longitude”: 88.3639
  },
  “destination”: {
    “latitude”: 22.5727,
    “longitude”: 88.3638
  },
  “mode”: “driving”,
  “distanceMeters”: 1500,
  “durationSeconds”: 600,
  “provider”: “example”
}
```

Do not invent route distances or travel times. These values must originate from an actual routing response.

—

## 7. Provider Interface

Each provider adapter should implement a consistent contract.

Recommended operations:

| Method | Responsibility |
|—|—|
| `geocode()` | Address to coordinates |
| `reverseGeocode()` | Coordinates to address |
| `searchPlaces()` | Search geographic places |
| `getPlaceDetails()` | Retrieve place information |
| `getDirections()` | Calculate directions |
| `calculateDistance()` | Calculate supported distance information |

Provider-specific methods should remain private to their adapters unless deliberately exposed through a documented capability interface.

### Example provider contract

```javascript
export class MapsProvider {
  async geocode() {
    throw new Error(‘geocode() is not implemented.’);
  }

  async reverseGeocode() {
    throw new Error(‘reverseGeocode() is not implemented.’);
  }

  async searchPlaces() {
    throw new Error(‘searchPlaces() is not implemented.’);
  }

  async getPlaceDetails() {
    throw new Error(‘getPlaceDetails() is not implemented.’);
  }

  async getDirections() {
    throw new Error(‘getDirections() is not implemented.’);
  }
}
```

This is an architectural example, not a claim that the class already exists.

—

## 8. Service Layer

The maps service should coordinate:

- Provider selection.
- Input validation.
- Provider invocation.
- Response normalization.
- Error translation.
- Caching.
- Logging.
- Rate-limit handling.

Suggested interface:

```javascript
export class MapsService {
  constructor(provider, options = {}) {
    this.provider = provider;
    this.options = options;
  }

  async geocode(address) {
    return this.provider.geocode(address);
  }

  async reverseGeocode(coordinates) {
    return this.provider.reverseGeocode(coordinates);
  }

  async searchPlaces(query, options = {}) {
    return this.provider.searchPlaces(query, options);
  }

  async getDirections(request) {
    return this.provider.getDirections(request);
  }
}
```

Production implementations should include input validation, error normalization, response validation, and request timeouts.

—

## 9. College and University Integration

Maps functionality may be connected to MedOrbits education modules.

Potential use cases:

- Display college locations on college profile pages.
- Show nearby medical colleges.
- Search universities by city or state.
- Display hospitals associated with educational institutions.
- Provide directions to verified campuses.
- Filter institutions geographically.

### Data ownership

The college or university repository remains responsible for authoritative institutional records.

The maps provider supplies geographic information and does not become the source of truth for admission eligibility, fees, recognition, or institutional status.

Maintain verification metadata for institution addresses and coordinates.

—

## 10. Frontend Integration

The frontend may use a compatible map rendering library.

Responsibilities include:

- Map initialization.
- Marker rendering.
- Clustering large marker collections.
- Map controls.
- Search interaction.
- Location selection.
- Responsive display.
- Accessible alternatives to map-only navigation.

### Frontend requirements

- Load map SDKs only on pages that require them.
- Avoid unnecessary map initialization.
- Provide a textual location list alongside maps.
- Use descriptive labels for markers.
- Ensure keyboard accessibility where supported.
- Provide a fallback when maps fail to load.
- Avoid embedding private server credentials in browser bundles.

A map must not be the only way users can access important location information.

—

## 11. Caching

Cache suitable geographic responses when permitted by the provider’s terms.

Potential cache candidates:

- Verified institution coordinates.
- Public institution addresses.
- Non-personal place information.
- Public geocoding results where permitted.

Avoid caching:

- Precise user location histories.
- Sensitive student movements.
- Private residential addresses.
- Personal travel histories.
- Location data beyond the retention period required by the feature.

Use the central cache configuration where available:

`/src/config/cache.config.js`

Cache keys should include the provider, operation, and normalized query where appropriate.

Cache expiration must follow provider licensing and data-retention requirements.

—

## 12. Security and Privacy

Location information can be sensitive.

All map-related features must follow these requirements:

1. Obtain user permission before accessing device geolocation.
2. Request location only when needed.
3. Explain why location access is required.
4. Avoid collecting continuous location histories by default.
5. Never expose private API credentials.
6. Validate coordinates and geographic inputs.
7. Apply server-side authorization to private location records.
8. Avoid logging exact user coordinates unnecessarily.
9. Restrict access to private addresses.
10. Use HTTPS.
11. Apply request rate limits.
12. Protect location endpoints against abuse.
13. Respect provider terms and privacy requirements.
14. Provide a manual address or search alternative.

Do not assume that a user’s browser permission grants permission for unrelated location tracking.

—

## 13. Error Handling

Use centralized MedOrbits error handling.

Potential error codes:

```text
MAPS_PROVIDER_UNAVAILABLE
MAPS_CONFIGURATION_ERROR
MAPS_INVALID_COORDINATES
MAPS_INVALID_ADDRESS
MAPS_PLACE_NOT_FOUND
MAPS_GEOCODING_FAILED
MAPS_ROUTING_FAILED
MAPS_RATE_LIMIT_EXCEEDED
MAPS_REQUEST_TIMEOUT
MAPS_UNSUPPORTED_OPERATION
```

Errors must:

- Have consistent machine-readable codes.
- Avoid exposing provider credentials.
- Avoid returning raw provider responses to clients.
- Preserve safe request correlation identifiers.
- Be logged with appropriate operational context.

Provider-specific error messages should be translated into stable application errors.

—

## 14. Logging and Monitoring

Record useful operational information:

- Provider identifier.
- Operation type.
- Request duration.
- Success or failure.
- Provider response status.
- Rate-limit events.
- Timeout events.
- Cache hit or miss where appropriate.

Do not log:

- API keys.
- Authorization headers.
- User location histories.
- Private residential addresses.
- Unnecessary exact coordinates.
- Sensitive personal information.

Monitor provider availability, error rates, latency, and request consumption.

—

## 15. Testing Strategy

### Unit tests

Test:

- Coordinate validation.
- Address validation.
- Provider interface compliance.
- Response normalization.
- Error conversion.
- Cache key generation.
- Provider configuration.

### Integration tests

Test:

- Provider connectivity.
- Geocoding.
- Reverse geocoding.
- Place search.
- Place details.
- Route calculation.
- Timeout behavior.
- Rate-limit handling.

Use mocked provider responses for deterministic automated tests.

### Security tests

Test:

- Invalid coordinates.
- Malformed addresses.
- API key exposure.
- Unauthorized location access.
- Excessive request rates.
- Sensitive location logging.
- Invalid provider responses.

Do not make automated tests depend on a live commercial API unless explicitly configured for a controlled integration-test environment.

—

## 16. Environment Variables

Recommended configuration:

```env
# General
MAPS_ENABLED=false
MAPS_PROVIDER=google
MAPS_DEFAULT_COUNTRY=IN
MAPS_LANGUAGE=en

# Timeouts
MAPS_REQUEST_TIMEOUT_MS=10000

# Caching
MAPS_CACHE_ENABLED=true
MAPS_CACHE_TTL=3600

# Google Maps
GOOGLE_MAPS_API_KEY=

# Mapbox
MAPBOX_ACCESS_TOKEN=

# OpenStreetMap-compatible services
OSM_GEOCODING_ENDPOINT=
OSM_ROUTING_ENDPOINT=
OSM_TILE_ENDPOINT=
```

These are proposed variable names.

Do not populate them with real credentials in source-controlled files.

Provider configuration must be validated against the selected adapter.

—

## 17. Dependency Management

Install only the provider SDKs required by the actual implementation.

Possible integrations include:

- Google Maps Platform SDKs.
- Mapbox SDKs.
- Leaflet for browser map rendering.
- Compatible routing and geocoding clients.

Do not install all provider SDKs simply because they are listed in this documentation.

Keep frontend rendering dependencies separate from backend provider clients wherever possible.

—

## 18. Deployment Checklist

Before deploying maps functionality:

- [ ] Maps provider is explicitly configured.
- [ ] Required credentials are supplied securely.
- [ ] API keys have appropriate restrictions.
- [ ] Provider usage limits are configured.
- [ ] Request timeouts are implemented.
- [ ] Rate limiting is enabled.
- [ ] Provider responses are normalized.
- [ ] Coordinate validation is implemented.
- [ ] Location permissions are respected.
- [ ] Private location records are protected.
- [ ] Cache behavior follows provider terms.
- [ ] Map attribution is displayed where required.
- [ ] Accessible textual alternatives are provided.
- [ ] Fallback behavior works when maps are unavailable.
- [ ] Unit and integration tests are executed.
- [ ] Production logging excludes sensitive location data.

—

## 19. Documentation Maintenance

Update this document whenever:

- A new maps provider is integrated.
- Provider capabilities change.
- Configuration variables change.
- Provider adapters are added or removed.
- Geographic response schemas change.
- Security or privacy requirements change.
- Caching policies change.

Keep provider-specific documentation inside:

`/src/integrations/maps/providers/`

Keep shared integration contracts inside:

`/src/integrations/maps/`

—

## 20. Final Architecture Principle

The MedOrbits maps integration must remain provider-neutral, secure, privacy-conscious, and replaceable.

The core application must not depend directly on a commercial maps SDK.

Provider adapters must normalize external responses into stable MedOrbits data structures.

Institutional records must remain governed by the MedOrbits education data layer.

User location must be collected only when required and with appropriate permission.

This documentation defines the intended architecture. It does not imply that any provider, API key, SDK, endpoint, or production maps service has already been configured.

—

**Document:** Maps Integration Documentation  
**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Status:** Integration Architecture Guidelines
