import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { GeminiApiError, InputError, searchMovies } from "./gemini.js";

const root = resolve(fileURLToPath(new URL(".", import.meta.url)));
const port = Number(process.env.PORT ?? 8000);
const publicFiles = new Set(["index.html", "styles.css", "app.js", "movies.js", "recommender.js"]);
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(response, status, body) {
  response.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(body));
}

async function readRequestBody(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (Buffer.byteLength(body) > 4096) {
      throw new HttpError(413, "Request is too large.");
    }
  }

  try {
    return JSON.parse(body);
  } catch {
    throw new HttpError(400, "Request body must be valid JSON.");
  }
}

async function handleRecommendationRequest(request, response) {
  const body = await readRequestBody(request);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "Request body must be a JSON object.");
  }

  const results = await searchMovies(body.location, process.env.GEMINI_API_KEY);
  sendJson(response, 200, results);
}

async function serveFile(pathname, response) {
  let requestedPath;
  try {
    requestedPath = decodeURIComponent(pathname);
  } catch {
    throw new HttpError(400, "Invalid URL path.");
  }

  const relativePath = requestedPath.replace(/^\/+/, "") || "index.html";
  if (!publicFiles.has(relativePath)) {
    throw new HttpError(404, "File not found.");
  }
  const filePath = resolve(root, relativePath);
  if (filePath !== root && !filePath.startsWith(`${root}${sep}`)) {
    throw new HttpError(403, "Access denied.");
  }

  let content;
  try {
    content = await readFile(filePath);
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "EISDIR") {
      throw new HttpError(404, "File not found.");
    }
    throw error;
  }

  response.writeHead(200, {
    "Cache-Control": "no-store",
    "Content-Type": mimeTypes[extname(filePath)] ?? "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(content);
}

const server = createServer((request, response) => {
  void (async () => {
    const url = new URL(request.url, `http://${request.headers.host ?? "127.0.0.1"}`);

    if (url.pathname === "/api/recommendations") {
      if (request.method !== "POST") {
        response.setHeader("Allow", "POST");
        throw new HttpError(405, "Use POST to search for movie recommendations.");
      }
      await handleRecommendationRequest(request, response);
      return;
    }

    if (url.pathname.startsWith("/api/")) {
      throw new HttpError(404, "API endpoint not found.");
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.setHeader("Allow", "GET, HEAD");
      throw new HttpError(405, "Method not allowed.");
    }

    await serveFile(url.pathname, response);
  })().catch((error) => {
    if (response.headersSent) {
      response.destroy(error);
      return;
    }
    if (error instanceof HttpError || error instanceof InputError) {
      sendJson(response, error.status ?? 400, { error: error.message });
      return;
    }
    if (error instanceof GeminiApiError) {
      sendJson(response, 502, { error: error.message });
      return;
    }
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      sendJson(response, 504, { error: "Gemini search timed out. Please try again." });
      return;
    }
    console.error("Request failed:", error);
    sendJson(response, 500, { error: "The server could not complete the request." });
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Movie Match is running at http://127.0.0.1:${port}`);
});
