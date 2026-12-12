import { askAssistant } from "./ai-assistant.service.js";

const MAX_QUESTION_LENGTH = 12000;

const CONTEXT_LIMITS = Object.freeze({
  course: 150,
  state: 100,
  admissionYear: 20
});

function validateQuestion(question) {
  if (typeof question !== "string" || !question.trim()) {
    throw new TypeError("question must be a non-empty string.");
  }

  const normalized = question.trim();

  if (normalized.length > MAX_QUESTION_LENGTH) {
    throw new RangeError(
      `question exceeds ${MAX_QUESTION_LENGTH} characters.`
    );
  }

  return normalized;
}

function normalizeContext(value, fieldName, maxLength) {
  if (value === undefined || value === null || value === "") {
    return "";
  }

  if (typeof value !== "string" && typeof value !== "number") {
    throw new TypeError(`${fieldName} must be a string or number.`);
  }

  const normalized = String(value).trim();

  if (!normalized) {
    return "";
  }

  if (normalized.length > maxLength) {
    throw new RangeError(
      `${fieldName} exceeds ${maxLength} characters.`
    );
  }

  return normalized;
}

function buildAdmissionPrompt({
  question,
  course,
  state,
  admissionYear
}) {
  const context = [
    course ? `Course: ${course}` : "",
    state ? `State: ${state}` : "",
    admissionYear ? `Admission year: ${admissionYear}` : ""
  ].filter(Boolean);

  return [
    "You are providing general admission-process guidance for MedOrbits.",
    "",
    "Guidance requirements:",
    "- Explain admission processes clearly and in practical steps.",
    "- Do not guarantee admission, eligibility, seat availability, or cutoffs.",
    "- Do not invent counselling dates, registration deadlines, fees, vacancies, or official rules.",
    "- Distinguish general guidance from current officially verified information.",
    "- Direct the user to the current official counselling authority for binding requirements.",
    "- If requirements may have changed, explicitly recommend checking the latest official notification.",
    "- Identify missing information where it materially affects the answer.",
    "- Do not present assumptions as confirmed admission rules.",
    "",
    context.length
      ? `Admission context:\n${context.join("\n")}`
      : "",
    "",
    `Admission question: ${question}`
  ].filter(Boolean).join("\n");
}

export async function getAdmissionGuidance({
  question,
  course,
  state,
  admissionYear,
  client,
  config
} = {}) {
  const normalizedQuestion = validateQuestion(question);

  const normalizedCourse = normalizeContext(
    course,
    "course",
    CONTEXT_LIMITS.course
  );

  const normalizedState = normalizeContext(
    state,
    "state",
    CONTEXT_LIMITS.state
  );

  const normalizedAdmissionYear = normalizeContext(
    admissionYear,
    "admissionYear",
    CONTEXT_LIMITS.admissionYear
  );

  const message = buildAdmissionPrompt({
    question: normalizedQuestion,
    course: normalizedCourse,
    state: normalizedState,
    admissionYear: normalizedAdmissionYear
  });

  return askAssistant({
    message,
    client,
    config
  });
}

export default Object.freeze({
  getAdmissionGuidance
});
