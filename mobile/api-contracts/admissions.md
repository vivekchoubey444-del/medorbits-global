# MedOrbits Global — Admissions API Contract

**Document ID:** MO-API-ADM-001  
**Application:** MedOrbits Global  
**Version:** 3.2.2  
**API Base URL:** `https://medorbits.in/api`  
**Contract Version:** 1.0.0  
**Status:** Proposed API Contract  
**Authority:** Backend API

—

## 1. Purpose

This document defines the API contract between the MedOrbits Global mobile application and the admissions backend.

It standardizes:

- Admission programme discovery.
- Admission eligibility.
- Admission enquiries.
- Application creation.
- Application status tracking.
- Admission document requirements.
- Counselling information.
- Admission notifications.
- Admission-related student services.

The backend is the authoritative source for admission records, eligibility decisions, application status and counselling transactions.

**Important:** These endpoint definitions are proposed contracts. They must be reconciled with actual backend routes, controllers, validators and repository implementations before production integration.

—

## 2. API Standards

### 2.1 Base URL

Production:

```text
https://medorbits.in/api
```

All endpoints in this document are relative to this base URL.

### 2.2 HTTP methods

| Method | Purpose |
|—|—|
| GET | Retrieve information |
| POST | Create a resource or execute an operation |
| PATCH | Partially update a resource |
| PUT | Replace a resource where supported |
| DELETE | Delete or cancel a resource where permitted |

### 2.3 Content types

JSON requests:

```http
Content-Type: application/json
Accept: application/json
```

Multipart uploads:

```http
Content-Type: multipart/form-data
```

Do not manually set the multipart boundary. Allow the HTTP client to generate it.

### 2.4 Authentication

Protected endpoints require:

```http
Authorization: Bearer ACCESS_TOKEN
```

Public admission information endpoints may be accessible without authentication.

The backend must determine whether authentication is required for each endpoint.

### 2.5 Request identification

Recommended headers:

```http
X-Request-ID: UNIQUE_REQUEST_ID
X-App-Version: 3.2.2
```

For supported state-changing operations:

```http
Idempotency-Key: UNIQUE_OPERATION_ID
```

Idempotency support must be implemented and documented by the backend before the mobile client relies on it.

—

## 3. Admission Domain Model

The admission domain contains the following primary resources:

```text
Admissions
│
├── Programmes
│   ├── Medical
│   ├── Dental
│   ├── AYUSH
│   ├── Paramedical
│   ├── Nursing
│   └── Other Courses
│
├── Eligibility
│
├── Admission Enquiries
│
├── Applications
│
├── Documents
│
├── Counselling
│
├── Notifications
│
└── Admission Support
```

### 3.1 Resource relationships

```text
Student
  |
  +-— Admission Enquiry
  |
  +-— Application
  |        |
  |        +-— Programme
  |        |
  |        +-— Documents
  |        |
  |        +-— Status History
  |
  +-— Counselling Record
  |
  +-— Notifications
```

A student may have multiple admission enquiries and applications, subject to backend business rules.

—

## 4. Standard Response Envelope

Recommended successful response:

```json
{
  “success”: true,
  “message”: “Request completed successfully”,
  “data”: {},
  “meta”: {
    “requestId”: “req_123456”,
    “timestamp”: “2026-12-18T10:00:00.000Z”
  }
}
```

### 4.1 Error response

```json
{
  “success”: false,
  “message”: “The requested operation could not be completed”,
  “error”: {
    “code”: “ADMISSION_NOT_FOUND”,
    “details”: []
  },
  “meta”: {
    “requestId”: “req_123456”,
    “timestamp”: “2026-12-18T10:00:00.000Z”
  }
}
```

The mobile application should normalize backend errors through the centralized API client.

Do not expose stack traces, database errors or internal infrastructure details to users.

—

# PART I — ADMISSION PROGRAMMES

## 5. List Admission Programmes

**Endpoint**

```http
GET /admissions/programmes
```

**Authentication:** Public or authenticated, as configured by backend policy.

### Query parameters

