"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { getApiBaseUrl } from "./api-url";
import { SevoraLoader } from "../components/SevoraLoader";

interface RiderLocation {
  latitude: number | string;
  longitude: number | string;
  accuracyM: number | string | null;
  recordedAt: string;
}

interface RiderItem {
  name: string;
  quantity: number;
}

interface RiderJob {
  id: string;
  status: string;
  deliveryStatus?: string;
  totalPaise: number;
  deliveryPaise: number;
  kitchen: {
    name: string;
    address: string;
    latitude: number | string | null;
    longitude: number | string | null;
  };
  address?: {
    line1: string;
    city: string;
    state: string;
    postalCode: string;
    latitude: number | string | null;
    longitude: number | string | null;
  };
  customer?: { displayName: string | null; phone: string };
  items: RiderItem[];
}

interface RiderDashboard {
  rider: { online: boolean; radiusKm: number } | null;
  currentLocation: RiderLocation | null;
  completedToday: number;
  availableJobs: RiderJob[];
  deliveries: RiderJob[];
}

interface RiderSession {
  id: string;
  activeRole: string;
}

function getToken(): string | null {
  return window.sessionStorage.getItem("sevora.accessToken");
}

async function requestApi<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const token = getToken();
  if (!token) throw new Error("Sign in to use Rider mode.");
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = await response.json() as T & { message?: string };
  if (!response.ok) {
    throw new Error(typeof result.message === "string" ? result.message : "The rider request failed.");
  }
  return result;
}

function mapLink(latitude: number | string | null, longitude: number | string | null, address?: string) {
  if (latitude !== null && longitude !== null) {
    return `https://www.openstreetmap.org/?mlat=${Number(latitude)}&mlon=${Number(longitude)}#map=16/${Number(latitude)}/${Number(longitude)}`;
  }
  return address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
    : null;
}

