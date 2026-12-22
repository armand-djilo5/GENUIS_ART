import assert from "node:assert/strict";
import { test } from "node:test";
import { averageFaceEmbeddings, mergeMatchesByMinimumDistance } from "../lib/face-matching";

test("averages three selfie embeddings by dimension", () => {
  assert.deepEqual(
    averageFaceEmbeddings([
      [0, 3],
      [3, 6],
      [6, 9],
    ]),
    [3, 6]
  );
});

test("keeps the minimum distance per photo across captures", () => {
  assert.deepEqual(
    mergeMatchesByMinimumDistance([
      [
        { photo_id: "photo-a", distance: 0.4 },
        { photo_id: "photo-b", distance: 0.3 },
      ],
      [
        { photo_id: "photo-a", distance: 0.2 },
        { photo_id: "photo-c", distance: 0.5 },
      ],
    ]),
    [
      { photo_id: "photo-a", distance: 0.2 },
      { photo_id: "photo-b", distance: 0.3 },
      { photo_id: "photo-c", distance: 0.5 },
    ]
  );
});

test("rejects embedding groups with invalid dimensions or capture counts", () => {
  assert.throws(() => averageFaceEmbeddings([[0, 1]]));
  assert.throws(() => averageFaceEmbeddings([[0], [1, 2]]));
});