| Parameter | Type | Required | Description |
|—|—|—|—|
| category | string | No | Course category |
| level | string | No | UG, PG, diploma, etc. |
| country | string | No | Country |
| state | string | No | State |
| search | string | No | Search text |
| page | integer | No | Page number |
| limit | integer | No | Page size |

### Example request

```http
GET /admissions/programmes?category=medical&level=UG&page=1&limit=20
```

### Example response

```json
{
  “success”: true,
  “data”: {
    “items”: [
      {
        “id”: “PRG-MBBS-001”,
        “name”: “Bachelor of Medicine and Bachelor of Surgery”,
        “shortName”: “MBBS”,
        “category”: “medical”,
        “level”: “UG”,
        “duration”: “5.5 years”,
        “description”: “Undergraduate medical education programme”,
        “isActive”: true
      }
    ],
    “pagination”: {
      “page”: 1,
      “limit”: 20,
      “total”: 1,
      “totalPages”: 1
    }
  }
}
```

The duration and programme details must be supplied by the backend and must not be inferred by the mobile application.

—

## 6. Programme Details

**Endpoint**

```http
GET /admissions/programmes/:programmeId
```

**Authentication:** Public or authenticated, according to backend policy.

### Path parameters

| Parameter | Type | Required |
|—|—|—|
| programmeId | string | Yes |

### Example request

```http
GET /admissions/programmes/PRG-MBBS-001
```

### Example response

```json
{
  “success”: true,
  “data”: {
    “id”: “PRG-MBBS-001”,
    “name”: “Bachelor of Medicine and Bachelor of Surgery”,
    “shortName”: “MBBS”,
    “category”: “medical”,
    “level”: “UG”,
    “description”: “Undergraduate medical education programme”,
    “eligibilitySummary”: “See the official eligibility requirements”,
    “isActive”: true
  }
}
```

—

# PART II — ADMISSION ELIGIBILITY

## 7. Check Admission Eligibility

**Endpoint**

```http
POST /admissions/eligibility/check
```

**Authentication:** Required if the result is saved to a student account. Otherwise, public access may be allowed by backend policy.

### Request body

```json
{
  “programmeId”: “PRG-MBBS-001”,
  “academicSession”: “2026-27”,
  “qualification”: {
    “level”: “10+2”,
    “board”: “CBSE”,
    “passingYear”: 2025,
    “subjects”: [
      “Physics”,
      “Chemistry”,
      “Biology”,
      “English”
    ],
    “aggregatePercentage”: 78.5
  },
  “entranceExam”: {
    “name”: “NEET-UG”,
    “year”: 2026,
    “qualified”: true,
    “score”: 520
  },
  “domicile”: {
    “state”: “West Bengal”
  },
  “category”: “GENERAL”
}
```

### Response

```json
{
  “success”: true,
  “data”: {
    “assessmentId”: “ELG-2026-0001”,
    “programmeId”: “PRG-MBBS-001”,
    “academicSession”: “2026-27”,
    “status”: “REQUIRES_REVIEW”,
    “criteria”: [
      {
        “name”: “Academic qualification”,
        “status”: “REVIEW_REQUIRED”,
        “message”: “Academic documents require verification”
      },
      {
        “name”: “Entrance examination”,
        “status”: “REVIEW_REQUIRED”,
        “message”: “Official examination details require verification”
      }
    ],
    “disclaimer”: “This preliminary assessment is not an official admission decision.”
  }
}
```

### Eligibility rules

- The backend must evaluate official eligibility rules.
- The client must not independently approve an applicant.
- Eligibility rules must be associated with the correct academic session.
- Category and domicile rules must be applied according to the relevant authority.
- Missing information must be identified.
- Final eligibility remains subject to official verification.

—

# PART III — ADMISSION ENQUIRIES

## 8. Create Admission Enquiry

**Endpoint**

```http
POST /admissions/enquiries
```

**Authentication:** Required or optional according to backend policy.

### Request body

