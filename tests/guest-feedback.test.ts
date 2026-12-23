import assert from "node:assert/strict";
import { test } from "node:test";
import { guestFeedbackSchema } from "../lib/guest-feedback";

const guestToken = "3e9a1d47-8c4f-4bb5-bfb4-870e4b450f73";

test("accepts a guest rating with an optional trimmed comment", () => {
  const result = guestFeedbackSchema.safeParse({
    guestToken,
    rating: 5,
    comment: "  Très bien  ",
  });

  assert.equal(result.success, true);
  if (result.success) assert.equal(result.data.comment, "Très bien");
});

test("rejects invalid ratings, tokens, and oversized comments", () => {
  assert.equal(guestFeedbackSchema.safeParse({ guestToken, rating: 0 }).success, false);
  assert.equal(guestFeedbackSchema.safeParse({ guestToken: "invalid", rating: 4 }).success, false);
  assert.equal(
    guestFeedbackSchema.safeParse({ guestToken, rating: 4, comment: "x".repeat(1001) }).success,
    false
  );
});
