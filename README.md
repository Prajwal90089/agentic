# Movie Match

A small, no-dependency browser demo of the movie recommendation project in
`Project_Statements_IITG_JNNCE__1_.pdf` (Project 1: Movie Recommendation Agent
Using Collaborative Filtering).

## Run it

Open `index.html` in a browser, or serve this folder locally:

```sh
python3 -m http.server 8000
```

Then visit <http://localhost:8000>. The app starts with a small synthetic
user/movie rating dataset. Choose a user to see recommendations, or submit a
rating to update that user's profile. Ratings are saved in the browser's
localStorage; **Reset demo data** restores the original sample.

Enter a city or PIN code in **Find movies near you** to open a web search
limited to BookMyShow pages. This is an outbound search only: the app does not
read live listings or ratings, and it does not use Gemini. Recommendations
shown in the app remain sample-data recommendations, not location-specific
BookMyShow picks.

## How recommendations work

1. Compare the selected user's ratings with each other user using cosine
   similarity over movies both users rated.
2. For each movie the selected user has not rated, compute a
   similarity-weighted average of ratings from other users.
3. Rank by predicted rating and show the top five. When no comparable ratings
   are available, fall back to the highest-rated unseen movies in the sample.

The recommendation engine is a deterministic function in `recommender.js`.
This intentionally basic version does not use an LLM, n8n, live movie data,
or a remote database. Its small synthetic dataset, sparse overlaps, popularity
bias, and lack of a natural-language chat interface are limitations, not
measured results.

## Tests

```sh
npm test
```