```json
{
  “programmeId”: “PRG-MBBS-001”,
  “academicSession”: “2026-27”,
  “student”: {
    “fullName”: “Example Student”,
    “email”: “student@example.com”,
    “phone”: “+919876543210”
  },
  “qualification”: {
    “level”: “10+2”,
    “passingYear”: 2025
  },
  “entranceExam”: {
    “name”: “NEET-UG”,
    “year”: 2026
  },
  “preferredState”: “West Bengal”,
  “message”: “I would like admission guidance.”
}
```

### Validation

- Full name is required.
- Contact details must be validated.
- Programme must exist and be active.
- Academic session must be valid.
- Message length must be restricted.
- Consent must be captured where required.
- Duplicate enquiries must be handled according to backend policy.

### Example response

```json
{
  “success”: true,
  “message”: “Admission enquiry submitted”,
  “data”: {
    “enquiryId”: “ENQ-2026-0001”,
    “status”: “RECEIVED”,
    “createdAt”: “2026-12-18T10:00:00.000Z”
  }
}
```

—

## 9. Get Admission Enquiries

**Endpoint**

```http
GET /admissions/enquiries
```

**Authentication:** Required.

Only authorized users may retrieve their own enquiries.

Administrative users may access additional records according to backend permissions.

### Query parameters

| Parameter | Type | Description |
|—|—|—|
| status | string | Enquiry status |
| programmeId | string | Programme filter |
| page | integer | Page |
| limit | integer | Page size |

### Example response

```json
{
  “success”: true,
  “data”: {
    “items”: [
      {
        “enquiryId”: “ENQ-2026-0001”,
        “programmeId”: “PRG-MBBS-001”,
        “status”: “RECEIVED”,
        “createdAt”: “2026-12-18T10:00:00.000Z”
      }
    ],
    “pagination”: {
      “page”: 1,
      “limit”: 20,
      “total”: 1,
      “totalPages”: 1
    }
  }
}
```

—

## 10. Admission Enquiry Details

**Endpoint**

```http
GET /admissions/enquiries/:enquiryId
```

**Authentication:** Required.

The backend must verify enquiry ownership or administrative access.

—

# PART IV — APPLICATION MANAGEMENT

## 11. Create Admission Application

**Endpoint**

```http
POST /admissions/applications
```

**Authentication:** Required.

### Request body

```json
{
  “programmeId”: “PRG-MBBS-001”,
  “academicSession”: “2026-27”,
  “personalDetails”: {
    “fullName”: “Example Student”,
    “dateOfBirth”: “2008-05-10”,
    “email”: “student@example.com”,
    “phone”: “+919876543210”
  },
  “academicDetails”: {
    “qualification”: “10+2”,
    “passingYear”: 2025,
    “aggregatePercentage”: 78.5
  },
  “entranceExam”: {
    “name”: “NEET-UG”,
    “year”: 2026
  },
  “consents”: {
    “privacyPolicyAccepted”: true,
    “informationAccuracyConfirmed”: true
  }
}
```

### Response

```json
{
  “success”: true,
  “message”: “Application created”,
  “data”: {
    “applicationId”: “APP-2026-0001”,
    “status”: “DRAFT”,
    “createdAt”: “2026-12-18T10:00:00.000Z”
  }
}
```

### Application creation rules

- Application must belong to the authenticated user.
- Programme and session must be valid.
- Required fields must be validated.
- Duplicate applications must follow backend policy.
- Consent records must be stored by the backend.
- Application creation must not imply admission approval.

—

## 12. List Student Applications

**Endpoint**

```http
GET /admissions/applications
```

**Authentication:** Required.

### Query parameters

| Parameter | Type | Description |
|—|—|—|
| status | string | Application status |
| academicSession | string | Academic session |
| programmeId | string | Programme |
| page | integer | Page |
| limit | integer | Page size |

### Response

```json
{
  “success”: true,
  “data”: {
    “items”: [
      {
        “applicationId”: “APP-2026-0001”,
        “programmeId”: “PRG-MBBS-001”,
        “academicSession”: “2026-27”,
        “status”: “DRAFT”,
        “updatedAt”: “2026-12-18T10:00:00.000Z”
      }
    ],
    “pagination”: {
      “page”: 1,
      “limit”: 20,
      “total”: 1,
      “totalPages”: 1
    }
  }
}
```

