export function bookMyShowSearchUrl(location) {
  const search = new URLSearchParams({
    q: `site:in.bookmyshow.com "${location}" movies now showing`,
  });
  return `https://www.google.com/search?${search}`;
}
