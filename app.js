import { initialRatings, movies } from "./movies.js";
import { recommendMovies } from "./recommender.js";

const storageKey = "movie-match-ratings-v1";
const offlineRecommendationList = document.querySelector("#offline-recommendation-list");
const userSelect = document.querySelector("#user-select");
const movieSelect = document.querySelector("#movie-select");
const ratingSelect = document.querySelector("#rating-select");
const ratingStatus = document.querySelector("#rating-status");
const offlineResultCount = document.querySelector("#offline-result-count");
const liveRecommendationList = document.querySelector("#recommendation-list");
const liveResultCount = document.querySelector("#result-count");
const searchStatus = document.querySelector("#search-status");
const searchButton = document.querySelector("#search-button");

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

  offlineResultCount.textContent = `${recommendations.length} recommendations`;
  if (!recommendations.length) {
    offlineRecommendationList.innerHTML = '<div class="empty-state">You’ve rated every movie in this sample. Try switching viewers or reset the demo data.</div>';
    return;
  }

  offlineRecommendationList.innerHTML = recommendations.map((movie) => `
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

function addText(parent, tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}

function addSourceLink(parent, url, label) {
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = label;
  parent.append(link);
}

function renderLiveRecommendations(result) {
  liveRecommendationList.replaceChildren();
  liveResultCount.textContent = `${result.movies.length} movies`;
  searchStatus.textContent = result.summary;

  if (!result.movies.length) {
    addText(liveRecommendationList, "div", "empty-state", result.summary || "No verifiable rated movies were found for this location.");
    return;
  }

  result.movies.forEach((movie, index) => {
    const card = document.createElement("article");
    card.className = "movie-card live-movie-card";
    const top = document.createElement("div");
    top.className = "movie-top";
    const meta = document.createElement("div");
    meta.className = "movie-meta";
    addText(meta, "span", "genre", `#${index + 1} · ${movie.year || "Movie"}`);
    addText(meta, "span", "score", `${movie.ratingDisplay} · ${movie.ratingScore.toFixed(1)}/10`);
    top.append(meta);
    addText(top, "h3", "movie-title", movie.title);
    addText(top, "p", "live-rating-source", `Rating: ${movie.ratingSource}`);
    card.append(top);

    const bottom = document.createElement("div");
    bottom.className = "movie-bottom";
    addText(bottom, "p", "reason", movie.reason);
    const links = document.createElement("div");
    links.className = "movie-sources";
    addSourceLink(links, movie.bookmyshowUrl, "BookMyShow listing");
    addSourceLink(links, movie.ratingSourceUrl, "Rating source");
    bottom.append(links);
    card.append(bottom);
    liveRecommendationList.append(card);
  });
}

document.querySelector("#location-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const location = document.querySelector("#location-input").value.trim();
  if (!location) return;

  searchButton.disabled = true;
  liveResultCount.textContent = "";
  liveRecommendationList.replaceChildren();
  addText(liveRecommendationList, "div", "empty-state", "Searching public web sources for this location…");
  searchStatus.textContent = `Gemini is searching for rated BookMyShow movies in ${location}.`;

  try {
    const response = await fetch("/api/recommendations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ location }),
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || `Search failed (${response.status}).`);
    }
    renderLiveRecommendations(result);
  } catch (error) {
    liveRecommendationList.replaceChildren();
    addText(liveRecommendationList, "div", "empty-state", error.message);
    searchStatus.textContent = "Could not complete the search.";
  } finally {
    searchButton.disabled = false;
  }
});