—

## 13. Application Details

**Endpoint**

```http
GET /admissions/applications/:applicationId
```

**Authentication:** Required.

The backend must verify ownership or administrative access.

### Response

```json
{
  “success”: true,
  “data”: {
    “applicationId”: “APP-2026-0001”,
    “programmeId”: “PRG-MBBS-001”,
    “academicSession”: “2026-27”,
    “status”: “DRAFT”,
    “completionPercentage”: 60,
    “createdAt”: “2026-12-18T10:00:00.000Z”,
    “updatedAt”: “2026-12-18T10:00:00.000Z”
  }
}
```

The completion percentage should be calculated by the backend from the actual application requirements.

—

## 14. Update Application

**Endpoint**

```http
PATCH /admissions/applications/:applicationId
```

**Authentication:** Required.

### Example request

```json
{
  “academicDetails”: {
    “passingYear”: 2025,
    “aggregatePercentage”: 79.2
  }
}
```

### Rules

- Only permitted fields may be changed.
- Application ownership must be verified.
- Submitted or locked applications must follow backend amendment rules.
- Sensitive changes must be audited.
- Updates must not silently overwrite newer server data.

—

## 15. Submit Application

**Endpoint**

```http
POST /admissions/applications/:applicationId/submit
```

**Authentication:** Required.

### Request body

```json
{
  “confirmAccuracy”: true,
  “confirmDocumentCompleteness”: true
}
```

### Recommended headers

```http
Idempotency-Key: UNIQUE_OPERATION_ID
```

### Response

```json
{
  “success”: true,
  “message”: “Application submitted successfully”,
  “data”: {
    “applicationId”: “APP-2026-0001”,
    “status”: “SUBMITTED”,
    “submittedAt”: “2026-12-18T10:00:00.000Z”,
    “referenceNumber”: “MO-ADM-2026-0001”
  }
}
```

The backend must reject incomplete, unauthorized or invalid submissions.

A mobile timeout must not be interpreted as proof that submission failed. The client should retrieve application status before attempting another submission.

—

## 16. Application Status

**Endpoint**

```http
GET /admissions/applications/:applicationId/status
```

**Authentication:** Required.

### Recommended status values

```text
DRAFT
SUBMITTED
UNDER_REVIEW
DOCUMENTS_REQUIRED
VERIFICATION_PENDING
ELIGIBLE
INELIGIBLE
SHORTLISTED
OFFERED
ADMITTED
REJECTED
WITHDRAWN
CANCELLED
```

The backend must define the authoritative status enumeration and permitted transitions.

### Example response

```json
{
  “success”: true,
  “data”: {
    “applicationId”: “APP-2026-0001”,
    “status”: “UNDER_REVIEW”,
    “lastUpdatedAt”: “2026-12-18T10:00:00.000Z”,
    “history”: [
      {
        “status”: “SUBMITTED”,
        “changedAt”: “2026-12-17T10:00:00.000Z”
      },
      {
        “status”: “UNDER_REVIEW”,
        “changedAt”: “2026-12-18T10:00:00.000Z”
      }
    ]
  }
}
```

The mobile application must not allow users to set authoritative application statuses.

—

## 17. Withdraw Application

**Endpoint**

```http
POST /admissions/applications/:applicationId/withdraw
```

**Authentication:** Required.

### Request body

```json
{
  “reason”: “Applicant requested withdrawal”
}
```

Withdrawal must be subject to backend business rules.

The backend must verify that the application is eligible for withdrawal and record the operation.

—

# PART V — DOCUMENT REQUIREMENTS

## 18. Get Required Documents

**Endpoint**

```http
GET /admissions/applications/:applicationId/documents/requirements
```

**Authentication:** Required.

### Example response

