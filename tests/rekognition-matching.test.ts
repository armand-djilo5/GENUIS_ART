import assert from "node:assert/strict";
import { test } from "node:test";
import { getGuestMatches, getPhotoMatches } from "../lib/rekognition-matching";

const photoId = "8a1b2c3d-4e5f-4a4b-8c9d-0123456789ab";
const guestId = "7f6e5d4c-3b2a-4f9e-8d7c-6b5a4f3e2d1c";

test("getPhotoMatches extrait le meilleur score par photo et ignore les selfies invités", () => {
  const matches = [
    { Face: { ExternalImageId: photoId }, Similarity: 92 },
    { Face: { ExternalImageId: photoId }, Similarity: 88 },
    { Face: { ExternalImageId: `guest:${guestId}` }, Similarity: 99 },
    { Face: { ExternalImageId: "not-a-uuid" }, Similarity: 95 },
    { Face: { ExternalImageId: undefined }, Similarity: 91 },
    { Similarity: 93 },
  ];

  const result = getPhotoMatches(matches as never[]);

  assert.deepEqual(result, [{ photoId, similarity: 92 }]);
});

test("getGuestMatches extrait le meilleur score par invité et ignore les photos", () => {
  const matches = [
    { Face: { ExternalImageId: `guest:${guestId}` }, Similarity: 85 },
    { Face: { ExternalImageId: `guest:${guestId}` }, Similarity: 90 },
    { Face: { ExternalImageId: photoId }, Similarity: 99 },
  ];

  const result = getGuestMatches(matches as never[]);

  assert.deepEqual(result, [{ guestId, similarity: 90 }]);
});

test("trie les résultats par similarité décroissante", () => {
  const matches = [
    { Face: { ExternalImageId: photoId }, Similarity: 80 },
    { Face: { ExternalImageId: `guest:${guestId}` }, Similarity: 95 },
  ];

  const photos = getPhotoMatches(matches as never[]);
  const guests = getGuestMatches(matches as never[]);

  assert.equal(photos[0].similarity, 80);
  assert.equal(guests[0].similarity, 95);
});

test("rejette les scores hors bornes ou non finis", () => {
  const matches = [
    { Face: { ExternalImageId: photoId }, Similarity: -1 },
    { Face: { ExternalImageId: photoId }, Similarity: 101 },
    { Face: { ExternalImageId: photoId }, Similarity: NaN },
    { Face: { ExternalImageId: photoId }, Similarity: 92 },
  ];

  const result = getPhotoMatches(matches as never[]);

  assert.deepEqual(result, [{ photoId, similarity: 92 }]);
});
