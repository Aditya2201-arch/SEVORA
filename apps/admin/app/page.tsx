"use client";

import { useEffect, useMemo, useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import { WelcomeFlow } from "./welcome-flow";

type Role = "Customer" | "Home Kitchen" | "Rider" | "Settings" | "Admin";
type UserRole = "CUSTOMER" | "KITCHEN" | "RIDER";

interface DishListing {
  id: string;
  kitchenId: string;
  name: string;
  kitchen: string;
  price: number;
  left: number;
  mode: string;
  image: string;
  prep: string;
  ownKitchen: boolean;
}

interface CartItem {
  dish: DishListing;
  quantity: number;
}

interface CustomerAddress {
  id: string;
  label: string | null;
  line1: string;
  city: string;
  postalCode: string;
}

interface UserSession {
  id: string;
  phone: string;
  displayName: string | null;
  activeRole: "CUSTOMER" | "KITCHEN" | "RIDER" | "ADMIN";
  roles: Array<{ role: string; status: string }>;
}

const sampleDishes: DishListing[] = [
  { id: "sample-ap", kitchenId: "sample-own-kitchen", name: "Aloo Puri", kitchen: "Garhwali Rasoi", price: 65, left: 8, mode: "Ready Now", image: "AP", prep: "25 min", ownKitchen: true },
  { id: "sample-dc", kitchenId: "sample-pahadi", name: "Dal Chawal", kitchen: "Pahadi Maa", price: 65, left: 4, mode: "Made to Order", image: "DC", prep: "50 min", ownKitchen: false },
  { id: "sample-ka", kitchenId: "sample-mountain", name: "Kafuli", kitchen: "Mountain Kitchen", price: 65, left: 6, mode: "Made to Order", image: "KA", prep: "45 min", ownKitchen: false },
];

export default function Home() {
  const [role, setRole] = useState<Role>("Customer");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [orderView, setOrderView] = useState("available");
  const [riderOnline, setRiderOnline] = useState(false);
  const [kitchenOnline, setKitchenOnline] = useState(false);
  const [paused, setPaused] = useState(false);
  const [kitchenSetupNeeded, setKitchenSetupNeeded] = useState(false);
  const [participants, setParticipants] = useState(2);
  const [adminAccess, setAdminAccess] = useState(false);
  const [session, setSession] = useState<UserSession | null>(null);
  const [showWelcome, setShowWelcome] = useState(false);
  const [bootstrapped, setBootstrapped] = useState(false);
  const [catalog, setCatalog] = useState<DishListing[]>(sampleDishes);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);

  const cartCount = cart.reduce((total, item) => total + item.quantity, 0);

  useEffect(() => {
    const token = window.sessionStorage.getItem("sevora.accessToken");
    if (!token) {
      setShowWelcome(window.localStorage.getItem("sevora.previewMode") !== "true");
      setBootstrapped(true);
      return;
    }
    fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api"}/roles/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Session verification failed");
        return (await response.json()) as UserSession;
      })
      .then(async (user) => {
        setSession(user);
        setAdminAccess(user.roles.some((item) => item.role === "ADMIN" && item.status === "ACTIVE"));
        setRole(
          user.activeRole === "KITCHEN"
            ? "Home Kitchen"
            : user.activeRole === "RIDER"
              ? "Rider"
              : user.activeRole === "ADMIN"
                ? "Admin"
                : "Customer",
        );
      })
      .catch(() => {
        window.sessionStorage.removeItem("sevora.accessToken");
        window.sessionStorage.removeItem("sevora.refreshToken");
        setShowWelcome(true);
      })
      .finally(() => {
        setBootstrapped(true);
      });
  }, []);

  useEffect(() => {
    if (session?.activeRole !== "KITCHEN") return;
    const token = window.sessionStorage.getItem("sevora.accessToken");
    if (!token) return;
    fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api"}/kitchens/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (response) => {
        if (response.status === 404) {
          setKitchenSetupNeeded(true);
          return null;
        }
        if (!response.ok) throw new Error("Could not load kitchen profile.");
        setKitchenSetupNeeded(false);
        return (await response.json()) as { online: boolean; paused: boolean };
      })
      .then((kitchen) => {
        if (kitchen) {
          setKitchenOnline(kitchen.online);
          setPaused(kitchen.paused);
        }
      })
      .catch((error: unknown) => notify(error instanceof Error ? error.message : "Could not load kitchen availability."));
  }, [session]);

  useEffect(() => {
    if (session?.activeRole !== "CUSTOMER") return;
    const token = window.sessionStorage.getItem("sevora.accessToken");
    if (!token) return;

    Promise.all([
      fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api"}/catalog/dishes`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
      fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api"}/customers/addresses`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    ])
      .then(async ([catalogResponse, addressResponse]) => {
        if (!catalogResponse.ok || !addressResponse.ok) {
          throw new Error("Could not load your menu or delivery addresses.");
        }
        const [catalogResult, addressResult] = await Promise.all([
          catalogResponse.json() as Promise<Array<{
            id: string;
            kitchenId: string;
            name: string;
            basePricePaise: number;
            portionsLeft: number;
            preparationMode: string;
            prepTimeMinutes: number;
            kitchen: { id: string; name: string };
          }>>,
          addressResponse.json() as Promise<CustomerAddress[]>,
        ]);
        setCatalog(catalogResult.map((dish) => ({
          id: dish.id,
          kitchenId: dish.kitchenId,
          name: dish.name,
          kitchen: dish.kitchen.name,
          price: dish.basePricePaise / 100,
          left: dish.portionsLeft,
          mode: dish.preparationMode === "READY_NOW" ? "Ready Now" : "Made to Order",
          image: dish.name.slice(0, 2).toUpperCase(),
          prep: `${dish.prepTimeMinutes} min`,
          ownKitchen: false,
        })));
        setAddresses(addressResult);
      })
      .catch((error: unknown) => notify(error instanceof Error ? error.message : "Could not load customer data."));
  }, [session]);
  const today = useMemo(
    () => new Intl.DateTimeFormat("en-IN", { weekday: "long", month: "short", day: "numeric" }).format(new Date()),
    [],
  );

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }

  function addToCart(dish: DishListing) {
    const existingKitchen = cart[0]?.dish.kitchenId;
    if (existingKitchen && existingKitchen !== dish.kitchenId) {
      notify("Please place one kitchen's meals per order.");
      return;
    }
    setCart((current) => {
      const existing = current.find((item) => item.dish.id === dish.id);
      return existing
        ? current.map((item) => item.dish.id === dish.id
          ? { ...item, quantity: Math.min(item.quantity + 1, dish.left) }
          : item)
        : [...current, { dish, quantity: 1 }];
    });
    notify(`${dish.name} added to cart`);
  }

  async function changeRole(nextRole: Role) {
    if (nextRole === "Admin" && !adminAccess) return;
    const roleTypes: Partial<Record<Role, string>> = {
      Customer: "CUSTOMER",
      "Home Kitchen": "KITCHEN",
      Rider: "RIDER",
      Admin: "ADMIN",
    };
    const roleType = nextRole === "Settings" && (session?.activeRole === "KITCHEN" || session?.activeRole === "RIDER")
      ? "CUSTOMER"
      : roleTypes[nextRole];
    const token = window.sessionStorage.getItem("sevora.accessToken");
    if (roleType && token && session) {
      try {
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api"}/roles/switch`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ role: roleType }),
          },
        );
        if (!response.ok) throw new Error("That role is not currently available.");
        const result = (await response.json()) as { accessToken: string };
        window.sessionStorage.setItem("sevora.accessToken", result.accessToken);
        setSession({ ...session, activeRole: roleType as UserSession["activeRole"] });
      } catch (error) {
        notify(error instanceof Error ? error.message : "Could not switch roles.");
        return;
      }
    }

    if (nextRole !== "Home Kitchen" && kitchenOnline) {
      setKitchenOnline(false);
      if (nextRole === "Customer") {
        notify("Your kitchen is now offline while you’re in Customer mode.");
      }
    }
    if (nextRole !== "Rider" && riderOnline) {
      setRiderOnline(false);
      if (nextRole === "Customer" || nextRole === "Home Kitchen") {
        notify("Your rider status is now offline.");
      }
    }
    setRole(nextRole);
  }

  async function updateKitchenOnline(online: boolean) {
    const token = window.sessionStorage.getItem("sevora.accessToken");
    if (session && token) {
      try {
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api"}/kitchens/availability`,
          {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ online }),
          },
        );
        if (!response.ok) throw new Error("Could not update kitchen availability.");
      } catch (error) {
        notify(error instanceof Error ? error.message : "Could not update kitchen status.");
        return;
      }
    }
    setKitchenOnline(online);
  }

  async function updateKitchenPause(pausedState: boolean) {
    const token = window.sessionStorage.getItem("sevora.accessToken");
    if (session && token) {
      try {
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api"}/kitchens/pause`,
          {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ paused: pausedState }),
          },
        );
        if (!response.ok) throw new Error("Could not update kitchen pause status.");
      } catch (error) {
        notify(error instanceof Error ? error.message : "Could not update kitchen pause.");
        return;
      }
    }
    setPaused(pausedState);
  }

  async function updateRiderOnline(online: boolean) {
    const token = window.sessionStorage.getItem("sevora.accessToken");
    if (session && token) {
      try {
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api"}/rider/availability`,
          {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ online }),
          },
        );
        if (!response.ok) throw new Error("Could not update rider availability.");
      } catch (error) {
        notify(error instanceof Error ? error.message : "Could not update rider status.");
        return;
      }
    }
    setRiderOnline(online);
  }

  const navigation: Role[] = [
    "Customer",
    ...(session
      ? session.roles.some((item) => item.role === "KITCHEN" && item.status === "ACTIVE")
        ? ["Home Kitchen" as const]
        : []
      : ["Home Kitchen" as const]),
    ...(session
      ? session.roles.some((item) => item.role === "RIDER" && item.status === "ACTIVE")
        ? ["Rider" as const]
        : []
      : ["Rider" as const]),
    "Settings",
    ...(adminAccess ? ["Admin" as const] : []),
  ];

  if (!bootstrapped) {
    return <main className="welcome-loading" aria-label="Loading SEVORA">SEVORA</main>;
  }
  if (showWelcome) {
    return (
      <WelcomeFlow
        onPreview={() => {
          window.localStorage.setItem("sevora.previewMode", "true");
          setShowWelcome(false);
        }}
        onComplete={(profile, tokens) => {
          window.localStorage.removeItem("sevora.previewMode");
          window.sessionStorage.setItem("sevora.accessToken", tokens.accessToken);
          window.sessionStorage.setItem("sevora.refreshToken", tokens.refreshToken);
          setSession(profile);
          setAdminAccess(profile.roles.some((item) => item.role === "ADMIN" && item.status === "ACTIVE"));
          setRole(
            profile.activeRole === "KITCHEN"
              ? "Home Kitchen"
              : profile.activeRole === "RIDER"
                ? "Rider"
                : profile.activeRole === "ADMIN"
                  ? "Admin"
                  : "Customer",
          );
          setShowWelcome(false);
        }}
      />
    );
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <button className="brand" onClick={() => changeRole("Customer")} aria-label="SEVORA home">
          <span className="brand-mark">S</span>
          <span>SEVORA</span>
        </button>
        <nav aria-label="Main navigation">
          {navigation.map((item) => (
            <button
              key={item}
              className={role === item ? "nav-item active" : "nav-item"}
              onClick={() => changeRole(item)}
            >
              <span className="nav-dot" />
              {item}
            </button>
          ))}
        </nav>
        <div className="profile-card">
          <div className="avatar">A</div>
          <div>
            <strong>{session?.displayName ?? "SEVORA member"}</strong>
            <small>{session?.phone ?? "Sign in to sync your account"}</small>
          </div>
        </div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">{today}</p>
            <h1>{role === "Customer" ? "Ghar ka khaana, abhi" : `${role} workspace`}</h1>
          </div>
          <div className="top-actions">
            {role === "Customer" && (
              <button className="cart-button" onClick={() => setCartOpen(true)}>
                Cart <b>{cartCount}</b>
              </button>
            )}
            <button className="icon-button" aria-label="Notifications" onClick={() => notify("No new notifications")}>Bell</button>
          </div>
        </header>

        {cartOpen ? (
          <CartCheckout
            cart={cart}
            setCart={setCart}
            addresses={addresses}
            setAddresses={setAddresses}
            session={session}
            notify={notify}
            onClose={() => setCartOpen(false)}
          />
        ) : role === "Customer" && (
          <CustomerView
            orderView={orderView}
            setOrderView={setOrderView}
            onAddDish={addToCart}
            dishes={catalog}
            notify={notify}
            participants={participants}
            setParticipants={setParticipants}
          />
        )}
        {role === "Home Kitchen" && kitchenSetupNeeded && session && (
          <KitchenSetup
            session={session}
            notify={notify}
            onComplete={() => {
              setKitchenSetupNeeded(false);
              setKitchenOnline(false);
            }}
          />
        )}
        {role === "Home Kitchen" && !kitchenSetupNeeded && (
          <KitchenView
            session={session}
            online={kitchenOnline}
            setOnline={(online) => void updateKitchenOnline(online)}
            paused={paused}
            setPaused={(pausedState) => void updateKitchenPause(pausedState)}
            notify={notify}
          />
        )}
        {role === "Rider" && (
          <RiderView online={riderOnline} setOnline={(online) => void updateRiderOnline(online)} notify={notify} />
        )}
        {role === "Settings" && (
          <SettingsView
            session={session}
            notify={notify}
            onLogout={() => {
              window.sessionStorage.removeItem("sevora.accessToken");
              window.sessionStorage.removeItem("sevora.refreshToken");
              setSession(null);
              setAdminAccess(false);
              setShowWelcome(true);
            }}
          />
        )}
        {role === "Admin" && <AdminView notify={notify} />}
      </section>
      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}