```json
{
  “success”: true,
  “data”: {
    “applicationId”: “APP-2026-0001”,
    “requirements”: [
      {
        “documentType”: “CLASS_10_MARKSHEET”,
        “label”: “Class 10 marksheet”,
        “required”: true,
        “acceptedFormats”: [
          “application/pdf”,
          “image/jpeg”,
          “image/png”
        ],
        “maxSizeBytes”: 5242880,
        “status”: “PENDING”
      },
      {
        “documentType”: “CLASS_12_MARKSHEET”,
        “label”: “Class 12 marksheet”,
        “required”: true,
        “acceptedFormats”: [
          “application/pdf”,
          “image/jpeg”,
          “image/png”
        ],
        “maxSizeBytes”: 5242880,
        “status”: “PENDING”
      }
    ]
  }
}
```

Requirements must be determined by the programme, academic session and applicable admission authority.

—

## 19. Upload Application Document

**Endpoint**

```http
POST /admissions/applications/:applicationId/documents
```

**Authentication:** Required.

**Content type:** Multipart form data.

### Form fields

| Field | Type | Required |
|—|—|—|
| file | binary | Yes |
| documentType | string | Yes |
| description | string | No |

### Example

```javascript
const formData = new FormData();

formData.append(‘file’, selectedFile);
formData.append(‘documentType’, ‘CLASS_10_MARKSHEET’);

const response = await apiClient.post(
  `/admissions/applications/${applicationId}/documents`,
  formData,
);
```

The API client must not force a JSON content type for this request.

### Response

```json
{
  “success”: true,
  “data”: {
    “documentId”: “DOC-2026-0001”,
    “documentType”: “CLASS_10_MARKSHEET”,
    “status”: “UPLOADED”,
    “uploadedAt”: “2026-12-18T10:00:00.000Z”
  }
}
```

### Security requirements

- Verify application ownership.
- Validate file size.
- Validate file type and content.
- Scan uploaded files for malware.
- Generate safe storage names.
- Store files in protected storage.
- Do not expose internal storage paths.
- Audit upload activity.

—

## 20. List Application Documents

**Endpoint**

```http
GET /admissions/applications/:applicationId/documents
```

**Authentication:** Required.

### Example response

```json
{
  “success”: true,
  “data”: {
    “items”: [
      {
        “documentId”: “DOC-2026-0001”,
        “documentType”: “CLASS_10_MARKSHEET”,
        “status”: “UNDER_VERIFICATION”,
        “uploadedAt”: “2026-12-18T10:00:00.000Z”
      }
    ]
  }
}
```

Do not return public storage URLs for private student documents.

—

## 21. Delete Application Document

**Endpoint**

```http
DELETE /admissions/applications/:applicationId/documents/:documentId
```

**Authentication:** Required.

Deletion must follow application state, ownership, retention and audit requirements.

The backend may reject deletion after submission or verification has started.

—

# PART VI — COUNSELLING

## 22. List Counselling Sessions

**Endpoint**

```http
GET /admissions/counselling/sessions
```

**Authentication:** Public or authenticated, as configured by backend policy.

### Query parameters

| Parameter | Type | Description |
|—|—|—|
| programmeId | string | Programme |
| academicSession | string | Academic session |
| state | string | State |
| authority | string | Counselling authority |
| status | string | Session status |

### Example response

```json
{
  “success”: true,
  “data”: {
    “items”: [
      {
        “sessionId”: “COUN-2026-001”,
        “name”: “Medical UG Counselling”,
        “programmeId”: “PRG-MBBS-001”,
        “academicSession”: “2026-27”,
        “authority”: “STATE_COUNSELLING_AUTHORITY”,
        “status”: “SCHEDULED”
      }
    ]
  }
}
```

Counselling information must be sourced from verified official notices and the relevant counselling authority.

—

## 23. Counselling Session Details

**Endpoint**

```http
GET /admissions/counselling/sessions/:sessionId
```

**Authentication:** Public or authenticated, according to backend policy.

### Example response

```json
{
  “success”: true,
  “data”: {
    “sessionId”: “COUN-2026-001”,
    “name”: “Medical UG Counselling”,
    “academicSession”: “2026-27”,
    “status”: “SCHEDULED”,
    “officialWebsite”: “https://example.gov.in”,
    “lastVerifiedAt”: “2026-12-18T10:00:00.000Z”
  }
}
```

