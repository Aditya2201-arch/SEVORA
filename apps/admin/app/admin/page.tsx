"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

interface AdminRequest {
  id: string;
  role: "KITCHEN" | "RIDER";
  createdAt: string;
  user: { id: string; phone: string; displayName: string | null };
}

interface SessionUser {
  activeRole: "CUSTOMER" | "KITCHEN" | "RIDER" | "ADMIN";
  roles: Array<{ role: string; status: string }>;
}

export default function AdminPage() {
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [testOtp, setTestOtp] = useState("");
  const [otpRequested, setOtpRequested] = useState(false);
  const [accessToken, setAccessToken] = useState("");
  const [requests, setRequests] = useState<AdminRequest[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadRequests = useCallback(async (token: string) => {
    const response = await fetch(`${api}/roles/admin/requests`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error("Could not load admin approvals.");
    setRequests((await response.json()) as AdminRequest[]);
  }, []);

  const verifyAdminSession = useCallback(async (token: string) => {
    const response = await fetch(`${api}/roles/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error("Admin session expired. Sign in again.");
    const user = (await response.json()) as SessionUser;
    if (!user.roles.some((item) => item.role === "ADMIN" && item.status === "ACTIVE")) {
      throw new Error("This account is not authorised for SEVORA administration.");
    }

    let activeToken = token;
    if (user.activeRole !== "ADMIN") {
      const switchResponse = await fetch(`${api}/roles/switch`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ role: "ADMIN" }),
      });
      if (!switchResponse.ok) throw new Error("Could not activate admin access.");
      const result = (await switchResponse.json()) as { accessToken: string };
      activeToken = result.accessToken;
      window.sessionStorage.setItem("sevora.accessToken", activeToken);
    }

    setAccessToken(activeToken);
    await loadRequests(activeToken);
  }, [loadRequests]);

  useEffect(() => {
    const token = window.sessionStorage.getItem("sevora.accessToken");
    if (!token) return;
    void verifyAdminSession(token).catch((cause: unknown) => {
      window.sessionStorage.removeItem("sevora.accessToken");
      setError(cause instanceof Error ? cause.message : "Admin verification failed.");
    });
  }, [verifyAdminSession]);

  async function requestOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${api}/auth/otp/request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const result = (await response.json()) as { testOtp?: string; message?: string };
      if (!response.ok) throw new Error(result.message ?? "Could not send verification code.");
      setTestOtp(result.testOtp ?? "");
      setOtpRequested(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send verification code.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${api}/auth/otp/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, otp }),
      });
      const result = (await response.json()) as {
        accessToken?: string;
        refreshToken?: string;
        user?: SessionUser;
        message?: string;
      };
      if (!response.ok || !result.accessToken || !result.user) {
        throw new Error(result.message ?? "Could not verify the code.");
      }
      if (!result.user.roles.some((item) => item.role === "ADMIN" && item.status === "ACTIVE")) {
        throw new Error("This account is not authorised for SEVORA administration.");
      }
      if (result.refreshToken) {
        window.sessionStorage.setItem("sevora.refreshToken", result.refreshToken);
      }
      window.sessionStorage.setItem("sevora.accessToken", result.accessToken);
      await verifyAdminSession(result.accessToken);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not verify admin access.");
    } finally {
      setBusy(false);
    }
  }

  async function decide(requestId: string, decision: "approve" | "reject") {
    setError("");
    try {
      const response = await fetch(`${api}/roles/admin/${requestId}/${decision}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!response.ok) throw new Error(`Could not ${decision} this request.`);
      await loadRequests(accessToken);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Approval update failed.");
    }
  }

  function signOut() {
    window.sessionStorage.removeItem("sevora.accessToken");
    window.sessionStorage.removeItem("sevora.refreshToken");
    setAccessToken("");
    setRequests([]);
    setPhone("");
    setOtp("");
    setTestOtp("");
    setOtpRequested(false);
    setError("");
  }

  return (
    <main className="admin-gate">
      <header className="admin-gate-header">
        <a href="/" className="brand-link"><span className="brand-mark">S</span> SEVORA</a>
        <span className="admin-badge">STAFF ONLY</span>
      </header>
      {!accessToken ? (
        <section className="admin-login panel">
          <p className="eyebrow">Restricted access</p>
          <h1>SEVORA operations</h1>
          <p>Sign in with an authorised staff account. Admin access is never selectable during customer registration.</p>
          {!otpRequested ? (
            <form onSubmit={requestOtp}>
              <label className="setting-select">Staff phone number
                <input
                  type="tel"
                  autoComplete="tel"
                  placeholder="+91 98765 43210"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  required
                />
              </label>
              <button className="primary full" disabled={busy}>{busy ? "Sending code..." : "Send sign-in code"}</button>
            </form>
          ) : (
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
              <button className="primary full" disabled={busy}>{busy ? "Verifying..." : "Verify staff account"}</button>
            </form>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
        </section>
      ) : (
        <section className="admin-login panel">
          <div className="panel-title"><div><p className="eyebrow">Authorised workspace</p><h1>Role approvals</h1></div><button className="secondary" onClick={signOut}>Sign out</button></div>
          <p>Kitchen and rider access requests. Decisions are recorded in the audit log.</p>
          {error && <p className="form-error" role="alert">{error}</p>}
          {requests.length === 0 ? <p className="empty-state">No pending role requests.</p> : (
            <div className="role-list">
              {requests.map((request) => (
                <div className="role-setting" key={request.id}>
                  <div>
                    <strong>{request.user.displayName ?? request.user.phone}</strong>
                    <span>{request.role} · {request.user.phone}</span>
                  </div>
                  <div className="action-row">
                    <button className="secondary" onClick={() => void decide(request.id, "reject")}>Reject</button>
                    <button className="primary" onClick={() => void decide(request.id, "approve")}>Approve</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  );
}
