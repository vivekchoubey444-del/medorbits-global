import test from "node:test";
import assert from "node:assert/strict";

import {
  getCareerGuidance
} from "../services/career-guidance.service.js";

test("rejects an empty career question", async () => {
  await assert.rejects(
    () => getCareerGuidance({
      question: " "
    }),
    /non-empty/
  );
});

test("rejects a non-string career question", async () => {
  await assert.rejects(
    () => getCareerGuidance({
      question: 123
    }),
    /non-empty/
  );
});

test("rejects questions exceeding the maximum length", async () => {
  await assert.rejects(
    () => getCareerGuidance({
      question: "A".repeat(12001)
    }),
    /12000/
  );
});

test("rejects non-string education context", async () => {
  await assert.rejects(
    () => getCareerGuidance({
      question: "What career should I choose?",
      education: 123
    }),
    /education must be a string/
  );
});

test("rejects education context exceeding 200 characters", async () => {
  await assert.rejects(
    () => getCareerGuidance({
      question: "Suggest a career.",
      education: "A".repeat(201)
    }),
    /200 characters/
  );
});

test("rejects interests context exceeding 300 characters", async () => {
  await assert.rejects(
    () => getCareerGuidance({
      question: "Suggest a career.",
      interests: "A".repeat(301)
    }),
    /300 characters/
  );
});

test("rejects region context exceeding 100 characters", async () => {
  await assert.rejects(
    () => getCareerGuidance({
      question: "Suggest a career.",
      region: "A".repeat(101)
    }),
    /100 characters/
  );
});

test("rejects non-string region context", async () => {
  await assert.rejects(
    () => getCareerGuidance({
      question: "Suggest a career.",
      region: 123
    }),
    /region must be a string/
  );
});
