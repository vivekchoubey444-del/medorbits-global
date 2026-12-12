import test from "node:test";
import assert from "node:assert/strict";

import {
  askAssistant,
  extractOutputText
} from "../services/ai-assistant.service.js";

// ============================================================
// TEST FIXTURES
// ============================================================

function createMockClient(response) {
  const calls = [];

  return {
    calls,

    client: {
      responses: {
        create: async (payload) => {
          calls.push(payload);

          if (response instanceof Error) {
            throw response;
          }

          return response;
        }
      }
    }
  };
}

const testConfig = Object.freeze({
  enabled: true,
  apiKey: "test-api-key",
  model: "test-model",
  baseURL: "https://api.openai.com/v1",
  timeoutMs: 60000,
  maxRetries: 2,
  maxOutputTokens: 100
});

// ============================================================
// OUTPUT EXTRACTION
// ============================================================

test("extracts output_text from Responses API response", () => {
  assert.equal(
    extractOutputText({
      output_text: "Hello"
    }),
    "Hello"
  );
});

test("extracts empty output safely", () => {
  assert.equal(
    extractOutputText({
      output_text: ""
    }),
    ""
  );
});

test("handles missing output_text", () => {
  assert.equal(
    extractOutputText({}),
    ""
  );
});

// ============================================================
// INPUT VALIDATION
// ============================================================

test("assistant rejects empty messages", async () => {
  await assert.rejects(
    () => askAssistant({
      message: " "
    }),
    /non-empty/i
  );
});

test("assistant rejects missing messages", async () => {
  await assert.rejects(
    () => askAssistant({}),
    /non-empty/i
  );
});

test("assistant rejects non-string messages", async () => {
  await assert.rejects(
    () => askAssistant({
      message: 123
    }),
    /non-empty|message/i
  );
});

// ============================================================
// RESPONSES API INTEGRATION
// ============================================================

test("assistant uses Responses API and returns text", async () => {
  const mock = createMockClient({
    id: "resp_test",
    status: "completed",
    output_text: "Test answer"
  });

  const result = await askAssistant({
    message: "Explain photosynthesis",
    client: mock.client,
    config: testConfig
  });

  assert.equal(result.text, "Test answer");
  assert.equal(result.responseId, "resp_test");

  assert.equal(mock.calls.length, 1);

  assert.equal(
    mock.calls[0].model,
    "test-model"
  );

  assert.equal(
    mock.calls[0].input,
    "Explain photosynthesis"
  );

  assert.equal(
    mock.calls[0].max_output_tokens,
    100
  );

  assert.equal(
    mock.calls[0].store,
    false
  );
});

test("assistant trims whitespace from valid messages", async () => {
  const mock = createMockClient({
    id: "resp_trim",
    status: "completed",
    output_text: "Trimmed response"
  });

  await askAssistant({
    message: "  Explain biology  ",
    client: mock.client,
    config: testConfig
  });

  assert.equal(
    mock.calls[0].input,
    "Explain biology"
  );
});

test("assistant returns response identifier when available", async () => {
  const mock = createMockClient({
    id: "resp_identifier",
    status: "completed",
    output_text: "Successful response"
  });

  const result = await askAssistant({
    message: "Test identifier",
    client: mock.client,
    config: testConfig
  });

  assert.equal(
    result.responseId,
    "resp_identifier"
  );
});

// ============================================================
// PROVIDER ERROR HANDLING
// ============================================================

test("assistant propagates provider errors", async () => {
  const providerError = new Error(
    "Simulated OpenAI provider failure"
  );

  const mock = createMockClient(providerError);

  await assert.rejects(
    () => askAssistant({
      message: "Test provider failure",
      client: mock.client,
      config: testConfig
    }),
    /Simulated OpenAI provider failure/
  );
});

test("assistant rejects missing client responses", async () => {
  const mock = createMockClient(null);

  await assert.rejects(
    () => askAssistant({
      message: "Test empty response",
      client: mock.client,
      config: testConfig
    })
  );
});

// ============================================================
// PRIVACY AND REQUEST CONTROLS
// ============================================================

test("assistant requests non-stored Responses API output", async () => {
  const mock = createMockClient({
    id: "resp_privacy",
    status: "completed",
    output_text: "Privacy test"
  });

  await askAssistant({
    message: "Privacy test",
    client: mock.client,
    config: testConfig
  });

  assert.equal(
    mock.calls[0].store,
    false
  );
});

test("assistant respects configured output-token limits", async () => {
  const mock = createMockClient({
    id: "resp_tokens",
    status: "completed",
    output_text: "Token limit test"
  });

  await askAssistant({
    message: "Token limit test",
    client: mock.client,
    config: {
      ...testConfig,
      maxOutputTokens: 250
    }
  });

  assert.equal(
    mock.calls[0].max_output_tokens,
    250
  );
});
