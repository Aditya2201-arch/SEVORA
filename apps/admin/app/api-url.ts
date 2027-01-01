export function getApiBaseUrl(): string {
  const configuredUrl = process.env.NEXT_PUBLIC_API_URL;
  if (typeof window !== "undefined") {
    const origin = new URL(window.location.origin);
    const configured = configuredUrl ? parseUrl(configuredUrl) : null;
    if (process.env.NODE_ENV === "development" && (!configured || isLocalHost(configured.hostname))) {
      origin.port = configured?.port || "3001";
      return `${origin.origin}${configured?.pathname.replace(/\/$/, "") || "/api"}`;
    }
  }
  if (configuredUrl) return configuredUrl.replace(/\/$/, "");
  if (typeof window !== "undefined") {
    const origin = new URL(window.location.origin);
    origin.port = "3001";
    return `${origin.origin}/api`;
  }
  return "http://localhost:3001/api";
}

function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function isLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host === "127.0.0.1" || host === "::1") {
    return true;
  }
  const octets = host.split(".").map(Number);
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
    return false;
  }
  return octets[0] === 10
    || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)
    || (octets[0] === 192 && octets[1] === 168)
    || (octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127);
}
