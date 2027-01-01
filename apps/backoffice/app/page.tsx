"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { getApiBaseUrl } from "./api-url";
import { SevoraLoader } from "../components/SevoraLoader";
import { SevoraLogo } from "../components/SevoraLogo";

function readableApiError(cause: unknown, fallback: string): string {
  if (cause instanceof TypeError && cause.message.toLowerCase().includes("fetch")) {
    return `Cannot reach the SEVORA API at ${getApiBaseUrl()}. Start the API and check NEXT_PUBLIC_API_URL and CORS.`;
  }
  return cause instanceof Error ? cause.message : fallback;
}

type WorkspaceRole = "ADMIN" | "STAFF";

interface SessionProfile {
  id: string;
  phone: string;
  displayName: string | null;
  activeRole: string;
  roles: Array<{ role: string; status: string }>;
}

interface PendingRole {
  id: string;
  role: "KITCHEN" | "RIDER";
  createdAt: string;
  user: { id: string; phone: string; displayName: string | null };
}

interface StaffMember {
  id: string;
  user: { id: string; phone: string; displayName: string | null };
}

interface Overview {
  ordersToday: number;
  activeKitchens: number;
  onlineRiders: number;
  grossTodayPaise: number;
  platformEarningsPaise?: number;
  pendingApprovals: number;
  activeKitchenDetails?: Array<{
    id: string;
    name: string;
    owner: { displayName: string | null; phone: string };
  }>;
  recentOrders: Array<{
    id: string;
    status: string;
    totalPaise: number;
    createdAt: string;
    customer: { phone: string; displayName: string | null };
    kitchen: { name: string };
    items: Array<{ quantity: number; dish: { name: string } }>;
  }>;
}

let refreshRequest: Promise<string> | null = null;

function clearStoredTokens() {
  window.sessionStorage.removeItem("sevora.accessToken");
  window.sessionStorage.removeItem("sevora.refreshToken");
}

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

async function refreshAccessToken(): Promise<string> {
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

async function requestApi<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const send = (accessToken: string) => fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  let accessToken = window.sessionStorage.getItem("sevora.accessToken") ?? token;
  let response = await send(accessToken);
  if (response.status === 401) {
    accessToken = await refreshAccessToken();
    response = await send(accessToken);
    if (response.status === 401) {
      clearStoredTokens();
      throw new Error("Your session expired. Sign in again.");
    }
  }

  const result = await response.json() as T & { message?: string };
  if (!response.ok) {
    throw new Error(typeof result.message === "string" ? result.message : "The request could not be completed.");
  }
  return result;
}

