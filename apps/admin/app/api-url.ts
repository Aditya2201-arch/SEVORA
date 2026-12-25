export function getApiBaseUrl(): string {
  const configuredUrl = process.env.NEXT_PUBLIC_API_URL;
  if (configuredUrl) return configuredUrl.replace(/\/$/, "");
  if (typeof window !== "undefined") {
    const origin = new URL(window.location.origin);
    origin.port = "3001";
    return `${origin.origin}/api`;
  }
  return "http://localhost:3001/api";
}