function KitchenSetup({
  session,
  notify,
  onComplete,
}: {
  session: UserSession;
  notify: (message: string) => void;
  onComplete: () => void;
}) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [fssaiNumber, setFssaiNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function createProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const token = window.sessionStorage.getItem("sevora.accessToken");
      if (!session || !token) throw new Error("Sign in again before setting up your kitchen.");
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api"}/kitchens/profile`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ name, address, fssaiNumber: fssaiNumber || undefined }),
        },
      );
      const result = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Could not create your kitchen profile.");
      notify("Kitchen profile created. Add your menu before going online.");
      onComplete();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create your kitchen profile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel checkout-panel">
      <p className="eyebrow">Home kitchen setup</p>
      <h2>Tell customers about your kitchen</h2>
      <p className="settings-help">Your kitchen starts offline. It will not appear in customer search until you choose to go online.</p>
      <form className="form-grid" onSubmit={(event) => void createProfile(event)}>
        <label>Kitchen name<input required value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label>Kitchen address<input required value={address} onChange={(event) => setAddress(event.target.value)} /></label>
        <label>FSSAI number (optional)<input value={fssaiNumber} onChange={(event) => setFssaiNumber(event.target.value)} /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary" type="submit" disabled={busy}>{busy ? "Creating profile..." : "Create kitchen profile"}</button>
      </form>
    </section>
  );
}

