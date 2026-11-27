import { initialRatings, movies } from "./movies.js";
import { bookMyShowSearchUrl } from "./location-search.js";
import { recommendMovies } from "./recommender.js";

const storageKey = "movie-match-ratings-v1";
const recommendationList = document.querySelector("#recommendation-list");
const userSelect = document.querySelector("#user-select");
const movieSelect = document.querySelector("#movie-select");
const ratingSelect = document.querySelector("#rating-select");
const ratingStatus = document.querySelector("#rating-status");
const resultCount = document.querySelector("#result-count");

let ratings = loadRatings();

function loadRatings() {
  const savedRatings = localStorage.getItem(storageKey);
  return savedRatings ? JSON.parse(savedRatings) : structuredClone(initialRatings);
}

function saveRatings() {
  localStorage.setItem(storageKey, JSON.stringify(ratings));
}

function renderUsers() {
  const selectedUser = Number(userSelect.value) || 1;
  const userIds = [...new Set([...ratings.map(({ userId }) => userId), 1])].sort((a, b) => a - b);
  userSelect.replaceChildren(...userIds.map((userId) => {
    const option = document.createElement("option");
    option.value = String(userId);
    option.textContent = `Viewer ${userId}`;
    return option;
  }));
  userSelect.value = String(userIds.includes(selectedUser) ? selectedUser : userIds[0]);
}

function renderMovies() {
  const selectedMovie = movieSelect.value;
  movieSelect.replaceChildren(...movies.map(({ id, title }) => {
    const option = document.createElement("option");
    option.value = id;
    option.textContent = title;
    return option;
  }));
  if (movies.some(({ id }) => id === selectedMovie)) movieSelect.value = selectedMovie;
}

function renderRecommendations() {
  const recommendations = recommendMovies({
    userId: Number(userSelect.value),
    ratings,
    movies,
  });

  resultCount.textContent = `${recommendations.length} recommendations`;
  if (!recommendations.length) {
    recommendationList.innerHTML = '<div class="empty-state">You’ve rated every movie in this sample. Try switching viewers or reset the demo data.</div>';
    return;
  }

  recommendationList.innerHTML = recommendations.map((movie) => `
    <article class="movie-card" style="--glow: ${movie.glow}">
      <div class="movie-top">
        <div class="movie-meta">
          <span class="genre">${movie.genre}</span>
          <span class="score">★ ${movie.predictedRating.toFixed(1)}</span>
        </div>
        <h3 class="movie-title">${movie.title}</h3>
        <span class="movie-year">${movie.year}</span>
      </div>
      <div class="movie-bottom">
        <p class="reason">${movie.reason}</p>
      </div>
    </article>
  `).join("");
}

renderUsers();
renderMovies();
renderRecommendations();

userSelect.addEventListener("change", renderRecommendations);

document.querySelector("#rating-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const userId = Number(userSelect.value);
  const movieId = movieSelect.value;
  const rating = Number(ratingSelect.value);
  const existing = ratings.find((entry) => entry.userId === userId && entry.movieId === movieId);

  if (existing) {
    existing.rating = rating;
  } else {
    ratings.push({ userId, movieId, rating });
  }

  saveRatings();
  ratingStatus.textContent = `Saved ${rating} star${rating === 1 ? "" : "s"} for ${movies.find(({ id }) => id === movieId).title}.`;
  renderRecommendations();
});

document.querySelector("#reset-button").addEventListener("click", () => {
  localStorage.removeItem(storageKey);
  ratings = structuredClone(initialRatings);
  ratingStatus.textContent = "Demo ratings restored.";
  renderUsers();
  renderMovies();
  renderRecommendations();
});

document.querySelector("#location-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const location = document.querySelector("#location-input").value.trim();
  if (!location) return;
  window.open(bookMyShowSearchUrl(location), "_blank", "noopener,noreferrer");
});
