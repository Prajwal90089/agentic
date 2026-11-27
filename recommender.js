function ratingsByUser(ratings) {
  const users = new Map();
  for (const { userId, movieId, rating } of ratings) {
    if (!users.has(userId)) users.set(userId, new Map());
    users.get(userId).set(movieId, rating);
  }
  return users;
}

export function cosineSimilarity(first, second) {
  let dotProduct = 0;
  let firstMagnitude = 0;
  let secondMagnitude = 0;
  let overlap = 0;

  for (const [movieId, firstRating] of first) {
    if (!second.has(movieId)) continue;
    const secondRating = second.get(movieId);
    dotProduct += firstRating * secondRating;
    firstMagnitude += firstRating ** 2;
    secondMagnitude += secondRating ** 2;
    overlap += 1;
  }

  if (!overlap || !firstMagnitude || !secondMagnitude) return 0;
  return dotProduct / (Math.sqrt(firstMagnitude) * Math.sqrt(secondMagnitude));
}

export function recommendMovies({ userId, ratings, movies, limit = 5 }) {
  const users = ratingsByUser(ratings);
  const userRatings = users.get(userId) ?? new Map();
  const neighbors = [...users.entries()]
    .filter(([otherUserId]) => otherUserId !== userId)
    .map(([otherUserId, otherRatings]) => ({
      userId: otherUserId,
      ratings: otherRatings,
      similarity: cosineSimilarity(userRatings, otherRatings),
    }))
    .filter(({ similarity }) => similarity > 0);

  const recommendations = movies
    .filter(({ id }) => !userRatings.has(id))
    .map((movie) => {
      let weightedTotal = 0;
      let similarityTotal = 0;
      let popularityTotal = 0;
      let popularityCount = 0;

      for (const { ratings: neighborRatings, similarity } of neighbors) {
        const rating = neighborRatings.get(movie.id);
        if (rating === undefined) continue;
        weightedTotal += rating * similarity;
        similarityTotal += similarity;
      }

      for (const { movieId, rating } of ratings) {
        if (movie.id === movieId) {
          popularityTotal += rating;
          popularityCount += 1;
        }
      }

      const personalized = similarityTotal > 0;
      const average = personalized
        ? weightedTotal / similarityTotal
        : popularityCount ? popularityTotal / popularityCount : 0;

      return {
        ...movie,
        predictedRating: average,
        reason: personalized
          ? "Viewers with taste similar to yours rated this highly."
          : popularityCount
            ? "A popular pick among the sample viewers."
            : "A fresh pick to explore.",
      };
    })
    .sort((a, b) => b.predictedRating - a.predictedRating || a.title.localeCompare(b.title));

  return recommendations.slice(0, Math.max(0, limit));
}
