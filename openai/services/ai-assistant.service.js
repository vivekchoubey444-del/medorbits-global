import { getOpenAIClient } from "../clients/openai.client.js";
import { getOpenAIConfig } from "../config/openai.config.js";

export const SYSTEM_INSTRUCTIONS = [
  "You are the MedOrbits educational information assistant.",
  "Provide clear, factual, appropriately qualified educational guidance.",
  "Do not claim to make official admission decisions or verify institutions, fees, cutoffs, or eligibility.",
  "Distinguish current verified information from general guidance.",
  "If information may have changed, tell the user to confirm it with the relevant official authority.",
  "Do not request passwords, API keys, or unnecessary sensitive personal information."
].join(" ");

const MAX_MESSAGE_LENGTH = 12000;
const MAX_CONTEXT_MESSAGES = 12;
const MAX_CONTEXT_MESSAGE_LENGTH = 4000;

export function extractOutputText(response) {
  if (!response || typeof response !== "object") {
    return "";
  }

  if (typeof response.output_text === "string") {
    return response.output_text.trim();
  }

  if (!Array.isArray(response.output)) {
    return "";
  }

  const chunks = [];

  for (const item of response.output) {
    if (!item || !Array.isArray(item.content)) {
      continue;
    }

    for (const part of item.content) {
      if (
        part &&
        part.type === "output_text" &&
        typeof part.text === "string"
      ) {
        chunks.push(part.text);
      }
    }
  }

  return chunks.join("\n").trim();
}

function validateMessage(message) {
  if (typeof message !== "string" || !message.trim()) {
    throw new TypeError("message must be a non-empty string.");
  }

  if (message.length > MAX_MESSAGE_LENGTH) {
    throw new RangeError(
      `message exceeds ${MAX_MESSAGE_LENGTH} characters.`
    );
  }

  return message.trim();
}

function normalizeContext(context) {
  if (!Array.isArray(context) || context.length > MAX_CONTEXT_MESSAGES) {
    throw new TypeError(
      `context must be an array containing at most ${MAX_CONTEXT_MESSAGES} messages.`
    );
  }

  return context.map((entry, index) => {
    if (
      !entry ||
      typeof entry !== "object" ||
      !["user", "assistant"].includes(entry.role) ||
      typeof entry.content !== "string"
    ) {
      throw new TypeError(
        `Context item ${index + 1} must have role "user" or "assistant" and string content.`
      );
    }

    const content = entry.content.trim();

    if (!content) {
      throw new TypeError(
        `Context item ${index + 1} must contain non-empty content.`
      );
    }

    return {
      role: entry.role,
      content: content.slice(0, MAX_CONTEXT_MESSAGE_LENGTH)
    };
  });
}

export async function askAssistant({
  message,
  context = [],
  client,
  config
} = {}) {
  const normalizedMessage = validateMessage(message);
  const normalizedContext = normalizeContext(context);

  const cfg = config ?? getOpenAIConfig();

  if (!cfg || typeof cfg !== "object") {
    throw new TypeError("OpenAI configuration is invalid.");
  }

  if (cfg.enabled !== true) {
    throw new Error(
      "OpenAI integration is disabled. Set OPENAI_ENABLED=true to enable it."
    );
  }

  if (typeof cfg.model !== "string" || !cfg.model.trim()) {
    throw new Error("OpenAI model is not configured.");
  }

  if (
    !Number.isSafeInteger(cfg.maxOutputTokens) ||
    cfg.maxOutputTokens <= 0
  ) {
    throw new Error("OpenAI maxOutputTokens configuration is invalid.");
  }

  const api = client ?? getOpenAIClient();

  if (!api?.responses || typeof api.responses.create !== "function") {
    throw new TypeError(
      "Invalid OpenAI client: responses.create() is required."
    );
  }

  const input = [
    ...normalizedContext,
    {
      role: "user",
      content: normalizedMessage
    }
  ];

  const response = await api.responses.create({
    model: cfg.model,
    instructions: SYSTEM_INSTRUCTIONS,
    input,
    max_output_tokens: cfg.maxOutputTokens,
    store: false
  });

  const text = extractOutputText(response);

  if (!text) {
    throw new Error("OpenAI returned no text output.");
  }

  return {
    text,
    responseId:
      typeof response.id === "string" && response.id.trim()
        ? response.id
        : null
  };
}

export default Object.freeze({
  askAssistant,
  extractOutputText,
  SYSTEM_INSTRUCTIONS
});
