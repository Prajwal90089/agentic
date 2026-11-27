import test from "node:test";
import assert from "node:assert/strict";
import { cosineSimilarity, recommendMovies } from "./recommender.js";
import { initialRatings, movies } from "./movies.js";
import { bookMyShowSearchUrl } from "./location-search.js";

test("cosine similarity uses only shared movie ratings", () => {
  assert.equal(cosineSimilarity(
    new Map([["a", 5], ["b", 3], ["private", 1]]),
    new Map([["a", 5], ["b", 3], ["other", 5]]),
  ), 1);
});

test("users with no shared ratings have zero similarity", () => {
  assert.equal(cosineSimilarity(new Map([["a", 4]]), new Map([["b", 5]])), 0);
});

test("recommendations exclude already-rated movies and include neighbor-rated picks", () => {
  const result = recommendMovies({ userId: 1, ratings: initialRatings, movies, limit: 5 });
  assert.equal(result.length, 5);
  assert.ok(result.every(({ id }) => !["inception", "interstellar", "the-matrix", "dark-knight", "parasite", "arrival"].includes(id)));
  const dune = result.find(({ id }) => id === "dune");
  assert.ok(dune);
  assert.match(dune.reason, /similar to yours/);
});

test("a new user gets popular unseen movies as a cold-start fallback", () => {
  const result = recommendMovies({ userId: 99, ratings: initialRatings, movies, limit: 2 });
  assert.equal(result.length, 2);
  assert.equal(result[0].id, "coco");
  assert.match(result[0].reason, /popular pick/);
});

test("a user with no unseen movies gets an empty list", () => {
  const userRatings = movies.map(({ id }) => ({ userId: 7, movieId: id, rating: 4 }));
  assert.deepEqual(recommendMovies({ userId: 7, ratings: userRatings, movies }), []);
});

test("BookMyShow search link includes the entered city or PIN code safely", () => {
  const url = new URL(bookMyShowSearchUrl("Bengaluru 560001"));
  assert.equal(url.origin, "https://www.google.com");
  assert.match(url.searchParams.get("q"), /site:in\.bookmyshow\.com/);
  assert.match(url.searchParams.get("q"), /Bengaluru 560001/);
});
