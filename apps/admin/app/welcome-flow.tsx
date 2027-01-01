"use client";

import { FormEvent, useState } from "react";
import { getApiBaseUrl } from "./api-url";
import { SevoraLoader } from "../components/SevoraLoader";
import { SevoraLogo } from "../components/SevoraLogo";

function readableApiError(cause: unknown, fallback: string): string {
  if (cause instanceof TypeError && cause.message.toLowerCase().includes("fetch")) {
    return `Cannot reach the SEVORA API at ${getApiBaseUrl()}. Start the API and check NEXT_PUBLIC_API_URL and CORS.`;
  }
  return cause instanceof Error ? cause.message : fallback;
}

interface SessionProfile {
  id: string;
  phone: string;
  displayName: string | null;
  activeRole: "CUSTOMER" | "KITCHEN" | "RIDER" | "ADMIN" | "STAFF";
  roles: Array<{ role: string; status: string }>;
}

interface Tokens {
  accessToken: string;
  refreshToken: string;
}

export function WelcomeFlow({
  onComplete,
  onPreview,
  initialError = "",
}: {
  onComplete: (profile: SessionProfile, tokens: Tokens) => void;
  onPreview: () => void;
  initialError?: string;
}) {
  const [step, setStep] = useState<"phone" | "otp" | "roles" | "name">("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [testOtp, setTestOtp] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [selectedRoles, setSelectedRoles] = useState<string[]>(["CUSTOMER"]);
  const [tokens, setTokens] = useState<Tokens | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);

  async function requestOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${getApiBaseUrl()}/auth/otp/request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const result = (await response.json()) as { testOtp?: string; message?: string };
      if (!response.ok) throw new Error(result.message ?? "Could not send your verification code.");
      setTestOtp(result.testOtp ?? "");
      setStep("otp");
    } catch (cause) {
      setError(readableApiError(cause, "Could not send your verification code."));
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${getApiBaseUrl()}/auth/otp/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, otp }),
      });
      const result = (await response.json()) as {
        accessToken?: string;
        refreshToken?: string;
        user?: { roles: Array<{ role: string; status: string }> };
        message?: string;
      };
      if (!response.ok || !result.accessToken || !result.refreshToken || !result.user) {
        throw new Error(result.message ?? "Could not verify your phone.");
      }

      const nextTokens = { accessToken: result.accessToken, refreshToken: result.refreshToken };
      if (result.user.roles.length === 0) {
        setTokens(nextTokens);
        setStep("roles");
        return;
      }
      const profile = await loadProfile(nextTokens.accessToken);
      if (!profile.displayName?.trim()) {
        setTokens(nextTokens);
        setStep("name");
        return;
      }
      onComplete(profile, nextTokens);
    } catch (cause) {
      setError(readableApiError(cause, "Could not verify your phone."));
    } finally {
      setBusy(false);
    }
  }

  async function chooseRoles(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tokens) return;
    if (displayName.trim().length < 2) {
      setError("Enter your name using at least 2 characters.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${getApiBaseUrl()}/roles/initial`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          roles: selectedRoles.filter((role) => role !== "CUSTOMER"),
          displayName: displayName.trim(),
        }),
      });
      const profile = (await response.json()) as SessionProfile & { message?: string };
      if (!response.ok) throw new Error(profile.message ?? "Could not set up your roles.");
      onComplete(profile, tokens);
    } catch (cause) {
      setError(readableApiError(cause, "Could not set up your roles."));
    } finally {
      setBusy(false);
    }
  }

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tokens) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${getApiBaseUrl()}/roles/profile`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${tokens.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ displayName: displayName.trim() }),
      });
      const profile = (await response.json()) as SessionProfile & { message?: string };
      if (!response.ok) throw new Error(profile.message ?? "Could not save your name.");
      onComplete(profile, tokens);
    } catch (cause) {
      setError(readableApiError(cause, "Could not save your name."));
    } finally {
      setBusy(false);
    }
  }

  async function loadProfile(accessToken: string): Promise<SessionProfile> {
    const response = await fetch(`${getApiBaseUrl()}/roles/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const profile = (await response.json()) as SessionProfile & { message?: string };
    if (!response.ok) throw new Error(profile.message ?? "Could not load your account.");
    return profile;
  }

  function toggleRole(role: string) {
    setSelectedRoles((current) =>
      role === "CUSTOMER"
        ? current.includes(role) ? current.filter((value) => value !== role) : [...current, role]
        : current.includes(role) ? current.filter((value) => value !== role) : [...current, role],
    );
  }

  return (
    <main className="welcome-shell">
      <section className="welcome-brand">
        <div className="welcome-logo">
          <SevoraLogo size={54} />
        </div>
        <p className="eyebrow">SRINAGAR GARHWAL · UTTARAKHAND</p>
        <p className="welcome-tagline">Ab ghar ki yaad nahi, ghar ka khaana.</p>
        <p>Discover food cooked with care in the homes around you.</p>
        <div className="welcome-art" aria-hidden="true"><span>स्वाद</span><i>✳</i></div>
      </section>

      <section className="welcome-card panel">
        {step === "phone" && (
          <>
            <p className="eyebrow">Welcome to SEVORA</p>
            <h2>Your neighbourhood, served at home.</h2>
            <p>Sign in with your Indian mobile number to get started.</p>
            <form onSubmit={requestOtp}>
              <label className="setting-select">Mobile number
                <input
                  type="tel"
                  autoComplete="tel"
                  placeholder="+91 98765 43210"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  required
                />
              </label>
              <button className="primary full" disabled={busy}>
                {busy ? <span className="button-loading"><SevoraLoader size={22} />Sending code...</span> : "Continue with phone"}
              </button>
            </form>
            <button className="preview-link" onClick={onPreview}>Explore interactive preview without signing in</button>
          </>
        )}

        {step === "otp" && (
          <>
            <p className="eyebrow">Phone verification</p>
            <h2>Enter your code</h2>
            <p>We sent a six-digit verification code to {phone}.</p>
            <form onSubmit={verifyOtp}>
              <label className="setting-select">Verification code
                <input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={otp}
                  onChange={(event) => setOtp(event.target.value)}
                  required
                />
              </label>
              {testOtp && <p className="test-otp">Development OTP: <strong>{testOtp}</strong></p>}
              <button className="primary full" disabled={busy}>
                {busy ? <span className="button-loading"><SevoraLoader size={22} />Verifying...</span> : "Verify and continue"}
              </button>
            </form>
            <button className="preview-link" onClick={() => setStep("phone")}>Use a different phone number</button>
          </>
        )}

        {step === "roles" && (
          <>
            <p className="eyebrow">One account, your choice</p>
            <h2>How would you like to use SEVORA?</h2>
            <p>You can add more roles later in Settings.</p>
            <form onSubmit={chooseRoles}>
              <label className="setting-select">Your name
                <input autoComplete="name" minLength={2} maxLength={80} required value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
              </label>
              <div className="onboarding-roles">
                {[
                  ["CUSTOMER", "Customer", "Order home-cooked meals nearby"],
                  ["KITCHEN", "Home Kitchen", "Share your cooking with neighbours"],
                  ["RIDER", "Delivery Partner", "Deliver meals with SEVORA"],
                ].map(([value, title, description]) => (
                  <label className={selectedRoles.includes(value) ? "onboarding-role selected" : "onboarding-role"} key={value}>
                    <input
                      type="checkbox"
                      checked={selectedRoles.includes(value)}
                      onChange={() => toggleRole(value)}
                    />
                    <span><strong>{title}</strong><small>{description}</small></span>
                  </label>
                ))}
              </div>
              <button className="primary full" disabled={busy || selectedRoles.length === 0}>
                {busy ? <span className="button-loading"><SevoraLoader size={22} />Setting up your account...</span> : "Continue"}
              </button>
            </form>
          </>
        )}

        {step === "name" && (
          <>
            <p className="eyebrow">Complete your profile</p>
            <h2>What should we call you?</h2>
            <p>Add your name to finish signing in.</p>
            <form onSubmit={(event) => void saveName(event)}>
              <label className="setting-select">Your name
                <input
                  autoComplete="name"
                  minLength={2}
                  maxLength={80}
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  required
                />
              </label>
              <button className="primary full" disabled={busy || displayName.trim().length < 2}>
                {busy ? <span className="button-loading"><SevoraLoader size={22} />Saving...</span> : "Save and continue"}
              </button>
            </form>
          </>
        )}

        {error && <p className="form-error" role="alert">{error}</p>}
      </section>
    </main>
  );
}
