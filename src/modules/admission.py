“””
MedOrbits Admission Module
Version: 3.2.2

Provides admission workflow utilities, validation, status transitions,
eligibility checks, and structured admission data handling.

This module does not replace official admission rules or counselling
authority decisions.
“””

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import date, datetime, timezone
from enum import Enum
from typing import Any, Iterable
import re
import uuid


class AdmissionStatus(str, Enum):
    DRAFT = “draft”
    SUBMITTED = “submitted”
    UNDER_REVIEW = “under_review”
    DOCUMENT_VERIFICATION = “document_verification”
    APPROVED = “approved”
    REJECTED = “rejected”
    WAITLISTED = “waitlisted”
    CANCELLED = “cancelled”


class AdmissionError(Exception):
    “””Base exception for admission operations.”””

    def __init__(
        self,
        message: str,
        code: str = “ADMISSION_ERROR”,
    ) -> None:
        super().__init__(message)
        self.code = code


class AdmissionValidationError(AdmissionError):
    “””Raised when admission data fails validation.”””

    def __init__(self, message: str) -> None:
        super().__init__(message, “ADMISSION_VALIDATION_ERROR”)


class AdmissionTransitionError(AdmissionError):
    “””Raised when an invalid status transition is requested.”””

    def __init__(self, message: str) -> None:
        super().__init__(message, “ADMISSION_TRANSITION_ERROR”)


@dataclass(frozen=True)
class AdmissionConfig:
    minimum_age: int = 17
    maximum_name_length: int = 120
    application_id_prefix: str = “ADM”
    supported_levels: tuple[str, ...] = (
        “undergraduate”,
        “postgraduate”,
        “diploma”,
        “doctoral”,
    )


@dataclass
class AdmissionApplication:
    applicant_id: str
    course_id: str
    applicant_name: str
    email: str
    date_of_birth: date
    status: AdmissionStatus = AdmissionStatus.DRAFT
    application_id: str = field(default_factory=lambda: str(uuid.uuid4()))
    phone: str | None = None
    admission_level: str = “undergraduate”
    submitted_at: datetime | None = None
    updated_at: datetime = field(
        default_factory=lambda: datetime.now(timezone.utc)
    )
    metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        “””Return a serialization-friendly representation.”””
        result = asdict(self)
        result[“status”] = self.status.value
        result[“date_of_birth”] = self.date_of_birth.isoformat()
        result[“submitted_at”] = (
            self.submitted_at.isoformat()
            if self.submitted_at
            else None
        )
        result[“updated_at”] = self.updated_at.isoformat()
        return result


ALLOWED_TRANSITIONS: dict[AdmissionStatus, frozenset[AdmissionStatus]] = {
    AdmissionStatus.DRAFT: frozenset({
        AdmissionStatus.SUBMITTED,
        AdmissionStatus.CANCELLED,
    }),
    AdmissionStatus.SUBMITTED: frozenset({
        AdmissionStatus.UNDER_REVIEW,
        AdmissionStatus.CANCELLED,
    }),
    AdmissionStatus.UNDER_REVIEW: frozenset({
        AdmissionStatus.DOCUMENT_VERIFICATION,
        AdmissionStatus.APPROVED,
        AdmissionStatus.REJECTED,
        AdmissionStatus.WAITLISTED,
    }),
    AdmissionStatus.DOCUMENT_VERIFICATION: frozenset({
        AdmissionStatus.UNDER_REVIEW,
        AdmissionStatus.APPROVED,
        AdmissionStatus.REJECTED,
    }),
    AdmissionStatus.WAITLISTED: frozenset({
        AdmissionStatus.APPROVED,
        AdmissionStatus.REJECTED,
        AdmissionStatus.CANCELLED,
    }),
    AdmissionStatus.APPROVED: frozenset({
        AdmissionStatus.CANCELLED,
    }),
    AdmissionStatus.REJECTED: frozenset(),
    AdmissionStatus.CANCELLED: frozenset(),
}


def normalize_text(value: Any) -> str:
    “””Normalize a text value.”””
    if not isinstance(value, str):
        return “”
    return “ “.join(value.strip().split())