The example domain is illustrative and must be replaced with a verified official source.

—

## 24. Register for Counselling Assistance

**Endpoint**

```http
POST /admissions/counselling/assistance
```

**Authentication:** Required.

### Request body

```json
{
  “sessionId”: “COUN-2026-001”,
  “applicationId”: “APP-2026-0001”,
  “assistanceType”: “COUNSELLING_GUIDANCE”,
  “message”: “I need help understanding the counselling process.”
}
```

### Response

```json
{
  “success”: true,
  “data”: {
    “requestId”: “CA-2026-0001”,
    “status”: “RECEIVED”,
    “createdAt”: “2026-12-18T10:00:00.000Z”
  }
}
```

The backend must enforce user ownership and staff assignment permissions.

—

# PART VII — NOTIFICATIONS

## 25. Admission Notifications

**Endpoint**

```http
GET /admissions/notifications
```

**Authentication:** Required.

### Query parameters

| Parameter | Type | Description |
|—|—|—|
| unreadOnly | boolean | Return unread records |
| page | integer | Page |
| limit | integer | Page size |

### Example response

```json
{
  “success”: true,
  “data”: {
    “items”: [
      {
        “notificationId”: “NOT-2026-001”,
        “title”: “Application status updated”,
        “message”: “Your application is now under review.”,
        “type”: “APPLICATION_STATUS”,
        “read”: false,
        “createdAt”: “2026-12-18T10:00:00.000Z”
      }
    ]
  }
}
```

Notifications must not contain sensitive document details or credentials.

—

## 26. Mark Notification as Read

**Endpoint**

```http
PATCH /admissions/notifications/:notificationId/read
```

**Authentication:** Required.

### Response

```json
{
  “success”: true,
  “message”: “Notification marked as read”
}
```

The backend must verify notification ownership.

—

# PART VIII — ENUMERATIONS

## 27. Programme Categories

Recommended values:

```text
MEDICAL
DENTAL
AYUSH
NURSING
PARAMEDICAL
PHARMACY
ENGINEERING
MANAGEMENT
OTHER
```

The backend must publish the authoritative category list.

## 28. Application Statuses

Recommended values:

```text
DRAFT
SUBMITTED
UNDER_REVIEW
DOCUMENTS_REQUIRED
VERIFICATION_PENDING
ELIGIBLE
INELIGIBLE
SHORTLISTED
OFFERED
ADMITTED
REJECTED
WITHDRAWN
CANCELLED
```

## 29. Document Statuses

```text
PENDING
UPLOADED
UNDER_VERIFICATION
VERIFIED
REJECTED
RESUBMISSION_REQUIRED
DELETED
```

## 30. Enquiry Statuses

```text
RECEIVED
ASSIGNED
IN_PROGRESS
FOLLOW_UP_REQUIRED
RESOLVED
CLOSED
CANCELLED
```

These enumerations are proposed. The backend must define the final values and transitions.

—

# PART IX — VALIDATION AND ERRORS

## 31. Standard HTTP Status Codes

| HTTP status | Meaning |
|—|—|
| 200 | Successful request |
| 201 | Resource created |
| 202 | Accepted for asynchronous processing |
| 204 | Successful operation without response body |
| 400 | Invalid request |
| 401 | Authentication required |
| 403 | Access denied |
| 404 | Resource not found |
| 409 | Conflict |
| 413 | Payload too large |
| 415 | Unsupported media type |
| 422 | Validation failed |
| 429 | Rate limit exceeded |
| 500 | Internal server error |
| 502 | Upstream service error |
| 503 | Service unavailable |
| 504 | Gateway timeout |

## 32. Admission Error Codes

Recommended codes:

