"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useParams } from "next/navigation";
import { WelcomeFlow } from "../../welcome-flow";
import { getApiBaseUrl } from "../../api-url";
import { SevoraLoader } from "../../../components/SevoraLoader";
import { SevoraLogo } from "../../../components/SevoraLogo";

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

interface GroupItem {
  dishId: string;
  quantity: number;
  spice?: string;
  sweetness?: string;
}

interface GroupDish {
  id: string;
  name: string;
  dishType: "SAVOURY" | "SWEET";
  basePricePaise: number;
  customerPricePaise: number;
  customerDeliveryPaise: number;
  customerPlatformFeePaise: number;
  customerProcessingPaise: number;
  portionsLeft: number;
  prepTimeMinutes: number;
}

interface GroupParticipant {
  id: string;
  userId: string | null;
  displayName: string;
  items: GroupItem[];
}

interface GroupData {
  id: string;
  participantCount: number;
  groupDeliveryPaise: number;
  joinedCount: number;
  status: string;
  kitchen: { id: string; name: string; dishes: GroupDish[] };
  participants: GroupParticipant[];
  order: { id: string; status: string; totalPaise: number } | null;
  isOrganizer: boolean;
  hasJoined: boolean;
  currentUserItems: GroupItem[];
}

async function requestApi<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const result = (await response.json()) as T & { message?: string };
  if (!response.ok) {
    throw new Error(typeof result.message === "string" ? result.message : "The request could not be completed.");
  }
  return result;
}