export function RiderView({
  session,
  online,
  setOnline,
  setOnlineFromApi,
}: {
  session: RiderSession | null;
  online: boolean;
  setOnline: (value: boolean) => void;
  setOnlineFromApi: (value: boolean) => void;
}) {
  const [dashboard, setDashboard] = useState<RiderDashboard | null>(null);
  const [error, setError] = useState("");
  const [locationMessage, setLocationMessage] = useState("");
  const [busyJob, setBusyJob] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [manualLatitude, setManualLatitude] = useState("");
  const [manualLongitude, setManualLongitude] = useState("");
  const [currentPosition, setCurrentPosition] = useState<{ latitude: number; longitude: number; accuracyM: number | null } | null>(null);
  const [completedEarnings, setCompletedEarnings] = useState<number | null>(null);
  const [notificationMessage, setNotificationMessage] = useState("");
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>("default");
  const knownAvailableJobs = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (typeof Notification !== "undefined") setNotificationPermission(Notification.permission);
  }, []);

  useEffect(() => {
    if (!session || session.activeRole !== "RIDER") {
      setDashboard(null);
      setOnlineFromApi(false);
      return;
    }

    let active = true;
    const loadDashboard = async () => {
      const result = await requestApi<RiderDashboard>("/rider/dashboard");
      if (!active) return;
      setDashboard(result);
      setOnlineFromApi(result.rider?.online ?? false);
      setError("");

      const currentJobs = result.availableJobs;
      const newJobs = result.rider?.online
        ? currentJobs.filter((job) => !knownAvailableJobs.current.has(job.id))
        : [];
      knownAvailableJobs.current = result.rider?.online
        ? new Set(currentJobs.map((job) => job.id))
        : new Set();
      if (newJobs.length > 0) {
        const job = newJobs[0];
        const body = newJobs.length === 1
          ? `Order ${job.id.slice(0, 8)} is available. Expected earnings: Rs ${(job.deliveryPaise / 100).toFixed(2)}.`
          : `${newJobs.length} new deliveries are available to accept.`;
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification("New SEVORA delivery", { body, tag: "sevora-new-deliveries" });
          setNotificationMessage("");
        } else {
          setNotificationMessage(`${body} Allow browser notifications to receive alerts when this tab is in the background.`);
        }
      }
    };

    void loadDashboard().catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Could not load rider assignments.");
    });
    const interval = window.setInterval(() => {
      void loadDashboard().catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not refresh rider assignments.");
      });
    }, 10000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [refreshKey, session, setOnlineFromApi]);

  async function enableRiderNotifications() {
    if (typeof Notification === "undefined") {
      setNotificationMessage("This browser does not support notifications. Keep the Rider tab open to see new deliveries.");
      return;
    }
    if (Notification.permission === "granted") {
      setNotificationPermission("granted");
      setNotificationMessage("");
      return;
    }
    if (Notification.permission === "denied") {
      setNotificationPermission("denied");
      setNotificationMessage("Browser notifications are blocked. Allow them in browser site settings to receive alerts.");
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);
      setNotificationMessage(permission === "granted"
        ? ""
        : "Browser notifications are off. Keep the Rider tab open to see new deliveries.");
    } catch {
      setNotificationMessage("Could not enable browser notifications. Keep the Rider tab open to see new deliveries.");
    }
  }

  async function toggleAvailability() {
    if (!online) {
      await enableRiderNotifications();
    }
    setOnline(!online);
  }

  useEffect(() => {
    if (!session || session.activeRole !== "RIDER" || !online) return;
    if (!navigator.geolocation || !window.isSecureContext) {
      setLocationMessage("Live GPS needs HTTPS on a phone. You can enter coordinates below or open this app on localhost.");
      return;
    }

    let lastSentAt = 0;
    const watcher = navigator.geolocation.watchPosition(
      (position) => {
        const location = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracyM: position.coords.accuracy,
        };
        setCurrentPosition(location);
        setLocationMessage("Sharing your live location.");
        if (Date.now() - lastSentAt < 15000) return;
        lastSentAt = Date.now();
        void requestApi("/rider/location", "POST", location)
          .then(() => setRefreshKey((current) => current + 1))
          .catch((cause: unknown) => {
            setLocationMessage(cause instanceof Error ? cause.message : "Could not send your location.");
          });
      },
      (cause) => setLocationMessage(cause.message || "Location permission was denied."),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(watcher);
  }, [online, session]);

  const lastLocation = useMemo(() => {
    if (currentPosition) return currentPosition;
    if (!dashboard?.currentLocation) return null;
    return {
      latitude: Number(dashboard.currentLocation.latitude),
      longitude: Number(dashboard.currentLocation.longitude),
      accuracyM: dashboard.currentLocation.accuracyM === null
        ? null
        : Number(dashboard.currentLocation.accuracyM),
    };
  }, [currentPosition, dashboard?.currentLocation]);

  async function submitManualLocation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const latitude = Number(manualLatitude);
    const longitude = Number(manualLongitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      setLocationMessage("Enter a valid latitude and longitude.");
      return;
    }
    try {
      const location = { latitude, longitude, accuracyM: null };
      await requestApi("/rider/location", "POST", location);
      setCurrentPosition(location);
      setLocationMessage("Location updated.");
      setRefreshKey((current) => current + 1);
    } catch (cause) {
      setLocationMessage(cause instanceof Error ? cause.message : "Could not update your location.");
    }
  }

  async function updateJob(orderId: string, action: "accept" | "reject" | "pickup") {
    setBusyJob(orderId);
    setError("");
    try {
      const method = action === "pickup" ? "PATCH" : "POST";
      await requestApi(`/rider/orders/${orderId}/${action}`, method);
      setRefreshKey((current) => current + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update delivery.");
    } finally {
      setBusyJob("");
    }
  }

  async function completeDelivery(orderId: string, otp: string): Promise<boolean> {
    setBusyJob(orderId);
    setError("");
    try {
      const completed = await requestApi<{ deliveryPaise: number }>(
        `/rider/orders/${orderId}/deliver`,
        "PATCH",
        { otp },
      );
      setCompletedEarnings(completed.deliveryPaise);
      setRefreshKey((current) => current + 1);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not complete delivery.");
      return false;
    } finally {
      setBusyJob("");
    }
  }

  if (!session || session.activeRole !== "RIDER") {
    return (
      <section className="panel">
        <h2>Sign in as an approved Delivery Partner</h2>
        <p className="settings-help">Rider availability, assignments, and location sync to SEVORA after your Rider role is approved.</p>
      </section>
    );
  }

  return (
    <>
      <div className="rider-hero">
        <div>
          <p className="eyebrow">Delivery status</p>
          <h2>{online ? "You are available" : "You are offline"}</h2>
          <p className="settings-help">You will see kitchen-confirmed orders within your service area.</p>
          {online && typeof Notification !== "undefined" && notificationPermission !== "granted" && (
            <button className="secondary" type="button" onClick={() => void enableRiderNotifications()}>
              Enable browser notifications
            </button>
          )}
        </div>
        <button
          className={online ? "toggle on" : "toggle"}
          role="switch"
          aria-checked={online}
          aria-label="Rider availability"
          onClick={() => void toggleAvailability()}
        >
          <span />
        </button>
      </div>

      <div className="metric-grid">
        <Metric label="Available deliveries" value={String(dashboard?.availableJobs.length ?? 0)} />
        <Metric label="Active deliveries" value={String(dashboard?.deliveries.length ?? 0)} />
        <Metric label="Completed today" value={String(dashboard?.completedToday ?? 0)} />
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {notificationMessage && <p className="form-feedback" role="status">{notificationMessage}</p>}

      <section className="panel delivery-card">
        <div className="panel-title">
          <div><h2>Your location</h2><p className="settings-help">Only active SEVORA deliveries can see your shared position.</p></div>
          <button className="secondary" onClick={() => setRefreshKey((current) => current + 1)}>Refresh</button>
        </div>
        {lastLocation ? (
          <div className="rider-location">
            <strong>{lastLocation.latitude.toFixed(5)}, {lastLocation.longitude.toFixed(5)}</strong>
            {lastLocation.accuracyM !== null && <span>Accuracy ±{Math.round(lastLocation.accuracyM)} m</span>}
            <a className="text-button" href={mapLink(lastLocation.latitude, lastLocation.longitude) ?? "#"} target="_blank" rel="noreferrer">View on OpenStreetMap</a>
          </div>
        ) : <p className="settings-help">No location has been shared yet.</p>}
        {locationMessage && <p className="settings-help" role="status">{locationMessage}</p>}
        {online && (
          <form className="form-grid" onSubmit={(event) => void submitManualLocation(event)}>
            <label>Latitude<input required type="number" step="any" min="-90" max="90" value={manualLatitude} onChange={(event) => setManualLatitude(event.target.value)} /></label>
            <label>Longitude<input required type="number" step="any" min="-180" max="180" value={manualLongitude} onChange={(event) => setManualLongitude(event.target.value)} /></label>
            <button className="secondary" type="submit">Update location manually</button>
          </form>
        )}
      </section>

      <section className="panel">
        <div className="panel-title"><h2>Available deliveries</h2><span className="status green">{dashboard?.availableJobs.length ?? 0}</span></div>
        {!online && <p className="settings-help">Go online to receive available deliveries.</p>}
        {online && dashboard?.availableJobs.length === 0 && <p className="settings-help">No kitchen-confirmed deliveries are available right now.</p>}
        {dashboard?.availableJobs.map((job) => (
          <article className="rider-job" key={job.id}>
            <div className="panel-title">
              <div><strong>Order {job.id.slice(0, 8)}</strong><p>{job.items.map((item) => `${item.quantity} × ${item.name}`).join(", ")}</p></div>
              <strong>Expected earnings Rs {(job.deliveryPaise / 100).toFixed(2)}</strong>
            </div>
            <p><strong>Pickup:</strong> {job.kitchen.name} · {job.kitchen.address}</p>
            {mapLink(job.kitchen.latitude, job.kitchen.longitude, job.kitchen.address) && (
              <a className="text-button" href={mapLink(job.kitchen.latitude, job.kitchen.longitude, job.kitchen.address) ?? "#"} target="_blank" rel="noreferrer">Navigate to kitchen</a>
            )}
            <button className="primary" disabled={busyJob === job.id} onClick={() => void updateJob(job.id, "accept")}>
              {busyJob === job.id ? <span className="button-loading"><SevoraLoader size={22} />Updating...</span> : "Accept delivery"}
            </button>
          </article>
        ))}
      </section>

      <section className="panel">
        <div className="panel-title"><h2>My deliveries</h2><span className="status amber">{dashboard?.deliveries.length ?? 0} active</span></div>
        {dashboard?.deliveries.length === 0 && <p className="settings-help">Accepted deliveries will appear here.</p>}
        {dashboard?.deliveries.map((job) => (
          <RiderDelivery
            key={job.id}
            job={job}
            busy={busyJob === job.id}
            onReject={() => void updateJob(job.id, "reject")}
            onPickup={() => void updateJob(job.id, "pickup")}
            onDeliver={(otp) => completeDelivery(job.id, otp)}
          />
        ))}
      </section>
      {completedEarnings !== null && (
        <div className="rider-earnings-backdrop">
          <section className="rider-earnings-dialog" role="dialog" aria-modal="true" aria-labelledby="delivery-earnings-title">
            <p className="eyebrow">DELIVERY COMPLETED</p>
            <h2 id="delivery-earnings-title">Your earnings</h2>
            <p>The delivery OTP was accepted and cleared.</p>
            <strong>Rs {(completedEarnings / 100).toFixed(2)}</strong>
            <span>Delivery charge paid by the customer</span>
            <button className="primary" type="button" onClick={() => setCompletedEarnings(null)}>Continue</button>
          </section>
        </div>
      )}
    </>
  );
}