```text
ADMISSION_NOT_FOUND
PROGRAMME_NOT_FOUND
PROGRAMME_INACTIVE
ACADEMIC_SESSION_INVALID
ELIGIBILITY_CHECK_FAILED
ELIGIBILITY_REVIEW_REQUIRED
ENQUIRY_NOT_FOUND
APPLICATION_NOT_FOUND
APPLICATION_ALREADY_EXISTS
APPLICATION_NOT_EDITABLE
APPLICATION_INCOMPLETE
APPLICATION_ALREADY_SUBMITTED
APPLICATION_SUBMISSION_CONFLICT
APPLICATION_WITHDRAWAL_NOT_ALLOWED
DOCUMENT_REQUIRED
DOCUMENT_INVALID
DOCUMENT_TOO_LARGE
DOCUMENT_TYPE_NOT_ALLOWED
DOCUMENT_UPLOAD_FAILED
DOCUMENT_ACCESS_DENIED
COUNSELLING_SESSION_NOT_FOUND
COUNSELLING_REGISTRATION_CLOSED
ADMISSION_VALIDATION_FAILED
```

The backend must document its actual error-code catalogue.

—

## 33. Pagination

Recommended request:

```http
GET /admissions/applications?page=1&limit=20
```

Recommended response:

```json
{
  “page”: 1,
  “limit”: 20,
  “total”: 100,
  “totalPages”: 5
}
```

Requirements:

- Enforce maximum page size.
- Validate page numbers.
- Use stable sorting.
- Prevent unauthorized record enumeration.
- Avoid returning unnecessary personal information.

—

## 34. Date and Time Standards

- Use ISO 8601 timestamps.
- Use UTC for server timestamps.
- Return explicit timezone information.
- Distinguish dates from timestamps.
- Use `YYYY-MM-DD` for date-only values.
- Do not assume the device timezone is the admission authority’s timezone.

Admission deadlines must include their authoritative timezone and source.

—

# PART X — MOBILE INTEGRATION

## 35. Centralized API Client

Source:

```text
src/api-client.js
```

All admission requests should use the centralized API client.

Example:

```javascript
import { apiClient } from ‘../api-client.js’;

export const admissionsApi = {
  getProgrammes(params = {}) {
    return apiClient.get(‘/admissions/programmes’, { params });
  },

  getProgramme(programmeId) {
    return apiClient.get(
      `/admissions/programmes/${encodeURIComponent(programmeId)}`,
    );
  },

  checkEligibility(payload) {
    return apiClient.post(
      ‘/admissions/eligibility/check’,
      payload,
    );
  },

  createEnquiry(payload) {
    return apiClient.post(‘/admissions/enquiries’, payload);
  },

  getApplications(params = {}) {
    return apiClient.get(‘/admissions/applications’, { params });
  },

  getApplication(applicationId) {
    return apiClient.get(
      `/admissions/applications/${encodeURIComponent(applicationId)}`,
    );
  },

  createApplication(payload) {
    return apiClient.post(‘/admissions/applications’, payload);
  },

  updateApplication(applicationId, payload) {
    return apiClient.patch(
      `/admissions/applications/${encodeURIComponent(applicationId)}`,
      payload,
    );
  },

  submitApplication(applicationId, payload) {
    return apiClient.post(
      `/admissions/applications/${encodeURIComponent(applicationId)}/submit`,
      payload,
    );
  },

  getApplicationStatus(applicationId) {
    return apiClient.get(
      `/admissions/applications/${encodeURIComponent(applicationId)}/status`,
    );
  },
};
```

This example assumes the API client accepts the documented method signatures and that the backend implements these routes.

Do not duplicate authentication or token management inside the admissions service.

—

## 36. Data Mapping

The mobile application should map API responses into application-level models.

Recommended mapping:

```text
Backend Response
       |
       v
API Client
       |
       v
Admissions Service
       |
       v
Response Validation
       |
       v
Application Model
       |
       v
UI / State Management
```

Do not bind raw backend records directly to sensitive UI workflows without validating the response shape.

—

## 37. Security Requirements

Admission endpoints must enforce:

- Authentication for protected resources.
- User ownership checks.
- Role-based administrative access.
- Input validation.
- Rate limiting.
- Safe error responses.
- Audit logging.
- Document access control.
- Idempotency for eligible submissions.
- Server-side eligibility decisions.