export default function BackofficePage() {
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [testOtp, setTestOtp] = useState("");
  const [otpRequested, setOtpRequested] = useState(false);
  const [token, setToken] = useState("");
  const [profile, setProfile] = useState<SessionProfile | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [pendingRoles, setPendingRoles] = useState<PendingRole[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [staffPhone, setStaffPhone] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeKitchensExpanded, setActiveKitchensExpanded] = useState(false);

  const workspaceRole = profile?.activeRole as WorkspaceRole | undefined;
  const isAdmin = workspaceRole === "ADMIN";

  const loadWorkspace = useCallback(async (accessToken: string, role: WorkspaceRole) => {
    const data = await requestApi<Overview>("/backoffice/overview", accessToken);
    setOverview(data);
    if (role === "ADMIN") {
      const [requests, staffMembers] = await Promise.all([
        requestApi<PendingRole[]>("/roles/admin/requests", accessToken),
        requestApi<StaffMember[]>("/roles/admin/staff", accessToken),
      ]);
      setPendingRoles(requests);
      setStaff(staffMembers);
    }
  }, []);

  async function refreshWorkspaceData() {
    if (!token || !workspaceRole) return;
    setRefreshing(true);
    setError("");
    setNotice("");
    try {
      await activateWorkspace(token);
      setNotice("Dashboard data refreshed.");
    } catch (cause) {
      setError(readableApiError(cause, "Could not refresh dashboard data."));
    } finally {
      setRefreshing(false);
    }
  }

  const activateWorkspace = useCallback(async (accessToken: string) => {
    const current = await requestApi<SessionProfile>("/roles/me", accessToken);
    const activeRoles = current.roles
      .filter((role) => role.status === "ACTIVE")
      .map((role) => role.role);
    const role: WorkspaceRole | undefined = activeRoles.includes("ADMIN")
      ? "ADMIN"
      : activeRoles.includes("STAFF")
        ? "STAFF"
        : undefined;
    if (!role) throw new Error("This phone number is not authorised for the company workspace.");

    let activeToken = accessToken;
    if (current.activeRole !== role) {
      const switched = await requestApi<{ accessToken: string }>("/roles/switch", accessToken, {
        method: "POST",
        body: JSON.stringify({ role }),
      });
      activeToken = switched.accessToken;
      window.sessionStorage.setItem("sevora.accessToken", activeToken);
    }
    const activeProfile = { ...current, activeRole: role };
    setToken(activeToken);
    setProfile(activeProfile);
    await loadWorkspace(activeToken, role);
  }, [loadWorkspace]);

  useEffect(() => {
    const startedAt = Date.now();
    let active = true;
    const finishSessionCheck = () => {
      const delay = Math.max(0, 400 - (Date.now() - startedAt));
      window.setTimeout(() => {
        if (!active) return;
        setBusy(false);
        setCheckingSession(false);
      }, delay);
    };
    const storedToken = window.sessionStorage.getItem("sevora.accessToken");
    const storedRefreshToken = window.sessionStorage.getItem("sevora.refreshToken");
    if (!storedToken && !storedRefreshToken) {
      finishSessionCheck();
      return () => { active = false; };
    }
    setBusy(true);
    let sessionToken: Promise<string>;
    if (storedToken && hasSessionId(storedToken)) {
      sessionToken = Promise.resolve(storedToken);
    } else if (storedRefreshToken) {
      sessionToken = refreshAccessToken();
    } else if (storedToken) {
      sessionToken = Promise.resolve(storedToken);
    } else {
      return;
    }
    void sessionToken
      .then(activateWorkspace)
      .catch((cause: unknown) => {
        setError(readableApiError(cause, "Could not verify company access."));
      })
      .finally(finishSessionCheck);
    return () => { active = false; };
  }, [activateWorkspace]);

  useEffect(() => {
    if (!token || !workspaceRole) return;
    let active = true;
    const refreshOverview = async () => {
      try {
        const data = await requestApi<Overview>("/backoffice/overview", token);
        if (active) setOverview(data);
      } catch (cause) {
        if (active) setError(readableApiError(cause, "Could not refresh live dashboard data."));
      }
    };
    const interval = window.setInterval(() => void refreshOverview(), 15000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [token, workspaceRole]);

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
      const result = await response.json() as { testOtp?: string; message?: string };
      if (!response.ok) throw new Error(result.message ?? "Could not send verification code.");
      setTestOtp(result.testOtp ?? "");
      setOtpRequested(true);
    } catch (cause) {
      setError(readableApiError(cause, "Could not send verification code."));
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
      const result = await response.json() as {
        accessToken?: string;
        refreshToken?: string;
        message?: string;
      };
      if (!response.ok || !result.accessToken) {
        throw new Error(result.message ?? "Could not verify the code.");
      }
      window.sessionStorage.setItem("sevora.accessToken", result.accessToken);
      if (result.refreshToken) window.sessionStorage.setItem("sevora.refreshToken", result.refreshToken);
      await activateWorkspace(result.accessToken);
    } catch (cause) {
      setError(readableApiError(cause, "Could not verify company access."));
    } finally {
      setBusy(false);
    }
  }

  async function decide(requestId: string, decision: "approve" | "reject") {
    if (!token) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestApi(`/roles/admin/${requestId}/${decision}`, token, { method: "PATCH" });
      await loadWorkspace(token, "ADMIN");
      setNotice(`Request ${decision}d.`);
    } catch (cause) {
      setError(readableApiError(cause, "Could not update the role request."));
    } finally {
      setBusy(false);
    }
  }

  async function addStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestApi("/roles/admin/staff", token, {
        method: "POST",
        body: JSON.stringify({ phone: staffPhone }),
      });
      setStaffPhone("");
      await loadWorkspace(token, "ADMIN");
      setNotice("Staff access granted. They can sign in at this back-office URL.");
    } catch (cause) {
      setError(readableApiError(cause, "Could not grant staff access."));
    } finally {
      setBusy(false);
    }
  }

  function signOut() {
    window.sessionStorage.removeItem("sevora.accessToken");
    window.sessionStorage.removeItem("sevora.refreshToken");
    setToken("");
    setProfile(null);
    setOverview(null);
    setPendingRoles([]);
    setStaff([]);
    setPhone("");
    setOtp("");
    setTestOtp("");
    setOtpRequested(false);
    setError("");
    setNotice("");
  }

  if (checkingSession) return <SevoraLoader fullScreen />;

  return (
    <main className="backoffice-shell">
      <header className="backoffice-header">
        <a href="/" aria-label="SEVORA Company Workspace" className="backoffice-brand">
          <SevoraLogo size={42} />
          <small>COMPANY WORKSPACE</small>
        </a>
        {profile && <div className="backoffice-user"><span>{profile.displayName ?? profile.phone}</span><b>{workspaceRole}</b><button onClick={signOut}>Sign out</button></div>}
      </header>

      {!profile ? (
        <section className="backoffice-login panel">
          <p className="eyebrow">INTERNAL ACCESS ONLY</p>
          <h1>Company workspace</h1>
          <p>Sign in with an authorised Admin or Staff phone number. This workspace is separate from the customer app.</p>
          {!otpRequested ? (
            <form onSubmit={(event) => void requestOtp(event)}>
              <label>Phone number<input required type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+91 98765 43210" /></label>
              <button className="primary" type="submit" disabled={busy}>
                {busy ? <span className="button-loading"><SevoraLoader />Sending code…</span> : "Send sign-in code"}
              </button>
            </form>
          ) : (
            <form onSubmit={(event) => void verifyOtp(event)}>
              <label>Verification code<input required inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={(event) => setOtp(event.target.value)} /></label>
              {testOtp && <p className="test-otp">Development OTP: <strong>{testOtp}</strong></p>}
              <button className="primary" type="submit" disabled={busy}>
                {busy ? <span className="button-loading"><SevoraLoader />Verifying…</span> : "Verify company access"}
              </button>
            </form>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
        </section>
      ) : (
        <>
          <section className="backoffice-intro">
            <div><p className="eyebrow">OPERATIONS</p><h1>{isAdmin ? "Admin dashboard" : "Staff dashboard"}</h1><p>Live SEVORA activity from the shared marketplace database.</p></div>
            <button className="secondary" type="button" disabled={refreshing} onClick={() => void refreshWorkspaceData()}>
              {refreshing ? <span className="button-loading"><SevoraLoader />Refreshing data...</span> : "Refresh data"}
            </button>
          </section>
          {error && <p className="form-error" role="alert">{error}</p>}
          {notice && <p className="notice" role="status">{notice}</p>}

          {overview ? (
            <>
              <section className={isAdmin ? "metrics metrics-admin" : "metrics"}>
                <article><span>Orders today</span><strong>{overview.ordersToday}</strong></article>
                {isAdmin ? (
                  <button
                    className="metric-action"
                    type="button"
                    aria-expanded={activeKitchensExpanded}
                    aria-controls="active-kitchen-details"
                    onClick={() => setActiveKitchensExpanded((expanded) => !expanded)}
                  >
                    <span>Online kitchens · view contacts</span><strong>{overview.activeKitchens}</strong>
                  </button>
                ) : <article><span>Online kitchens</span><strong>{overview.activeKitchens}</strong></article>}
                <article><span>Online riders</span><strong>{overview.onlineRiders}</strong></article>
                <article><span>Gross order value today</span><strong>Rs {(overview.grossTodayPaise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</strong></article>
                {isAdmin && (
                  <article>
                    <span>Platform earnings · 10% commission</span>
                    <strong>Rs {((overview.platformEarningsPaise ?? 0) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</strong>
                  </article>
                )}
              </section>
              {isAdmin && activeKitchensExpanded && (
                <section className="panel" id="active-kitchen-details" aria-label="Active kitchen contacts">
                  <div className="panel-heading"><div><p className="eyebrow">ONLINE NOW</p><h2>Active kitchens</h2></div></div>
                  {(overview.activeKitchenDetails ?? []).length === 0
                    ? <p className="muted">No kitchens are currently online.</p>
                    : (overview.activeKitchenDetails ?? []).map((kitchen) => (
                      <div className="list-row" key={kitchen.id}>
                        <div><strong>{kitchen.name}</strong><span>{kitchen.owner.displayName ?? "Kitchen owner"}</span></div>
                        <a href={`tel:${kitchen.owner.phone}`}>{kitchen.owner.phone}</a>
                      </div>
                    ))}
                </section>
              )}
              <section className="panel">
                <div className="panel-heading"><div><p className="eyebrow">MARKETPLACE</p><h2>Recent orders</h2></div><span className="badge">{overview.pendingApprovals} pending role approvals</span></div>
                {overview.recentOrders.length === 0 ? <p className="muted">No orders have been placed yet.</p> : (
                  <div className="table-wrap">
                    <table><thead><tr><th>Order</th><th>Kitchen</th><th>Customer</th><th>Items</th><th>Status</th><th>Total</th></tr></thead>
                      <tbody>{overview.recentOrders.map((order) => (
                        <tr key={order.id}>
                          <td>{order.id.slice(0, 8)}</td>
                          <td>{order.kitchen.name}</td>
                          <td>{order.customer.displayName ?? order.customer.phone}</td>
                          <td>{order.items.map((item) => `${item.quantity} × ${item.dish.name}`).join(", ")}</td>
                          <td>{order.status.replace(/_/g, " ")}</td>
                          <td>Rs {(order.totalPaise / 100).toFixed(2)}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          ) : <section className="panel"><p className="inline-loading"><SevoraLoader /><span>Loading company data…</span></p></section>}

          {isAdmin && (
            <div className="admin-sections">
              <section className="panel">
                <div className="panel-heading"><div><p className="eyebrow">ONBOARDING</p><h2>Pending role approvals</h2></div><span className="badge">{pendingRoles.length}</span></div>
                {pendingRoles.length === 0 ? <p className="muted">No kitchen or rider applications need review.</p> : pendingRoles.map((request) => (
                  <article className="list-row" key={request.id}>
                    <div><strong>{request.user.displayName ?? request.user.phone}</strong><span>{request.role} · {request.user.phone}</span></div>
                    <div className="actions"><button className="secondary" disabled={busy} onClick={() => void decide(request.id, "reject")}>Reject</button><button className="primary" disabled={busy} onClick={() => void decide(request.id, "approve")}>Approve</button></div>
                  </article>
                ))}
              </section>
              <section className="panel">
                <div className="panel-heading"><div><p className="eyebrow">ACCESS CONTROL</p><h2>Company staff</h2></div><span className="badge">{staff.length}</span></div>
                <form className="staff-form" onSubmit={(event) => void addStaff(event)}>
                  <label>Staff phone number<input required type="tel" value={staffPhone} onChange={(event) => setStaffPhone(event.target.value)} placeholder="+91 98765 43210" /></label>
                  <button className="primary" disabled={busy}>
                    {busy ? <span className="button-loading"><SevoraLoader />Granting access…</span> : "Grant staff access"}
                  </button>
                </form>
                <p className="muted">The staff member must sign in to SEVORA once before you can grant access.</p>
                {staff.map((member) => <div className="staff-row" key={member.id}><strong>{member.user.displayName ?? member.user.phone}</strong><span>{member.user.phone}</span></div>)}
              </section>
            </div>
          )}
        </>
      )}
      <footer>SEVORA Internal · Admin controls are limited to authorised accounts.</footer>
    </main>
  );
}