function RiderDelivery({
  job,
  busy,
  onReject,
  onPickup,
  onDeliver,
}: {
  job: RiderJob;
  busy: boolean;
  onReject: () => void;
  onPickup: () => void;
  onDeliver: (otp: string) => Promise<boolean>;
}) {
  const [otp, setOtp] = useState("");
  const isPickedUp = job.deliveryStatus === "PICKED_UP";
  const destination = isPickedUp ? job.address : null;
  const addressText = destination
    ? `${destination.line1}, ${destination.city}, ${destination.state} ${destination.postalCode}`
    : job.kitchen.address;
  const destinationName = isPickedUp ? "Customer" : job.kitchen.name;
  const route = mapLink(
    destination?.latitude ?? job.kitchen.latitude,
    destination?.longitude ?? job.kitchen.longitude,
    addressText,
  );

  return (
    <article className="rider-job">
      <div className="panel-title">
        <div><strong>Order {job.id.slice(0, 8)} · {isPickedUp ? "Picked up" : "Assigned"}</strong><p>{job.items.map((item) => `${item.quantity} × ${item.name}`).join(", ")}</p></div>
        <strong>Delivery earnings Rs {(job.deliveryPaise / 100).toFixed(2)}</strong>
      </div>
      <p><strong>{destinationName}:</strong> {addressText}</p>
      {job.customer && <p><strong>Contact:</strong> {job.customer.displayName ?? "Customer"} · {job.customer.phone}</p>}
      {route && <a className="text-button" href={route} target="_blank" rel="noreferrer">Open route in Maps</a>}
      <div className="action-row">
        {!isPickedUp && <button className="danger" disabled={busy} onClick={onReject}>Release delivery</button>}
        {!isPickedUp && <button className="primary" disabled={busy} onClick={onPickup}>
          {busy ? <span className="button-loading"><SevoraLoader size={22} />Updating...</span> : "Confirm pickup"}
        </button>}
      </div>
      {isPickedUp && (
        <form className="form-grid" onSubmit={async (event) => {
          event.preventDefault();
          if (await onDeliver(otp)) setOtp("");
        }}>
          <label>Customer delivery code<input required inputMode="numeric" pattern="[0-9]{4,6}" value={otp} onChange={(event) => setOtp(event.target.value)} /></label>
          <button className="primary" type="submit" disabled={busy}>
            {busy ? <span className="button-loading"><SevoraLoader size={22} />Completing...</span> : "Confirm delivered"}
          </button>
        </form>
      )}
    </article>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <article className="metric"><p>{label}</p><strong>{value}</strong></article>;
}
