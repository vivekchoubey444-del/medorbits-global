import test from "node:test";
import assert from "node:assert/strict";

import { createOpenAIClient } from "../clients/openai.client.js";

const createTestConfig = (overrides = {}) => ({
  enabled: true,
  apiKey: "test-key",
  model: "test-model",
  baseURL: "https://api.openai.com/v1",
  timeoutMs: 5000,
  maxRetries: 1,
  ...overrides
});

test("client rejects disabled configuration", () => {
  assert.throws(
    () =>
      createOpenAIClient({
        config: createTestConfig({
          enabled: false,
          apiKey: ""
        })
      }),
    /disabled/i
  );
});

test("client constructs SDK with configured options", () => {
  class FakeOpenAI {
    constructor(options) {
      this.options = options;
    }
  }

  const client = createOpenAIClient({
    OpenAI: FakeOpenAI,
    config: createTestConfig()
  });

  assert.equal(client.options.apiKey, "test-key");
  assert.equal(client.options.baseURL, "https://api.openai.com/v1");
  assert.equal(client.options.timeout, 5000);
  assert.equal(client.options.maxRetries, 1);
});

test("client omits baseURL when it is not configured", () => {
  class FakeOpenAI {
    constructor(options) {
      this.options = options;
    }
  }

  const client = createOpenAIClient({
    OpenAI: FakeOpenAI,
    config: createTestConfig({
      baseURL: undefined
    })
  });

  assert.equal(
    Object.hasOwn(client.options, "baseURL"),
    false
  );
});

test("client rejects missing API key", () => {
  assert.throws(
    () =>
      createOpenAIClient({
        OpenAI: class FakeOpenAI {},
        config: createTestConfig({
          apiKey: ""
        })
      }),
    /API key/i
  );
});

test("client rejects missing configuration", () => {
  assert.throws(
    () =>
      createOpenAIClient({
        OpenAI: class FakeOpenAI {},
        config: null
      }),
    /configuration/i
  );
});

test("client supports an injected SDK constructor", () => {
  let receivedOptions;

  class FakeOpenAI {
    constructor(options) {
      receivedOptions = options;
    }
  }

  createOpenAIClient({
    OpenAI: FakeOpenAI,
    config: createTestConfig({
      timeoutMs: 12000,
      maxRetries: 3
    })
  });

  assert.equal(receivedOptions.timeout, 12000);
  assert.equal(receivedOptions.maxRetries, 3);
});
