# MedOrbits API Documentation

## Overview

The MedOrbits API provides endpoints for:
- User management
- College information
- Applications
- Notifications
- Documents

## Base URL

```
https://api.medorbits.com/v1
```

## Authentication

Include Authorization header:
```
Authorization: Bearer <token>
```

## Endpoints

See individual sections for detailed endpoint documentation.

### Users
- GET /users/:id
- POST /users
- PUT /users/:id
- DELETE /users/:id

### Colleges
- GET /colleges
- GET /colleges/:id
- POST /colleges
- PUT /colleges/:id

### Applications
- GET /applications
- POST /applications
- GET /applications/:id
- PUT /applications/:id

### Notifications
- GET /notifications
- POST /notifications/:id/read

## Error Handling

All errors follow standard HTTP status codes and include error messages.

## Rate Limiting

API requests are rate-limited to prevent abuse.
See headers for current rate limit status.