### Sensitive data

Do not place the following in:

- URLs.
- Analytics events.
- Diagnostic logs.
- Unencrypted local storage.
- Push notification content.

Sensitive data includes identity numbers, credentials, academic records and private document information.

—

## 38. API Testing Requirements

### Programme tests

- [ ] List programmes.
- [ ] Filter programmes.
- [ ] Search programmes.
- [ ] Retrieve programme details.
- [ ] Handle inactive programmes.

### Eligibility tests

- [ ] Valid eligibility request.
- [ ] Invalid qualification.
- [ ] Missing examination details.
- [ ] Invalid academic session.
- [ ] Category validation.
- [ ] Preliminary result disclaimer.

### Enquiry tests

- [ ] Create enquiry.
- [ ] Invalid contact information.
- [ ] Duplicate enquiry.
- [ ] Retrieve own enquiries.
- [ ] Reject unauthorized enquiry access.

### Application tests

- [ ] Create application.
- [ ] Update draft.
- [ ] Submit application.
- [ ] Prevent duplicate submission.
- [ ] Retrieve application status.
- [ ] Reject unauthorized access.
- [ ] Enforce withdrawal rules.

### Document tests

- [ ] Upload valid file.
- [ ] Reject invalid file.
- [ ] Enforce file size.
- [ ] Verify ownership.
- [ ] Verify malware scanning.
- [ ] Reject unauthorized download.
- [ ] Test deletion restrictions.

### Counselling tests

- [ ] Retrieve sessions.
- [ ] Retrieve session details.
- [ ] Register for assistance.
- [ ] Reject closed sessions.
- [ ] Verify ownership.

—

## 39. Backend Implementation Mapping

Before integration, map every proposed endpoint to the backend.

| API area | Required backend component |
|—|—|
| Programmes | Programme routes, controller, service, repository |
| Eligibility | Eligibility routes, controller, validator, service |
| Enquiries | Enquiry routes, controller, validator, repository |
| Applications | Application routes, controller, validator, repository |
| Documents | Document routes, controller, storage service |
| Counselling | Counselling routes, controller, service |
| Notifications | Notification routes, controller, repository |

For each endpoint, record:

- Actual route.
- HTTP method.
- Controller handler.
- Validation schema.
- Authentication requirement.
- Authorization policy.
- Response schema.
- Error codes.
- Test coverage.

Do not assume that an endpoint exists because it appears in this contract.

—

## 40. Contract Governance

Any change to the admissions API must be reviewed for:

- Backward compatibility.
- Mobile application compatibility.
- Validation changes.
- Authorization impact.
- Data migration.
- Error response changes.
- Document security.
- Academic session changes.

Breaking changes should use an explicitly versioned API strategy or a controlled migration plan.

Recommended contract version:

```text
1.0.0
```

—

## 41. Implementation Status

| Capability | Contract status |
|—|—|
| Programme discovery | Proposed |
| Programme details | Proposed |
| Eligibility assessment | Proposed |
| Admission enquiries | Proposed |
| Application creation | Proposed |
| Application updates | Proposed |
| Application submission | Proposed |
| Application tracking | Proposed |
| Document requirements | Proposed |
| Document upload | Proposed |
| Counselling information | Proposed |
| Counselling assistance | Proposed |
| Admission notifications | Proposed |

This contract does not establish that the backend routes or corresponding mobile workflows exist.

—

## 42. Final Integration Rules

1. Use the centralized API client.
2. Keep admission business rules on the backend.
3. Use server-side eligibility decisions.
4. Enforce ownership for every private application resource.
5. Protect all student documents.
6. Use idempotency for eligible state-changing operations.
7. Validate API responses.
8. Handle timeouts without assuming that submissions failed.
9. Use official sources for admission deadlines and counselling information.
10. Keep endpoint definitions synchronized with actual backend implementation.

—

**Document Owner:** MedOrbits Global Engineering  
**Document Version:** 3.2.2  
**Contract Version:** 1.0.0  
**Status:** Proposed API Contract  
**Review:** Required before backend integration and production release
