import { getApiBaseUrl } from "./api-url";

let refreshRequest: Promise<string> | null = null;

function hasSessionId(accessToken: string): boolean {
  const encodedPayload = accessToken.split(".")[1];
  if (!encodedPayload) return false;
  try {
    const base64 = encodedPayload.replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="))) as {
      sid?: unknown;
    };
    return typeof payload.sid === "string";
  } catch {
    return false;
  }
}

function clearStoredTokens() {
  window.sessionStorage.removeItem("sevora.accessToken");
  window.sessionStorage.removeItem("sevora.refreshToken");
}

export async function refreshAccessToken(): Promise<string> {
  const refreshToken = window.sessionStorage.getItem("sevora.refreshToken");
  if (!refreshToken) {
    clearStoredTokens();
    throw new Error("Your session expired. Sign in again.");
  }
  if (refreshRequest) return refreshRequest;

  refreshRequest = (async () => {
    const response = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    const result = await response.json() as {
      accessToken?: string;
      refreshToken?: string;
      message?: string;
    };
    if (!response.ok) {
      if (response.status === 401) clearStoredTokens();
      throw new Error(result.message ?? "Could not renew your session.");
    }
    if (!result.accessToken || !result.refreshToken) {
      throw new Error("The session refresh returned an invalid response.");
    }
    window.sessionStorage.setItem("sevora.accessToken", result.accessToken);
    window.sessionStorage.setItem("sevora.refreshToken", result.refreshToken);
    return result.accessToken;
  })().finally(() => {
    refreshRequest = null;
  });

  return refreshRequest;
}

export async function prepareSession(): Promise<string> {
  const accessToken = window.sessionStorage.getItem("sevora.accessToken");
  if (accessToken && hasSessionId(accessToken)) return accessToken;
  if (window.sessionStorage.getItem("sevora.refreshToken")) return refreshAccessToken();
  if (accessToken) return accessToken;
  throw new Error("Your session expired. Sign in again.");
}

export async function authenticatedFetch(path: string, init: RequestInit = {}): Promise<Response> {
  let accessToken = window.sessionStorage.getItem("sevora.accessToken");
  if (!accessToken) accessToken = await refreshAccessToken();

  const send = (token: string) => {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    return fetch(`${getApiBaseUrl()}${path}`, { ...init, headers });
  };

  let response = await send(accessToken);
  if (response.status !== 401) return response;

  accessToken = await refreshAccessToken();
  response = await send(accessToken);
  if (response.status === 401) {
    clearStoredTokens();
    throw new Error("Your session expired. Sign in again.");
  }
  return response;
}
