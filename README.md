# Movie Match

Movie Match searches for movies showing near a city or PIN code, then ranks
results with ratings and source links. Gemini uses Google Search grounding;
the app does not directly scrape BookMyShow.

## Run locally

Requirements: Node.js 20.6 or newer.

1. Copy `.env.example` to `.env`.
2. Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey)
   and put it in `.env` as `GEMINI_API_KEY=...`.
3. Start the app:

   ```sh
   npm start
   ```

4. Open <http://127.0.0.1:8000>, enter a city or PIN code, and choose
   **Find ranked movies**.

The API key is read by the local Node server and is never sent to the browser
or committed to Git. Keep `.env` private. Google Search grounding may be
subject to Gemini API quotas and charges.

## Search and ranking

Gemini searches public pages and is instructed to include a movie only when
it can cite a BookMyShow listing and a rating source. BookMyShow ratings are
preferred; otherwise, another public rating is shown only with a citation.
Ratings are normalized to a score out of 10 and sorted highest first. Results
without cited listing/rating sources are excluded. Search results can be
incomplete or stale, so verify the linked pages before making plans.

The **offline collaborative-filtering demo** is still available below the
live search. It uses synthetic sample ratings and is not location-specific.

## Tests

```sh
npm test
```
