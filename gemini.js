const modelName = process.env.GEMINI_MODEL || "gemini-4-hydrogen";
const geminiEndpoint = "https://generativelanguage.googleapis.com/v1beta/interactions";

const movieSchema = {
  type: "object",
  properties: {
    summary: { type: "string" },
    movies: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          year: { type: "string" },
          rating_display: { type: "string" },
          rating_score_out_of_10: { type: "number" },
          rating_source: { type: "string" },
          rating_source_url: { type: "string" },
          bookmyshow_url: { type: "string" },
          reason: { type: "string" },
        },
        required: [
          "title",
          "year",
          "rating_display",
          "rating_score_out_of_10",
          "rating_source",
          "rating_source_url",
          "bookmyshow_url",
          "reason",
        ],
      },
    },
  },
  required: ["summary", "movies"],
};

export class InputError extends Error {}

export class GeminiApiError extends Error {}

export function normalizeLocation(value) {
  if (typeof value !== "string") {
    throw new InputError("Enter a city or PIN code.");
  }

  const location = value.trim();
  if (!location || location.length > 100 || !/^[\p{L}\p{N}\p{Zs},.'-]+$/u.test(location)) {
    throw new InputError("Enter a valid city or PIN code (up to 100 characters).");
  }
  return location;
}

function getGroundedOutput(response) {
  const textBlocks = (response.steps ?? [])
    .filter((step) => step.type === "model_output")
    .flatMap((step) => step.content ?? [])
    .filter((content) => content.type === "text");
  const text = textBlocks.map(({ text: blockText }) => blockText ?? "").join("\n").trim()
    || response.output_text?.trim()
    || "";

  const citations = textBlocks.flatMap((block) => block.annotations ?? [])
    .filter((annotation) => annotation.type === "url_citation" && typeof annotation.url === "string")
    .map((annotation) => {
      try {
        const url = new URL(annotation.url);
        if (url.protocol !== "https:") return null;
        return { title: annotation.title || url.hostname, url: url.href };
      } catch {
        return null;
      }
    })
    .filter((citation) => citation !== null);

  if (!text) {
    throw new GeminiApiError("Gemini returned no movie recommendations. Try another location.");
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new GeminiApiError("Gemini returned an unreadable response. Please try again.");
  }

  if (!parsed || typeof parsed.summary !== "string" || !Array.isArray(parsed.movies)) {
    throw new GeminiApiError("Gemini returned an incomplete recommendation response.");
  }

  return { parsed, citations };
}

function normalizeHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : "";
  } catch {
    return "";
  }
}

function isBookMyShowUrl(value) {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return new URL(value).protocol === "https:"
      && (host === "bookmyshow.com" || host.endsWith(".bookmyshow.com"));
  } catch {
    return false;
  }
}

export function parseGroundedRecommendations(response) {
  const { parsed, citations } = getGroundedOutput(response);
  const citedUrls = new Set(citations.map(({ url }) => url));
  const movies = parsed.movies
    .filter((movie) => movie && typeof movie.title === "string")
    .map((movie) => {
      const ratingScore = Number(movie.rating_score_out_of_10);
      const ratingSourceUrl = normalizeHttpsUrl(movie.rating_source_url);
      const bookmyshowUrl = normalizeHttpsUrl(movie.bookmyshow_url);

      return {
        title: movie.title.trim().slice(0, 120),
        year: typeof movie.year === "string" ? movie.year.trim().slice(0, 20) : "",
        ratingDisplay: typeof movie.rating_display === "string" ? movie.rating_display.trim().slice(0, 40) : "",
        ratingScore,
        ratingSource: typeof movie.rating_source === "string" ? movie.rating_source.trim().slice(0, 80) : "",
        ratingSourceUrl,
        bookmyshowUrl,
        reason: typeof movie.reason === "string" ? movie.reason.trim().slice(0, 240) : "",
      };
    })
    .filter((movie) => movie.title
      && Number.isFinite(movie.ratingScore)
      && movie.ratingScore > 0
      && movie.ratingScore <= 10
      && movie.ratingDisplay
      && movie.ratingSource
      && citedUrls.has(movie.ratingSourceUrl)
      && isBookMyShowUrl(movie.bookmyshowUrl)
      && citedUrls.has(movie.bookmyshowUrl))
    .sort((first, second) => second.ratingScore - first.ratingScore
      || Number(/book\s?my\s?show/i.test(second.ratingSource)) - Number(/book\s?my\s?show/i.test(first.ratingSource)))
    .slice(0, 8)
    .map(({ ratingSourceUrl, bookmyshowUrl, ...movie }) => ({
      ...movie,
      ratingSourceUrl,
      bookmyshowUrl,
    }));

  const uniqueCitations = [...new Map(citations.map((citation) => [citation.url, citation])).values()];
  return {
    summary: parsed.summary.trim().slice(0, 300),
    movies,
    citations: uniqueCitations,
  };
}

export async function searchMovies(locationValue, apiKey) {
  const location = normalizeLocation(locationValue);
  if (!apiKey) {
    throw new GeminiApiError("Gemini is not configured. Add GEMINI_API_KEY to your local .env file and restart the app.");
  }

  const input = [
    "Find movies currently showing in BookMyShow cinemas for the location below.",
    "You must use Google Search. Include a movie only when a cited official BookMyShow page shows it for this location.",
    "Prefer its BookMyShow rating when a current one is shown. If no BookMyShow rating is available, use another current public rating only when a Google Search citation directly supports it; name that source.",
    "Exclude movies with no verifiable rating, no cited rating source URL, or no cited BookMyShow listing URL. Do not guess, infer, or invent titles, ratings, showtimes, locations, or links.",
    "Normalize ratings to a numeric score out of 10 for ranking, highest first. Preserve the rating as displayed in rating_display and name its scale and source. Return at most 8 movies.",
    "If the search cannot verify any suitable movies, return an empty movies array and explain why in summary.",
    `Location: ${JSON.stringify(location)}`,
  ].join("\n");

  let response;
  try {
    response = await fetch(geminiEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
        "Api-Revision": "2026-05-20",
      },
      body: JSON.stringify({
        model: modelName,
        input,
        tools: [{ type: "google_search" }],
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: movieSchema,
        },
      }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") throw error;
    throw new GeminiApiError(`Could not connect to Gemini: ${error.message}`);
  }

  const body = await response.text();
  let payload;
  try {
    payload = JSON.parse(body);
  } catch {
    throw new GeminiApiError(`Gemini returned an invalid response (HTTP ${response.status}).`);
  }

  if (!response.ok) {
    const message = payload.error?.message || `HTTP ${response.status}`;
    if (response.status === 401 || response.status === 403) {
      throw new GeminiApiError(`Gemini rejected the API key or access: ${message}`);
    }
    throw new GeminiApiError(`Gemini search failed: ${message}`);
  }

  return parseGroundedRecommendations(payload);
}