def validate_email(email: str) -> bool:
    “””Perform basic email syntax validation.”””
    if not isinstance(email, str) or len(email) > 254:
        return False

    return bool(
        re.fullmatch(
            r”[A-Za-z0-9.!#$%&’*+/=?^_`{|}~-]+@“
            r”[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?”
            r”(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+”,
            email.strip(),
        )
    )


def validate_phone(phone: str | None) -> bool:
    “””Validate an optional international phone number.”””
    if phone is None or phone == “”:
        return True

    if not isinstance(phone, str):
        return False

    normalized = re.sub(r”[\s()-]”, “”, phone)
    return bool(re.fullmatch(r”\+?[1-9]\d{6,14}”, normalized))


def calculate_age(
    birth_date: date,
    reference_date: date | None = None,
) -> int:
    “””Calculate age using calendar dates.”””
    if not isinstance(birth_date, date):
        raise AdmissionValidationError(“Invalid date of birth.”)

    reference_date = reference_date or date.today()

    if birth_date > reference_date:
        raise AdmissionValidationError(
            “Date of birth cannot be in the future.”
        )

    return (
        reference_date.year
        - birth_date.year
        - (
            (reference_date.month, reference_date.day)
            < (birth_date.month, birth_date.day)
        )
    )


def validate_applicant(
    application: AdmissionApplication,
    config: AdmissionConfig | None = None,
) -> list[str]:
    “””Return validation errors for an admission application.”””
    config = config or AdmissionConfig()
    errors: list[str] = []

    applicant_name = normalize_text(application.applicant_name)

    if not applicant_name:
        errors.append(“Applicant name is required.”)
    elif len(applicant_name) > config.maximum_name_length:
        errors.append(“Applicant name exceeds the permitted length.”)

    if not normalize_text(application.applicant_id):
        errors.append(“Applicant ID is required.”)

    if not normalize_text(application.course_id):
        errors.append(“Course ID is required.”)

    if not validate_email(application.email):
        errors.append(“A valid email address is required.”)

    if not validate_phone(application.phone):
        errors.append(“A valid phone number is required.”)

    if application.admission_level not in config.supported_levels:
        errors.append(“Unsupported admission level.”)

    try:
        age = calculate_age(application.date_of_birth)
        if age < config.minimum_age:
            errors.append(
                f”Applicant must be at least {config.minimum_age} years old.”
            )
    except AdmissionValidationError as exc:
        errors.append(str(exc))

    return errors


def validate_or_raise(
    application: AdmissionApplication,
    config: AdmissionConfig | None = None,
) -> None:
    “””Validate an application and raise on failure.”””
    errors = validate_applicant(application, config)

    if errors:
        raise AdmissionValidationError(“; “.join(errors))


def generate_application_id(
    prefix: str = “ADM”,
) -> str:
    “””Generate a unique application reference.”””
    normalized_prefix = normalize_text(prefix).upper()

    if not re.fullmatch(r”[A-Z0-9]{2,10}”, normalized_prefix):
        raise ValueError(“Invalid application ID prefix.”)

    timestamp = datetime.now(timezone.utc).strftime(“%Y%m%d”)
    unique_part = uuid.uuid4().hex[:10].upper()

    return f”{normalized_prefix}-{timestamp}-{unique_part}”


def transition_status(
    application: AdmissionApplication,
    new_status: AdmissionStatus,
) -> AdmissionApplication:
    “””Validate and apply an admission status transition.”””
    if not isinstance(new_status, AdmissionStatus):
        raise AdmissionTransitionError(“Invalid admission status.”)

    allowed = ALLOWED_TRANSITIONS.get(application.status, frozenset())

    if new_status not in allowed:
        raise AdmissionTransitionError(
            f”Transition from {application.status.value} “
            f”to {new_status.value} is not permitted.”
        )

    application.status = new_status
    application.updated_at = datetime.now(timezone.utc)

    if new_status == AdmissionStatus.SUBMITTED:
        application.submitted_at = application.updated_at

    return application


def create_application(
    *,
    applicant_id: str,
    course_id: str,
    applicant_name: str,
    email: str,
    date_of_birth: date,
    phone: str | None = None,
    admission_level: str = “undergraduate”,
    metadata: dict[str, Any] | None = None,
    config: AdmissionConfig | None = None,
) -> AdmissionApplication:
    “””Create and validate a new admission application.”””
    config = config or AdmissionConfig()

    if metadata is not None and not isinstance(metadata, dict):
        raise AdmissionValidationError(“Metadata must be an object.”)

    application = AdmissionApplication(
        applicant_id=normalize_text(applicant_id),
        course_id=normalize_text(course_id),
        applicant_name=normalize_text(applicant_name),
        email=normalize_text(email).lower(),
        date_of_birth=date_of_birth,
        phone=normalize_text(phone) if phone else None,
        admission_level=normalize_text(admission_level).lower(),
        application_id=generate_application_id(
            config.application_id_prefix
        ),
        metadata=dict(metadata or {}),
    )

    validate_or_raise(application, config)

    return application


def filter_applications(
    applications: Iterable[AdmissionApplication],
    *,
    status: AdmissionStatus | None = None,
    course_id: str | None = None,
    applicant_id: str | None = None,
) -> list[AdmissionApplication]:
    “””Filter applications by status, course, or applicant.”””
    if status is not None and not isinstance(status, AdmissionStatus):
        raise AdmissionValidationError(“Invalid status filter.”)

    result = []

    for application in applications:
        if status is not None and application.status != status:
            continue

        if course_id and application.course_id != course_id:
            continue

        if applicant_id and application.applicant_id != applicant_id:
            continue

        result.append(application)

    return result


def get_admission_summary(
    applications: Iterable[AdmissionApplication],
) -> dict[str, int]:
    “””Generate a summary grouped by admission status.”””
    summary = {status.value: 0 for status in AdmissionStatus}

    for application in applications:
        if not isinstance(application, AdmissionApplication):
            continue

        summary[application.status.value] += 1

    summary[“total”] = sum(summary.values())

    return summary


__all__ = [
    “AdmissionStatus”,
    “AdmissionError”,
    “AdmissionValidationError”,
    “AdmissionTransitionError”,
    “AdmissionConfig”,
    “AdmissionApplication”,
    “ALLOWED_TRANSITIONS”,
    “normalize_text”,
    “validate_email”,
    “validate_phone”,
    “calculate_age”,
    “validate_applicant”,
    “validate_or_raise”,
    “generate_application_id”,
    “transition_status”,
    “create_application”,
    “filter_applications”,
    “get_admission_summary”,
]