export default function GroupInvitePage() {
  const params = useParams<{ invitation: string }>();
  const invitation = params.invitation;
  const [profile, setProfile] = useState<SessionProfile | null>(null);
  const [token, setToken] = useState("");
  const [group, setGroup] = useState<GroupData | null>(null);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [customizations, setCustomizations] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [previewError, setPreviewError] = useState("");

  const activateCustomerSession = useCallback(async (nextProfile: SessionProfile, tokens: Tokens) => {
    if (!nextProfile.roles.some((role) => role.role === "CUSTOMER" && role.status === "ACTIVE")) {
      throw new Error("An active Customer role is required to join this order.");
    }
    let accessToken = tokens.accessToken;
    if (nextProfile.activeRole !== "CUSTOMER") {
      const switched = await requestApi<{ accessToken: string }>("/roles/switch", accessToken, {
        method: "POST",
        body: JSON.stringify({ role: "CUSTOMER" }),
      });
      accessToken = switched.accessToken;
    }
    window.sessionStorage.setItem("sevora.accessToken", accessToken);
    window.sessionStorage.setItem("sevora.refreshToken", tokens.refreshToken);
    setProfile({ ...nextProfile, activeRole: "CUSTOMER" });
    setToken(accessToken);
  }, []);

  useEffect(() => {
    const storedToken = window.sessionStorage.getItem("sevora.accessToken");
    if (!storedToken) {
      setLoading(false);
      return;
    }
    void (async () => {
      const currentProfile = await requestApi<SessionProfile>("/roles/me", storedToken);
      await activateCustomerSession(currentProfile, {
        accessToken: storedToken,
        refreshToken: window.sessionStorage.getItem("sevora.refreshToken") ?? "",
      });
    })()
      .catch((cause: unknown) => setPreviewError(
        cause instanceof Error ? cause.message : "Could not activate Customer access.",
      ))
      .finally(() => setLoading(false));
  }, [activateCustomerSession]);

  useEffect(() => {
    if (!token || !invitation) return;
    let active = true;
    setLoading(true);
    setError("");
    void (async () => {
      const current = await requestApi<GroupData>(`/group-orders/${invitation}`, token);
      const joined = current.hasJoined
        ? current
        : await requestApi<GroupData>(`/group-orders/${invitation}/join`, token, {
          method: "POST",
          body: JSON.stringify({}),
        });
      if (!active) return;
      setGroup(joined);
      setQuantities(Object.fromEntries(joined.currentUserItems.map((item) => [item.dishId, item.quantity])));
      setCustomizations(Object.fromEntries(joined.currentUserItems.map((item) => [
        item.dishId,
        item.sweetness ?? item.spice ?? "MEDIUM",
      ])));
    })()
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not open this group invitation.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [invitation, token]);

  const contributions = useMemo(() => {
    if (!group) return [];
    const rows = [
      { name: group.isOrganizer ? "You (organizer)" : "Organizer", items: group.isOrganizer ? group.currentUserItems : [] },
      ...group.participants.map((participant) => ({
        name: group.isOrganizer && participant.userId === profile?.id ? "You" : participant.displayName,
        items: participant.items,
      })),
    ];
    return rows.filter((row) => row.items.length > 0);
  }, [group, profile?.id]);

  const groupQuote = useMemo(() => {
    if (!group) return null;
    const items = [
      ...group.participants
        .filter((participant) => participant.userId !== profile?.id)
        .flatMap((participant) => participant.items),
      ...Object.entries(quantities)
        .filter(([, quantity]) => quantity > 0)
        .map(([dishId, quantity]) => ({ dishId, quantity })),
    ];
    const subtotal = items.reduce((quote, item) => {
      const dish = group.kitchen.dishes.find((entry) => entry.id === item.dishId);
      if (!dish) return quote;
      return {
        foodPaise: quote.foodPaise + dish.basePricePaise * item.quantity,
        platformFeePaise: quote.platformFeePaise + dish.customerPlatformFeePaise * item.quantity,
        quantity: quote.quantity + item.quantity,
      };
    }, { foodPaise: 0, platformFeePaise: 0, quantity: 0 });
    if (subtotal.quantity === 0) return null;
    const deliveryPaise = group.groupDeliveryPaise;
    const processingPaise = Math.round((subtotal.foodPaise + deliveryPaise) * 0.02);
    return {
      foodPaise: subtotal.foodPaise,
      deliveryPaise,
      platformFeePaise: subtotal.platformFeePaise,
      processingPaise,
      totalPaise: subtotal.foodPaise + deliveryPaise + subtotal.platformFeePaise + processingPaise,
    };
  }, [group, profile?.id, quantities]);

  async function saveItems(): Promise<GroupData> {
    if (!group) throw new Error("The group order is not loaded.");
    const items = Object.entries(quantities)
      .filter(([, quantity]) => quantity > 0)
      .map(([dishId, quantity]) => {
        const dish = group.kitchen.dishes.find((entry) => entry.id === dishId);
        const customization = customizations[dishId] ?? "MEDIUM";
        return {
          dishId,
          quantity,
          ...(dish?.dishType === "SWEET" ? { sweetness: customization } : { spice: customization }),
        };
      });
    const saved = await requestApi<GroupData>(`/group-orders/${invitation}/items`, token, {
      method: "PUT",
      body: JSON.stringify({ items }),
    });
    setGroup(saved);
    setNotice("Your dishes are saved.");
    return saved;
  }

  async function submitItems(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await saveItems();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your dishes.");
    } finally {
      setBusy(false);
    }
  }

  async function checkout() {
    if (!group?.isOrganizer) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      let order = group.order;
      if (!order) {
        await saveItems();
        const created = await requestApi<{ id: string }>(`/group-orders/${invitation}/checkout`, token, {
          method: "POST",
          body: JSON.stringify({}),
        });
        order = { id: created.id, status: "PLACED", totalPaise: 0 };
      }
      const payment = await requestApi<{ deliveryOtp: string }>(`/orders/${order.id}/test-payment`, token, {
        method: "POST",
        body: JSON.stringify({}),
      });
      if (!payment.deliveryOtp) throw new Error("Payment succeeded but the delivery code was not returned.");
      const updated = await requestApi<GroupData>(`/group-orders/${invitation}`, token);
      setGroup(updated);
      setNotice(`The group order is paid with test payment. Delivery code ${payment.deliveryOtp}; share it with the rider only when the order arrives. No money was charged.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not complete the group checkout.");
      try {
        const updated = await requestApi<GroupData>(`/group-orders/${invitation}`, token);
        setGroup(updated);
      } catch {
        // Keep the original checkout error visible if refreshing the group also fails.
      }
    } finally {
      setBusy(false);
    }
  }

  if (!profile || !token) {
    return (
      <main className="group-invite-shell">
        <section className="panel group-signin-panel">
          <p className="eyebrow">SEVORA · SHARED GROUP ORDER</p>
          <h1>Join your group meal</h1>
          <p>Sign in with your phone to choose dishes. The organizer will pay one combined bill.</p>
          {previewError && <p className="form-error" role="alert">{previewError}</p>}
        </section>
        <WelcomeFlow
          onComplete={(nextProfile, tokens) => {
            setError("");
            void activateCustomerSession(nextProfile, tokens).catch((cause: unknown) =>
              setError(cause instanceof Error ? cause.message : "Could not activate Customer access."),
            );
          }}
          onPreview={() => setPreviewError("Sign in to join this group and add your dishes.")}
        />
      </main>
    );
  }

  return (
    <main className="group-invite-shell">
      <header className="group-invite-header">
        <a href="/" className="group-home-link"><SevoraLogo size={36} /></a>
        <span>{profile.displayName ?? profile.phone}</span>
      </header>
      {loading && <SevoraLoader fullScreen label="Loading group order..." />}
      {!loading && error && <section className="panel group-error"><h1>Could not open group order</h1><p role="alert">{error}</p></section>}
      {!loading && group && (
        <>
          <section className="panel group-overview">
            <p className="eyebrow">SHARED ORDER · ONE PAYMENT</p>
            <h1>{group.kitchen.name}</h1>
            <p>{group.joinedCount} of {group.participantCount} people joined. Each person chooses their own dishes; the organizer pays once.</p>
            {group.order && (
              <p className="group-order-total">
                Combined total: <strong>Rs {(group.order.totalPaise / 100).toFixed(2)}</strong>
                <span> · {group.order.status.replace(/_/g, " ")}</span>
              </p>
            )}
          </section>

          {group.status === "COLLECTING" ? (
            <form className="panel group-dish-list" onSubmit={(event) => void submitItems(event)}>
              <h2>{group.isOrganizer ? "Choose your dishes" : "Choose your dishes"}</h2>
              {group.kitchen.dishes.map((dish) => (
                <article className="group-dish-row" key={dish.id}>
                  <div className="group-dish-info">
                    <strong>{dish.name}</strong>
                    <span>{dish.dishType === "SWEET" ? "Sweet" : "Savory"} · Food Rs {(dish.basePricePaise / 100).toFixed(2)} per portion · {dish.portionsLeft} available</span>
                  </div>
                  <label className="group-quantity">Qty
                    <input
                      type="number"
                      min="0"
                      max={Math.min(20, dish.portionsLeft)}
                      value={quantities[dish.id] ?? 0}
                      onChange={(event) => setQuantities((current) => ({
                        ...current,
                        [dish.id]: Math.max(0, Math.min(20, Number(event.target.value))),
                      }))}
                    />
                  </label>
                  {(quantities[dish.id] ?? 0) > 0 && (
                    <label className="group-customization">
                      {dish.dishType === "SWEET" ? "Sweetness" : "Spice"}
                      <select
                        value={customizations[dish.id] ?? "MEDIUM"}
                        onChange={(event) => setCustomizations((current) => ({ ...current, [dish.id]: event.target.value }))}
                      >
                        {dish.dishType === "SWEET" ? (
                          <>
                            <option value="LIGHT">Light</option>
                            <option value="MEDIUM">Medium</option>
                            <option value="VERY_SWEET">Extra sweet</option>
                          </>
                        ) : (
                          <>
                            <option value="MILD">Mild</option>
                            <option value="MEDIUM">Medium</option>
                            <option value="HOT">Hot</option>
                          </>
                        )}
                      </select>
                    </label>
                  )}
                </article>
              ))}
              {group.kitchen.dishes.length === 0 && <p>No active dishes are listed for this kitchen yet.</p>}
              {groupQuote && groupQuote.totalPaise > 0 && (
                <div className="payment-breakdown" aria-label="Group order price breakdown">
                  <p className="settings-help">Combined estimate for all saved selections · fees included per serving.</p>
                  <div><span>Food subtotal</span><strong>Rs {(groupQuote.foodPaise / 100).toFixed(2)}</strong></div>
                  <div><span>Delivery fee</span><strong>Rs {(groupQuote.deliveryPaise / 100).toFixed(2)}</strong></div>
                  <div><span>Platform fee</span><strong>Rs {(groupQuote.platformFeePaise / 100).toFixed(2)}</strong></div>
                  <div><span>Payment fee</span><strong>Rs {(groupQuote.processingPaise / 100).toFixed(2)}</strong></div>
                  <div className="payment-total"><span>Combined total</span><strong>Rs {(groupQuote.totalPaise / 100).toFixed(2)}</strong></div>
                </div>
              )}
              <div className="group-form-actions">
                <button className="secondary" type="submit" disabled={busy}>
                  {busy ? <span className="button-loading"><SevoraLoader size={22} />Saving…</span> : "Save my dishes"}
                </button>
                {group.isOrganizer && (
                  <button className="primary" type="button" disabled={busy} onClick={() => void checkout()}>
                    {busy ? <span className="button-loading"><SevoraLoader size={22} />Processing…</span> : group.order ? "Pay combined bill (test)" : "Checkout and pay once"}
                  </button>
                )}
              </div>
            </form>
          ) : group.status === "PAYMENT_PENDING" && group.isOrganizer && group.order ? (
            <section className="panel group-complete">
              <h2>Organizer payment is pending</h2>
              <p>Your combined order is ready. Complete the test payment to confirm it.</p>
              <button className="primary" type="button" disabled={busy} onClick={() => void checkout()}>
                {busy ? <span className="button-loading"><SevoraLoader size={22} />Processing…</span> : "Pay combined bill (test)"}
              </button>
            </section>
          ) : (
            <section className="panel group-complete">
              <h2>Group order closed</h2>
              <p>{group.status === "ORDERED" ? "The organizer completed the combined payment." : "This group is no longer accepting changes."}</p>
            </section>
          )}

          <section className="panel group-contributions">
            <h2>Group contributions</h2>
            {contributions.length === 0 && <p>No dishes have been added yet.</p>}
            {contributions.map((row, index) => (
              <div className="group-contribution" key={`${row.name}-${index}`}>
                <strong>{row.name}</strong>
                <span>{row.items.map((item) => {
                  const dish = group.kitchen.dishes.find((entry) => entry.id === item.dishId);
                  return `${dish?.name ?? "Dish"} × ${item.quantity}`;
                }).join(", ")}</span>
              </div>
            ))}
          </section>
          {notice && <p className="form-feedback" role="status">{notice}</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
        </>
      )}
    </main>
  );
}
