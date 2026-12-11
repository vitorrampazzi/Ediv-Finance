// Upload names arrive percent-encoded in a header. A malformed sequence such
// as "%E0" makes decodeURIComponent throw, which used to surface as a 500;
// keep the raw header instead. Control characters, path characters and the
// bidirectional overrides that can disguise an extension become "_".
const unsafeCharacters = /[\x00-\x1f\x7f<>:"/\\|?*\u202a-\u202e\u2066-\u2069]/g;

export function uploadFileName(header, fallback = null) {
  const raw = typeof header === "string" && header ? header : fallback;
  if (raw === null || raw === undefined) return null;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    /* Malformed percent-encoding keeps the raw header. */
  }
  return decoded.replace(unsafeCharacters, "_").slice(-255);
}