function SettingsView({
  session,
  notify,
  onLogout,
}: {
  session: UserSession | null;
  notify: (message: string) => void;
  onLogout: () => void;
}) {
  const [roles, setRoles] = useState<UserRole[]>(["CUSTOMER"]);
  const [roleStatuses, setRoleStatuses] = useState<Record<UserRole, string>>({
    CUSTOMER: "ACTIVE",
    KITCHEN: "NOT_ADDED",
    RIDER: "NOT_ADDED",
  });
  const [language, setLanguage] = useState("English");
  const [notifications, setNotifications] = useState(true);
  const [reminders, setReminders] = useState(true);

  useEffect(() => {
    const activeRoles = session?.roles
      .filter((item) => item.status === "ACTIVE")
      .map((item) => item.role as UserRole);
    if (activeRoles?.length) setRoles(activeRoles);
    if (session?.roles.length) {
      setRoleStatuses((current) => ({
        ...current,
        ...Object.fromEntries(session.roles.map((item) => [item.role as UserRole, item.status])),
      }));
    }
  }, [session]);

  const addRole = async (role: "KITCHEN" | "RIDER") => {
    const token = window.sessionStorage.getItem("sevora.accessToken");
    if (!token) {
      notify("Sign in to request another role.");
      return;
    }
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api"}/roles/add`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ role }),
        },
      );
      const profile = (await response.json()) as UserSession & { message?: string };
      if (!response.ok) throw new Error(profile.message ?? "Could not request this role");
      setRoleStatuses((current) => ({ ...current, [role]: "PENDING" }));
      notify("Role request submitted for verification.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not request this role.");
    }
  };

  return (
    <div className="settings-layout">
      <section className="panel settings-profile">
        <div className="settings-avatar">{session?.displayName?.[0]?.toUpperCase() ?? "S"}</div>
        <div>
          <h2>{session?.displayName ?? "Your SEVORA account"}</h2>
          <p>{session?.phone ?? "Your phone number will appear after sign-in."}</p>
        </div>
      </section>

      <section className="panel">
        <div className="panel-title"><h2>Manage roles</h2><span className="status green">{roles.length} active</span></div>
        <p className="settings-help">One account for ordering, cooking, and delivery. Kitchen and rider roles require approval.</p>
        <div className="role-list">
          {(["CUSTOMER", "KITCHEN", "RIDER"] as UserRole[]).map((role) => {
            const active = roles.includes(role);
            const status = roleStatuses[role];
            return (
              <div className="role-setting" key={role}>
                <div>
                  <strong>{role === "CUSTOMER" ? "Customer" : role === "KITCHEN" ? "Home Kitchen" : "Delivery Partner"}</strong>
                  <span>{active ? "Active" : status === "PENDING" ? "Pending admin approval" : "Not added"}</span>
                </div>
                {!active && status !== "PENDING" && role !== "CUSTOMER" && (
                  <button className="secondary" onClick={() => void addRole(role)}>Add role</button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="panel">
        <h2>Preferences</h2>
        <label className="setting-select">App language
          <select value={language} onChange={(event) => setLanguage(event.target.value)}>
            <option>English</option><option>Hindi</option>
          </select>
        </label>
        <SettingToggle label="Order and delivery updates" value={notifications} onChange={setNotifications} />
        <SettingToggle label="Kitchen availability reminders" value={reminders} onChange={setReminders} />
        <button className="primary" onClick={() => notify("Your settings are saved on this device.")}>Save settings</button>
      </section>

      <section className="panel settings-security">
        <div><h2>Account & privacy</h2><p className="settings-help">Admin controls are available only to authorised SEVORA staff.</p></div>
        <button className="secondary" onClick={onLogout}>Sign out</button>
      </section>
    </div>
  );
}

function SettingToggle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="toggle-row">
      <strong>{label}</strong>
      <button
        className={value ? "toggle on" : "toggle"}
        role="switch"
        aria-checked={value}
        aria-label={label}
        onClick={() => onChange(!value)}
      >
        <span />
      </button>
    </div>
  );
}

function CartCheckout({
  cart,
  setCart,
  addresses,
  setAddresses,
  session,
  notify,
  onClose,
}: {
  cart: CartItem[];
  setCart: Dispatch<SetStateAction<CartItem[]>>;
  addresses: CustomerAddress[];
  setAddresses: Dispatch<SetStateAction<CustomerAddress[]>>;
  session: UserSession | null;
  notify: (message: string) => void;
  onClose: () => void;
}) {
  const [addressId, setAddressId] = useState(addresses[0]?.id ?? "");
  const [line1, setLine1] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [addingAddress, setAddingAddress] = useState(addresses.length === 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [completedOrder, setCompletedOrder] = useState<{ id: string; totalPaise: number } | null>(null);

  useEffect(() => {
    if (!addressId && addresses.length > 0) setAddressId(addresses[0].id);
    if (addresses.length > 0) setAddingAddress(false);
  }, [addresses, addressId]);

  async function saveAddress(): Promise<string> {
    const token = window.sessionStorage.getItem("sevora.accessToken");
    if (!token) throw new Error("Sign in to save a delivery address.");
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api"}/customers/addresses`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ line1, postalCode }),
      },
    );
    const result = (await response.json()) as CustomerAddress & { message?: string };
    if (!response.ok) throw new Error(result.message ?? "Could not save your address.");
    setAddresses((current) => [...current, result]);
    setAddressId(result.id);
    setAddingAddress(false);
    return result.id;
  }

  async function placeOrder() {
    setBusy(true);
    setError("");
    try {
      if (!session) throw new Error("Sign in to place a real order. Preview orders are not charged.");
      if (cart.length === 0) throw new Error("Add a meal to your cart first.");
      const token = window.sessionStorage.getItem("sevora.accessToken");
      if (!token) throw new Error("Your session expired. Sign in again.");
      const selectedAddress = addressId || (addingAddress ? await saveAddress() : "");
      if (!selectedAddress) throw new Error("Select or add a delivery address.");

      const orderResponse = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api"}/orders`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            kitchenId: cart[0].dish.kitchenId,
            addressId: selectedAddress,
            items: cart.map((item) => ({
              dishId: item.dish.id,
              quantity: item.quantity,
              customisations: {},
            })),
          }),
        },
      );
      const order = (await orderResponse.json()) as { id: string; totalPaise: number; message?: string };
      if (!orderResponse.ok) throw new Error(order.message ?? "Could not place your order.");

      const paymentResponse = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api"}/orders/${order.id}/test-payment`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({}),
        },
      );
      const paymentResult = (await paymentResponse.json()) as { message?: string };
      if (!paymentResponse.ok) throw new Error(paymentResult.message ?? "Test payment did not complete.");
      setCompletedOrder(order);
      setCart([]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not complete checkout.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel checkout-panel">
      <div className="panel-title">
        <div><p className="eyebrow">Customer checkout</p><h2>{completedOrder ? "Order confirmed" : "Your cart"}</h2></div>
        <button className="secondary" onClick={onClose}>Back to menu</button>
      </div>
      {completedOrder ? (
        <div className="checkout-success">
          <div className="success-mark">✓</div>
          <h3>Payment confirmed</h3>
          <p>Order {completedOrder.id} is waiting for kitchen confirmation.</p>
          <strong>Total Rs {(completedOrder.totalPaise / 100).toFixed(2)}</strong>
          <p className="settings-help">Payment is simulated in this test environment; no money was charged.</p>
        </div>
      ) : (
        <>
          {cart.length === 0 ? <p>Your cart is empty.</p> : (
            <div className="checkout-items">
              {cart.map((item) => (
                <div className="checkout-item" key={item.dish.id}>
                  <div><strong>{item.dish.name}</strong><span>{item.dish.kitchen} · Rs {item.dish.price} each</span></div>
                  <div className="quantity-control">
                    <button aria-label={`Remove one ${item.dish.name}`} onClick={() => setCart((current) => current.flatMap((entry) => {
                      if (entry.dish.id !== item.dish.id) return [entry];
                      return entry.quantity > 1 ? [{ ...entry, quantity: entry.quantity - 1 }] : [];
                    }))}>−</button>
                    <strong>{item.quantity}</strong>
                    <button aria-label={`Add one ${item.dish.name}`} onClick={() => setCart((current) => current.map((entry) =>
                      entry.dish.id === item.dish.id
                        ? { ...entry, quantity: Math.min(entry.quantity + 1, entry.dish.left) }
                        : entry
                    ))}>+</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {session && (
            <div className="address-section">
              <div className="panel-title"><h3>Delivery address</h3><button className="text-button" onClick={() => setAddingAddress(!addingAddress)}>{addingAddress ? "Choose saved" : "Add address"}</button></div>
              {addingAddress ? (
                <div className="form-grid address-form">
                  <label>Address<input value={line1} onChange={(event) => setLine1(event.target.value)} placeholder="House, street, locality" /></label>
                  <label>Postal code<input value={postalCode} onChange={(event) => setPostalCode(event.target.value)} inputMode="numeric" /></label>
                  <p className="settings-help">Delivery area: Srinagar Garhwal, Uttarakhand.</p>
                </div>
              ) : (
                <label className="setting-select">Saved address
                  <select value={addressId} onChange={(event) => setAddressId(event.target.value)}>
                    <option value="">Choose an address</option>
                    {addresses.map((address) => (
                      <option key={address.id} value={address.id}>{address.label ?? address.line1}, {address.city} {address.postalCode}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}

          {!session && <p className="test-otp">Interactive preview only: sign in with a configured API to create an order.</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary full" disabled={busy || cart.length === 0} onClick={() => void placeOrder()}>
            {busy ? "Placing order..." : "Confirm order and test payment"}
          </button>
        </>
      )}
    </section>
  );
}

function CustomerView({
  orderView,
  setOrderView,
  onAddDish,
  dishes,
  notify,
  participants,
  setParticipants,
}: {
  orderView: string;
  setOrderView: (value: string) => void;
  onAddDish: (dish: DishListing) => void;
  dishes: DishListing[];
  notify: (message: string) => void;
  participants: number;
  setParticipants: (value: number) => void;
}) {
  return (
    <>
      <nav className="section-tabs" aria-label="Order options">
        {[
          ["available", "Order What's Available", "Browse meals ready to order", "01"],
          ["scheduled", "Schedule an Order", "Choose a future delivery time", "02"],
          ["custom", "Create Your Own Meal", "Request a meal your way", "03"],
          ["group", "Group Order", "Invite others to order together", "04"],
        ].map(([id, label, description, number]) => (
          <button
            key={id}
            type="button"
            className={orderView === id ? "active" : ""}
            aria-pressed={orderView === id}
            aria-controls="customer-order-content"
            onClick={() => setOrderView(id)}
          >
            <span className="order-option-number">{number}</span>
            <span className="order-option-copy"><strong>{label}</strong><small>{description}</small></span>
            <span className="order-option-arrow" aria-hidden="true">→</span>
          </button>
        ))}
      </nav>

      <div id="customer-order-content">
      {orderView === "available" && (
        <div className="grid-three">
          {dishes.filter((dish) => !dish.ownKitchen && dish.left > 0).map((dish) => (
            <article className="dish-card" key={dish.name}>
              <div className={`dish-art art-${dish.image}`}><span>{dish.image}</span></div>
              <div className="dish-content">
                <div className="dish-heading">
                  <div><h3>{dish.name}</h3><p>{dish.kitchen}</p></div>
                  <strong>Rs {dish.price}</strong>
                </div>
                <div className="badges">
                  <span className={dish.mode === "Ready Now" ? "green" : "amber"}>{dish.mode}</span>
                  <span>{dish.left} left</span>
                  <span>{dish.prep}</span>
                </div>
                <button className="primary full" onClick={() => onAddDish(dish)}>
                  Add to cart
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {orderView === "scheduled" && (
        <div className="panel">
          <h2>Schedule a meal</h2>
          <div className="form-grid">
            <label>Kitchen<select defaultValue="Pahadi Maa"><option>Pahadi Maa</option><option>Mountain Kitchen</option></select></label>
            <label>Dish<select defaultValue="Dal Chawal"><option>Dal Chawal</option><option>Kafuli</option></select></label>
            <label>Date<input type="date" defaultValue="2026-12-25" /></label>
            <label>Time<input type="time" defaultValue="19:30" /></label>
            <label>Quantity<input type="number" min="1" defaultValue="1" /></label>
          </div>
          <div className="price-row"><span>Final price</span><strong>Rs 65</strong></div>
          <button className="primary" onClick={() => notify("Scheduled order confirmed")}>Confirm schedule</button>
        </div>
      )}

      {orderView === "custom" && (
        <div className="panel">
          <h2>Create your own meal</h2>
          <div className="choice-row">
            <button className="choice active">Adjust a dish</button>
            <button className="choice">Request a new dish</button>
          </div>
          <div className="form-grid">
            <label>Spice<select><option>Mild</option><option>Medium</option><option>Hot</option></select></label>
            <label>Sweetness<select><option>No preference</option><option>Low</option><option>Sweet</option></select></label>
            <label>Salt<select><option>Kitchen standard</option><option>Less</option><option>More</option></select></label>
            <label>Oil<select><option>Mustard oil</option><option>Refined oil</option><option>No preference</option></select></label>
          </div>
          <label className="wide">Instructions<textarea placeholder="Add any kitchen-supported instructions..." /></label>
          <button className="primary" onClick={() => notify("Customisation sent for price approval")}>Review final price</button>
        </div>
      )}

      {orderView === "group" && (
        <div className="panel">
          <h2>Group Order</h2>
          <p>How many people are ordering?</p>
          <div className="participant-control">
            <button onClick={() => setParticipants(Math.max(2, participants - 1))}>-</button>
            <strong>{participants}</strong>
            <button onClick={() => setParticipants(participants + 1)}>+</button>
          </div>
          <div className="group-summary">
            <span>{participants === 2 ? "DUO ORDER" : "GROUP ORDER"}</span>
            <strong>Rs {participants * 50}</strong>
          </div>
          <button className="primary" onClick={() => notify("Invitation link copied")}>Create & share invitation</button>
        </div>
      )}
      </div>
    </>
  );
}

function KitchenView({
  session,
  online,
  setOnline,
  paused,
  setPaused,
  notify,
}: {
  session: UserSession | null;
  online: boolean;
  setOnline: (value: boolean) => void;
  paused: boolean;
  setPaused: (value: boolean) => void;
  notify: (message: string) => void;
}) {
  type MenuDish = {
    id: string;
    name: string;
    basePricePaise: number;
    portionsLeft: number;
    preparationMode: string;
    prepTimeMinutes: number;
  };
  type KitchenOrder = {
    id: string;
    status: string;
    totalPaise: number;
    items: Array<{ quantity: number; dish: { name: string } }>;
  };
  const [menu, setMenu] = useState<MenuDish[]>([]);
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [todayEarnings, setTodayEarnings] = useState<number | null>(null);
  const [weekEarnings, setWeekEarnings] = useState<number | null>(null);
  const [showDishForm, setShowDishForm] = useState(false);
  const [dishName, setDishName] = useState("");
  const [dishPrice, setDishPrice] = useState("");
  const [portions, setPortions] = useState("5");
  const [prepMinutes, setPrepMinutes] = useState("45");
  const [busy, setBusy] = useState(false);

  async function loadKitchenData() {
    if (!session) {
      setMenu([{ id: "sample-ap", name: "Aloo Puri", basePricePaise: 6500, portionsLeft: 8, preparationMode: "READY_NOW", prepTimeMinutes: 25 }]);
      return;
    }
    const token = window.sessionStorage.getItem("sevora.accessToken");
    if (!token) return;
    const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";
    const headers = { Authorization: `Bearer ${token}` };
    const [profileResponse, ordersResponse, earningsResponse] = await Promise.all([
      fetch(`${api}/kitchens/me`, { headers }),
      fetch(`${api}/orders/kitchen`, { headers }),
      fetch(`${api}/kitchens/earnings/summary`, { headers }),
    ]);
    if (!profileResponse.ok || !ordersResponse.ok || !earningsResponse.ok) {
      throw new Error("Could not load your menu, orders, or earnings.");
    }
    const [profile, nextOrders, earnings] = await Promise.all([
      profileResponse.json() as Promise<{ dishes: MenuDish[] }>,
      ordersResponse.json() as Promise<KitchenOrder[]>,
      earningsResponse.json() as Promise<{ todayPaise: number; weekPaise: number }>,
    ]);
    setMenu(profile.dishes);
    setOrders(nextOrders);
    setTodayEarnings(earnings.todayPaise);
    setWeekEarnings(earnings.weekPaise);
  }

  useEffect(() => {
    void loadKitchenData().catch((error: unknown) =>
      notify(error instanceof Error ? error.message : "Could not load kitchen data."),
    );
  }, [session]);

  async function addDish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = window.sessionStorage.getItem("sevora.accessToken");
    if (!token) {
      notify("Sign in to add a menu item.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api"}/kitchens/dishes`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            name: dishName,
            basePricePaise: Math.round(Number(dishPrice) * 100),
            portionsLeft: Number(portions),
            preparationMode: "MADE_TO_ORDER",
            prepTimeMinutes: Number(prepMinutes),
            spiceOptions: ["MILD", "MEDIUM", "HOT"],
          }),
        },
      );
      const result = (await response.json()) as MenuDish & { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Could not add menu item.");
      setMenu((current) => [...current, result]);
      setDishName("");
      setDishPrice("");
      setShowDishForm(false);
      notify("Dish added to your menu.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not add menu item.");
    } finally {
      setBusy(false);
    }
  }

  async function respondToOrder(orderId: string, action: "accept" | "reject") {
    const token = window.sessionStorage.getItem("sevora.accessToken");
    if (!token) {
      notify("Sign in to manage kitchen orders.");
      return;
    }
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api"}/orders/${orderId}/${action}`,
        { method: "PATCH", headers: { Authorization: `Bearer ${token}` } },
      );
      const result = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? `Could not ${action} this order.`);
      await loadKitchenData();
      notify(`Order ${action}ed.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : `Could not ${action} this order.`);
    }
  }

  const pendingOrder = orders.find((order) => order.status === "PAYMENT_CONFIRMED" || order.status === "PLACED");

  return (
    <>
      <div className="metric-grid">
        <Metric label="Orders in queue" value={session ? String(orders.filter((order) => !["COMPLETED", "CANCELLED", "KITCHEN_REJECTED"].includes(order.status)).length) : "12"} />
        <Metric label="Menu items" value={session ? String(menu.length) : "38"} />
        <Metric label="Today's earnings" value={todayEarnings === null ? "Rs 1,248" : `Rs ${(todayEarnings / 100).toFixed(2)}`} />
        <Metric label="Weekly summary" value={weekEarnings === null ? "Rs 8,420" : `Rs ${(weekEarnings / 100).toFixed(2)}`} />
      </div>
      <div className="two-column">
        <section className="panel">
          <div className="panel-title"><h2>Kitchen status</h2><span className={online ? "status green" : "status"}>{online ? "Online" : "Offline"}</span></div>
          <div className="toggle-row"><div><strong>Accepting orders</strong><p>Allow new customers to order</p></div><button className={online ? "toggle on" : "toggle"} onClick={() => setOnline(!online)}><span /></button></div>
          <div className="toggle-row"><div><strong>Pause incoming orders</strong><p>Finish current preparation queue</p></div><button className={paused ? "toggle on" : "toggle"} onClick={() => setPaused(!paused)}><span /></button></div>
        </section>
        <section className="panel">
          <div className="panel-title"><h2>New order</h2><span className="status amber">{pendingOrder ? "Awaiting action" : "No pending orders"}</span></div>
          {pendingOrder ? (
            <>
              <div className="order-details"><strong>#{pendingOrder.id.slice(0, 8)}</strong><span>{pendingOrder.items.map((item) => `${item.quantity} x ${item.dish.name}`).join(", ")}</span><b>Rs {(pendingOrder.totalPaise / 100).toFixed(2)}</b></div>
              <div className="action-row">
                <button className="danger" onClick={() => void respondToOrder(pendingOrder.id, "reject")}>Reject</button>
                <button className="primary" onClick={() => void respondToOrder(pendingOrder.id, "accept")}>Accept</button>
              </div>
            </>
          ) : <p className="settings-help">{session ? "Paid customer orders will appear here." : "Sample order actions are shown in preview mode."}</p>}
        </section>
      </div>
      <section className="panel">
        <div className="panel-title"><h2>Today's menu</h2><button className="secondary" onClick={() => setShowDishForm(!showDishForm)}>Add dish</button></div>
        {showDishForm && <form className="form-grid" onSubmit={(event) => void addDish(event)}>
          <label>Dish name<input required value={dishName} onChange={(event) => setDishName(event.target.value)} /></label>
          <label>Price (Rs)<input required type="number" min="1" step="0.01" value={dishPrice} onChange={(event) => setDishPrice(event.target.value)} /></label>
          <label>Portions<input required type="number" min="0" value={portions} onChange={(event) => setPortions(event.target.value)} /></label>
          <label>Preparation (minutes)<input required type="number" min="1" value={prepMinutes} onChange={(event) => setPrepMinutes(event.target.value)} /></label>
          <button className="primary" type="submit" disabled={busy}>{busy ? "Adding..." : "Save dish"}</button>
        </form>}
        <div className="table">
          {menu.map((dish) => <div className="table-row" key={dish.id}><strong>{dish.name}</strong><span>{dish.preparationMode === "READY_NOW" ? "Ready Now" : "Made to Order"}</span><span>{dish.portionsLeft} portions</span><strong>Rs {(dish.basePricePaise / 100).toFixed(2)}</strong></div>)}
          {menu.length === 0 && <p className="settings-help">Your menu is empty. Add a dish to get started.</p>}
        </div>
      </section>
    </>
  );
}

function RiderView({
  online,
  setOnline,
  notify,
}: {
  online: boolean;
  setOnline: (value: boolean) => void;
  notify: (message: string) => void;
}) {
  return (
    <>
      <div className="rider-hero">
        <div><p className="eyebrow">Delivery status</p><h2>{online ? "You are available" : "You are offline"}</h2></div>
        <button className={online ? "toggle on" : "toggle"} onClick={() => setOnline(!online)}><span /></button>
      </div>
      <div className="metric-grid">
        <Metric label="Deliveries today" value="4" />
        <Metric label="Today's pay" value="Rs 80" />
        <Metric label="Weekly earnings" value="Rs 640" />
      </div>
      <section className="panel delivery-card">
        <div className="panel-title"><h2>Nearest delivery</h2><span className="status green">3.2 km</span></div>
        <div className="route"><div><strong>Garhwali Rasoi</strong><span>Pickup · 6.3 km away</span></div><b>→</b><div><strong>Customer address</strong><span>2 meals · OTP proof</span></div></div>
        <div className="action-row">
          <button className="danger" onClick={() => notify("Delivery rejected")}>Reject</button>
          <button className="primary" onClick={() => notify("Route to kitchen started")}>Accept delivery</button>
        </div>
      </section>
    </>
  );
}

function AdminView({ notify }: { notify: (message: string) => void }) {
  const [tab, setTab] = useState("overview");
  return (
    <>
      <div className="admin-tabs">
        {["overview", "Orders", "Kitchens", "Riders", "Settlements"].map((item) => (
          <button key={item} className={tab === item.toLowerCase() ? "active" : ""} onClick={() => setTab(item.toLowerCase())}>{item}</button>
        ))}
      </div>
      <div className="metric-grid">
        <Metric label="Live orders" value="18" />
        <Metric label="Active kitchens" value="24" />
        <Metric label="Online riders" value="9" />
        <Metric label="Today's GMV" value="Rs 12,480" />
      </div>
      <div className="two-column">
        <section className="panel">
          <div className="panel-title"><h2>Live orders</h2><button className="text-button" onClick={() => notify("Live map opened")}>Open dispatch map</button></div>
          {[["#SV-1042", "Preparing", "2 x Aloo Puri"], ["#SV-1041", "Rider assigned", "1 x Dal Chawal"]].map(([id, status, meal]) => (
            <div className="table-row" key={id}><strong>{id}</strong><span>{meal}</span><b>{status}</b></div>
          ))}
        </section>
        <section className="panel">
          <div className="panel-title"><h2>Pending approvals</h2><span className="status amber">3</span></div>
          {[["Pahadi Maa", "Kitchen"], ["Rohit Rider", "Rider"]].map(([name, type]) => (
            <div className="approval-row" key={name}><div><strong>{name}</strong><span>{type}</span></div><button className="secondary" onClick={() => notify(`${name} approved`)}>Approve</button></div>
          ))}
        </section>
      </div>
    </>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <article className="metric"><p>{label}</p><strong>{value}</strong></article>;
}
