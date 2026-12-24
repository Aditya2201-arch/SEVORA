"use client";

import { useEffect, useMemo, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import { WelcomeFlow } from "./welcome-flow";
import { authenticatedFetch } from "./api-client";
import { searchDishCatalog, type DishReference } from "./dish-catalog";
import { RiderView } from "./rider-view";

type Role = "Customer" | "Home Kitchen" | "Rider" | "Settings";
type UserRole = "CUSTOMER" | "KITCHEN" | "RIDER";

interface DishListing {
  id: string;
  kitchenId: string;
  name: string;
  dishType: "SAVOURY" | "SWEET";
  kitchen: string;
  price: number;
  left: number;
  mode: string;
  image: string;
  prep: string;
  ownKitchen: boolean;
  availableNow: boolean;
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
  latitude?: number | string | null;
  longitude?: number | string | null;
}

interface UserSession {
  id: string;
  phone: string;
  displayName: string | null;
  activeRole: "CUSTOMER" | "KITCHEN" | "RIDER" | "ADMIN" | "STAFF";
  roles: Array<{ role: string; status: string }>;
}

const sampleDishes: DishListing[] = [
  { id: "sample-ap", kitchenId: "sample-own-kitchen", name: "Aloo Puri", dishType: "SAVOURY", kitchen: "Garhwali Rasoi", price: 65, left: 8, mode: "Ready Now", image: "AP", prep: "25 min", ownKitchen: true, availableNow: false },
  { id: "sample-dc", kitchenId: "sample-pahadi", name: "Dal Chawal", dishType: "SAVOURY", kitchen: "Pahadi Maa", price: 65, left: 4, mode: "Made to Order", image: "DC", prep: "50 min", ownKitchen: false, availableNow: true },
  { id: "sample-ka", kitchenId: "sample-mountain", name: "Kafuli", dishType: "SAVOURY", kitchen: "Mountain Kitchen", price: 65, left: 6, mode: "Made to Order", image: "KA", prep: "45 min", ownKitchen: false, availableNow: true },
  { id: "sample-kheer", kitchenId: "sample-mountain", name: "Kheer", dishType: "SWEET", kitchen: "Mountain Kitchen", price: 55, left: 5, mode: "Made to Order", image: "KH", prep: "35 min", ownKitchen: false, availableNow: true },
];

interface CatalogDishResponse {
  id: string;
  kitchenId: string;
  name: string;
  dishType: "SAVOURY" | "SWEET";
  basePricePaise: number;
  portionsLeft: number;
  preparationMode: string;
  prepTimeMinutes: number;
  kitchen: {
    id: string;
    name: string;
    online?: boolean;
    paused?: boolean;
  };
}

interface CustomerLocation {
  latitude: number;
  longitude: number;
}

interface CustomerOrder {
  id: string;
  status: string;
  totalPaise: number;
  createdAt: string;
  scheduledAt: string | null;
  kitchen: { name: string };
  items: Array<{ quantity: number; unitPricePaise: number; dish: { name: string } }>;
  deliveryStatus: string | null;
  riderLocation: {
    latitude: number | string;
    longitude: number | string;
    accuracyM: number | string | null;
    recordedAt: string;
  } | null;
  deliveryPartner: { name: string; phone: string } | null;
}

function mapCatalogDish(dish: CatalogDishResponse): DishListing {
  return {
    id: dish.id,
    kitchenId: dish.kitchenId,
    name: dish.name,
    dishType: dish.dishType,
    kitchen: dish.kitchen.name,
    price: dish.basePricePaise / 100,
    left: dish.portionsLeft,
    mode: dish.preparationMode === "READY_NOW" ? "Ready Now" : "Made to Order",
    image: dish.name.slice(0, 2).toUpperCase(),
    prep: `${dish.prepTimeMinutes} min`,
    ownKitchen: false,
    availableNow: dish.kitchen.online !== false && dish.kitchen.paused !== true && dish.portionsLeft > 0,
  };
}

function parseManualLocation(latitude: string, longitude: string): CustomerLocation | null {
  if (!latitude.trim() && !longitude.trim()) return null;
  const parsedLatitude = Number(latitude);
  const parsedLongitude = Number(longitude);
  if (
    !latitude.trim()
    || !longitude.trim()
    || !Number.isFinite(parsedLatitude)
    || !Number.isFinite(parsedLongitude)
    || parsedLatitude < -90
    || parsedLatitude > 90
    || parsedLongitude < -180
    || parsedLongitude > 180
  ) {
    throw new Error("Enter a valid latitude and longitude for the delivery pin.");
  }
  return { latitude: parsedLatitude, longitude: parsedLongitude };
}

function getCurrentDeviceLocation(): Promise<CustomerLocation> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Location is unavailable in this browser. Enter coordinates manually."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      }),
      (error) => reject(new Error(error.message || "Could not read the device location. Enter coordinates manually.")),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  });
}

function addressLocation(address: CustomerAddress | undefined): CustomerLocation | null {
  if (address?.latitude === null || address?.latitude === undefined
    || address.longitude === null || address.longitude === undefined) return null;
  const latitude = Number(address.latitude);
  const longitude = Number(address.longitude);
  if (
    !Number.isFinite(latitude)
    || !Number.isFinite(longitude)
    || latitude < -90
    || latitude > 90
    || longitude < -180
    || longitude > 180
  ) return null;
  return { latitude, longitude };
}

async function searchCatalogDishes(query: string, signal: AbortSignal): Promise<DishListing[]> {
  const response = await authenticatedFetch(
    `/catalog/search?q=${encodeURIComponent(query)}`,
    { signal },
  );
  const result = (await response.json()) as CatalogDishResponse[] | { message?: string };
  if (!response.ok) {
    const message = !Array.isArray(result) && typeof result.message === "string"
      ? result.message
      : "Could not search dishes.";
    throw new Error(message);
  }
  if (!Array.isArray(result)) throw new Error("Dish search returned an invalid response.");
  return result.map(mapCatalogDish);
}

export default function Home() {
  const [role, setRole] = useState<Role>("Customer");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [orderView, setOrderView] = useState("available");
  const [riderOnline, setRiderOnline] = useState(false);
  const [kitchenOnline, setKitchenOnline] = useState(false);
  const [kitchenName, setKitchenName] = useState("");
  const [paused, setPaused] = useState(false);
  const [kitchenSetupNeeded, setKitchenSetupNeeded] = useState(false);
  const [participants, setParticipants] = useState(2);
  const [session, setSession] = useState<UserSession | null>(null);
  const [showWelcome, setShowWelcome] = useState(false);
  const [bootstrapped, setBootstrapped] = useState(false);
  const [catalog, setCatalog] = useState<DishListing[]>(sampleDishes);
  const [catalogLoadedForSession, setCatalogLoadedForSession] = useState(false);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [customerLocation, setCustomerLocation] = useState<CustomerLocation | null>(null);
  const [locationMessage, setLocationMessage] = useState("");
  const locationRequestStarted = useRef(false);

  const cartCount = cart.reduce((total, item) => total + item.quantity, 0);

  useEffect(() => {
    const token = window.sessionStorage.getItem("sevora.accessToken");
    const refreshToken = window.sessionStorage.getItem("sevora.refreshToken");
    if (!token && !refreshToken) {
      setShowWelcome(window.localStorage.getItem("sevora.previewMode") !== "true");
      setBootstrapped(true);
      return;
    }
    authenticatedFetch("/roles/me")
      .then(async (response) => {
        if (!response.ok) throw new Error("Session verification failed. Sign in again.");
        return (await response.json()) as UserSession;
      })
      .then(async (user) => {
        setSession(user);
        setRole(
          user.activeRole === "KITCHEN"
            ? "Home Kitchen"
            : user.activeRole === "RIDER"
              ? "Rider"
              : user.activeRole === "ADMIN" || user.activeRole === "STAFF"
                ? "Settings"
                : "Customer",
        );
      })
      .catch(() => {
        setShowWelcome(true);
      })
      .finally(() => {
        setBootstrapped(true);
      });
  }, []);

  useEffect(() => {
    if (!bootstrapped || showWelcome || role !== "Customer" || locationRequestStarted.current) return;
    locationRequestStarted.current = true;
    if (!navigator.geolocation) {
      setLocationMessage("Location is unavailable in this browser. You can still enter a delivery address.");
      return;
    }

    setLocationMessage("Requesting location to help with delivery details…");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCustomerLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setLocationMessage("Location found. We’ll include it with new delivery addresses.");
      },
      () => setLocationMessage("Location wasn’t available. You can still enter a delivery address."),
      { enableHighAccuracy: false, maximumAge: 60000, timeout: 12000 },
    );
  }, [bootstrapped, role, showWelcome]);

  useEffect(() => {
    if (session?.activeRole !== "KITCHEN") {
      setKitchenName("");
      return;
    }
    setKitchenName("");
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
        return (await response.json()) as { name: string; online: boolean; paused: boolean };
      })
      .then((kitchen) => {
        if (kitchen) {
          setKitchenName(kitchen.name);
          setKitchenOnline(kitchen.online);
          setPaused(kitchen.paused);
        }
      })
      .catch((error: unknown) => notify(error instanceof Error ? error.message : "Could not load kitchen availability."));
  }, [session]);

  useEffect(() => {
    if (session?.activeRole !== "CUSTOMER") {
      setCatalogLoadedForSession(false);
      return;
    }
    const token = window.sessionStorage.getItem("sevora.accessToken");
    if (!token) return;

    setCatalogLoadedForSession(false);
    let active = true;
    let catalogErrorShown = false;
    const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";
    const loadCatalog = async () => {
      const response = await fetch(`${api}/catalog/dishes`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error("Could not refresh currently available dishes.");
      const result = await response.json() as CatalogDishResponse[];
      if (active) {
        setCatalog(result.map(mapCatalogDish));
        setCatalogLoadedForSession(true);
      }
      catalogErrorShown = false;
    };
    const refreshCatalog = () => {
      void loadCatalog().catch((error: unknown) => {
        if (active && !catalogErrorShown) {
          notify(error instanceof Error ? error.message : "Could not refresh currently available dishes.");
          catalogErrorShown = true;
        }
      });
    };
    const loadAddresses = async () => {
      const response = await fetch(`${api}/customers/addresses`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error("Could not load your delivery addresses.");
      const result = await response.json() as CustomerAddress[];
      if (active) setAddresses(result);
    };

    refreshCatalog();
    void loadAddresses().catch((error: unknown) =>
      notify(error instanceof Error ? error.message : "Could not load your delivery addresses."),
    );
    const interval = window.setInterval(refreshCatalog, 15000);
    window.addEventListener("focus", refreshCatalog);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshCatalog);
    };
  }, [session]);

  useEffect(() => {
    if (!session || session.activeRole !== "CUSTOMER" || !catalogLoadedForSession || cart.length === 0) return;

    const reconciled: CartItem[] = [];
    const unavailable: string[] = [];
    for (const item of cart) {
      const byId = catalog.find((dish) => dish.id === item.dish.id && dish.left > 0);
      const match = byId ?? catalog.find((dish) =>
        dish.name.trim().toLocaleLowerCase() === item.dish.name.trim().toLocaleLowerCase()
        && dish.left > 0
        && (reconciled.length === 0 || dish.kitchenId === reconciled[0].dish.kitchenId),
      );
      if (!match) {
        unavailable.push(item.dish.name);
        continue;
      }
      reconciled.push({
        dish: match,
        quantity: Math.min(item.quantity, match.left),
      });
    }

    const changed = reconciled.length !== cart.length || reconciled.some((item, index) =>
      item.dish.id !== cart[index]?.dish.id || item.quantity !== cart[index]?.quantity,
    );
    if (changed) setCart(reconciled);
    if (unavailable.length > 0) {
      notify(`${[...new Set(unavailable)].join(", ")} ${unavailable.length === 1 ? "is" : "are"} not available from an online kitchen and ${unavailable.length === 1 ? "was" : "were"} removed from your cart.`);
    }
  }, [cart, catalog, catalogLoadedForSession, session]);
  const today = useMemo(
    () => new Intl.DateTimeFormat("en-IN", { weekday: "long", month: "short", day: "numeric" }).format(new Date()),
    [],
  );

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }

  function addToCart(dish: DishListing) {
    const quantity = (cart.find((item) => item.dish.id === dish.id)?.quantity ?? 0) + 1;
    if (!setDishQuantity(dish, quantity)) return;
    notify(`${dish.name} added to cart`);
  }

  function setDishQuantity(dish: DishListing, quantity: number): boolean {
    const existingKitchen = cart[0]?.dish.kitchenId;
    if (quantity > 0 && existingKitchen && existingKitchen !== dish.kitchenId) {
      notify("Please place one kitchen's meals per order.");
      return false;
    }
    const nextQuantity = Math.min(Math.max(0, quantity), dish.left);
    setCart((current) => {
      if (nextQuantity === 0) return current.filter((item) => item.dish.id !== dish.id);
      const existing = current.some((item) => item.dish.id === dish.id);
      return existing
        ? current.map((item) => item.dish.id === dish.id ? { ...item, dish, quantity: nextQuantity } : item)
        : [...current, { dish, quantity: nextQuantity }];
    });
    return true;
  }

  async function changeRole(nextRole: Role) {
    if ((nextRole === "Customer" || nextRole === "Home Kitchen") && riderOnline && session?.activeRole === "RIDER") {
      const wentOffline = await updateRiderOnline(false);
      if (!wentOffline) return;
      notify("Your rider status is now offline.");
    }

    const roleTypes: Partial<Record<Role, string>> = {
      Customer: "CUSTOMER",
      "Home Kitchen": "KITCHEN",
      Rider: "RIDER",
    };
    const roleType = roleTypes[nextRole];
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

    if (nextRole === "Customer" && kitchenOnline) {
      setKitchenOnline(false);
      notify("Your kitchen is now offline while you’re in Customer mode.");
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

  async function updateRiderOnline(online: boolean): Promise<boolean> {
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
        return false;
      }
    }
    setRiderOnline(online);
    return true;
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
  ];

  if (!bootstrapped) {
    return (
      <main className="welcome-loading" aria-label="Loading SEVORA">
        <div className="splash-brand">
          <div className="brand-mark" aria-hidden="true">S</div>
          <strong>SEVORA</strong>
          <small>Ab ghar ki yaad nahi, ghar ka khaana.</small>
        </div>
      </main>
    );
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
          setRole(
            profile.activeRole === "KITCHEN"
              ? "Home Kitchen"
              : profile.activeRole === "RIDER"
                ? "Rider"
                : profile.activeRole === "ADMIN" || profile.activeRole === "STAFF"
                  ? "Settings"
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
          <div className="avatar">{session?.displayName?.[0]?.toUpperCase() ?? "S"}</div>
          <div>
            <strong>{session?.displayName ?? (session ? "Add your name" : "Guest")}</strong>
            <small>{session?.phone ?? "Sign in to sync your account"}</small>
          </div>
        </div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">{today}</p>
            <div className="topbar-brand">
              <span className="brand-mark topbar-brand-mark" aria-hidden="true">S</span>
              <h1>SEVORA</h1>
            </div>
            <p className="topbar-context">
              {role === "Customer" ? "Customer" : role === "Home Kitchen" ? kitchenName || "Home Kitchen workspace" : `${role} workspace`}
            </p>
          </div>
          <div className="top-actions">
            {!session && (
              <button className="secondary" onClick={() => setShowWelcome(true)}>Sign in</button>
            )}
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
            customerLocation={customerLocation}
            notify={notify}
            onClose={() => setCartOpen(false)}
            onSignIn={() => setShowWelcome(true)}
          />
        ) : role === "Customer" && (
          <CustomerView
            orderView={orderView}
            setOrderView={setOrderView}
            session={session}
            onAddDish={addToCart}
            cart={cart}
            onSetDishQuantity={setDishQuantity}
            dishes={catalog}
            addresses={addresses}
            setAddresses={setAddresses}
            notify={notify}
            participants={participants}
            setParticipants={setParticipants}
            customerLocation={customerLocation}
            locationMessage={locationMessage}
            onSignIn={() => setShowWelcome(true)}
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
            onKitchenNameChange={setKitchenName}
            notify={notify}
          />
        )}
        {role === "Rider" && (
          <RiderView
            session={session}
            online={riderOnline}
            setOnline={(online) => void updateRiderOnline(online)}
            setOnlineFromApi={setRiderOnline}
          />
        )}
        {role === "Settings" && (
          <SettingsView
            session={session}
            onProfileChange={(displayName) => setSession((current) => current ? { ...current, displayName } : current)}
            notify={notify}
            onLogout={() => {
              window.sessionStorage.removeItem("sevora.accessToken");
              window.sessionStorage.removeItem("sevora.refreshToken");
              setSession(null);
              setShowWelcome(true);
            }}
          />
        )}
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
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [locationBusy, setLocationBusy] = useState(false);
  const [locationMessage, setLocationMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function captureLocation() {
    setLocationBusy(true);
    setLocationMessage("");
    try {
      const location = await getCurrentDeviceLocation();
      setLatitude(String(location.latitude));
      setLongitude(String(location.longitude));
      setLocationMessage("Kitchen pin captured.");
    } catch (cause) {
      setLocationMessage(cause instanceof Error ? cause.message : "Could not read the device location.");
    } finally {
      setLocationBusy(false);
    }
  }

  async function createProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (!session) throw new Error("Sign in again before setting up your kitchen.");
      const location = parseManualLocation(latitude, longitude);
      if (!location) throw new Error("Capture your kitchen location or enter coordinates manually.");
      const response = await authenticatedFetch(
        "/kitchens/profile",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name,
            address,
            fssaiNumber: fssaiNumber || undefined,
            ...location,
          }),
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
        <div className="location-entry">
          <button className="secondary" type="button" disabled={locationBusy} onClick={() => void captureLocation()}>
            {locationBusy ? "Getting location..." : "Use current kitchen location"}
          </button>
          <label>Latitude<input required type="number" step="any" min="-90" max="90" value={latitude} onChange={(event) => setLatitude(event.target.value)} /></label>
          <label>Longitude<input required type="number" step="any" min="-180" max="180" value={longitude} onChange={(event) => setLongitude(event.target.value)} /></label>
          {locationMessage && <p className="settings-help" role="status">{locationMessage}</p>}
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="primary" type="submit" disabled={busy}>{busy ? "Creating profile..." : "Create kitchen profile"}</button>
      </form>
    </section>
  );
}

function SettingsView({
  session,
  onProfileChange,
  notify,
  onLogout,
}: {
  session: UserSession | null;
  onProfileChange: (displayName: string) => void;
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
  const [nameDraft, setNameDraft] = useState(session?.displayName ?? "");
  const [savingName, setSavingName] = useState(false);
  const canOpenBackoffice = session?.roles.some(
    (item) => (item.role === "ADMIN" || item.role === "STAFF") && item.status === "ACTIVE",
  ) ?? false;

  useEffect(() => {
    setNameDraft(session?.displayName ?? "");
  }, [session?.displayName]);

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

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = window.sessionStorage.getItem("sevora.accessToken");
    const displayName = nameDraft.trim();
    if (!token || !session) {
      notify("Sign in to save your name.");
      return;
    }
    if (displayName.length < 2 || displayName.length > 80) {
      notify("Your name must be between 2 and 80 characters.");
      return;
    }
    setSavingName(true);
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api"}/roles/profile`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ displayName }),
        },
      );
      const profile = (await response.json()) as { displayName: string; message?: string };
      if (!response.ok) throw new Error(profile.message ?? "Could not save your name.");
      onProfileChange(profile.displayName);
      notify("Your name has been saved.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not save your name.");
    } finally {
      setSavingName(false);
    }
  }

  return (
    <div className="settings-layout">
      <section className="panel settings-profile">
        <div className="settings-avatar">{session?.displayName?.[0]?.toUpperCase() ?? "S"}</div>
        <div>
          {session?.displayName ? (
            <h2>{session.displayName}</h2>
          ) : session ? (
            <>
              <h2>Add your name</h2>
              <p>Tell us what to call you.</p>
              <form className="name-profile-form" onSubmit={(event) => void saveName(event)}>
                <label className="setting-select">Your name
                  <input
                    autoComplete="name"
                    minLength={2}
                    maxLength={80}
                    required
                    value={nameDraft}
                    onChange={(event) => setNameDraft(event.target.value)}
                  />
                </label>
                <button className="primary" type="submit" disabled={savingName || nameDraft.trim().length < 2}>
                  {savingName ? "Saving..." : "Save name"}
                </button>
              </form>
            </>
          ) : (
            <h2>Guest</h2>
          )}
          {session?.phone && <p>{session.phone}</p>}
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
      {canOpenBackoffice && (
        <section className="panel">
          <div className="panel-title"><div><h2>Company workspace</h2><p className="settings-help">Restricted company tools live in the separate internal app.</p></div>
            <a className="secondary backoffice-link" href={process.env.NEXT_PUBLIC_BACKOFFICE_URL ?? "http://localhost:3002"}>Open backoffice</a>
          </div>
        </section>
      )}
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
  customerLocation,
  notify,
  onClose,
  onSignIn,
}: {
  cart: CartItem[];
  setCart: Dispatch<SetStateAction<CartItem[]>>;
  addresses: CustomerAddress[];
  setAddresses: Dispatch<SetStateAction<CustomerAddress[]>>;
  session: UserSession | null;
  customerLocation: CustomerLocation | null;
  notify: (message: string) => void;
  onClose: () => void;
  onSignIn: () => void;
}) {
  const [addressId, setAddressId] = useState(addresses[0]?.id ?? "");
  const [line1, setLine1] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [deliveryLatitude, setDeliveryLatitude] = useState("");
  const [deliveryLongitude, setDeliveryLongitude] = useState("");
  const [addingAddress, setAddingAddress] = useState(addresses.length === 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [completedOrder, setCompletedOrder] = useState<{
    id: string;
    totalPaise: number;
    foodPaise: number;
    deliveryPaise: number;
    platformFeePaise: number;
    processingPaise: number;
    deliveryOtp: string;
    items: Array<{ name: string; quantity: number; lineTotalPaise: number }>;
  } | null>(null);
  const [tracking, setTracking] = useState<{
    status: string;
    deliveryStatus: string | null;
    deliveryPartner: { name: string; phone: string } | null;
    riderLocation: {
      latitude: number | string;
      longitude: number | string;
      accuracyM: number | string | null;
      recordedAt: string;
    } | null;
  } | null>(null);
  const [trackingError, setTrackingError] = useState("");

  useEffect(() => {
    if (!addressId && addresses.length > 0) setAddressId(addresses[0].id);
    if (addresses.length > 0) setAddingAddress(false);
  }, [addresses, addressId]);

  useEffect(() => {
    if (!completedOrder || !session) return;
    let active = true;
    let interval: number | undefined;
    const loadTracking = async () => {
      const response = await authenticatedFetch(`/orders/${completedOrder.id}/tracking`);
      const result = await response.json() as typeof tracking & { message?: string };
      if (!response.ok) throw new Error(result?.message ?? "Could not load delivery tracking.");
      if (!active) return;
      setTracking(result);
      setTrackingError("");
      if (result.status === "DELIVERED" && interval !== undefined) {
        window.clearInterval(interval);
      }
    };
    void loadTracking().catch((cause: unknown) => {
      if (active) setTrackingError(cause instanceof Error ? cause.message : "Could not load delivery tracking.");
    });
    interval = window.setInterval(() => {
      void loadTracking().catch((cause: unknown) => {
        if (active) setTrackingError(cause instanceof Error ? cause.message : "Could not refresh delivery tracking.");
      });
    }, 10000);
    return () => {
      active = false;
      if (interval !== undefined) window.clearInterval(interval);
    };
  }, [completedOrder?.id, session]);

  async function saveAddress(): Promise<string> {
    const manualLocation = parseManualLocation(deliveryLatitude, deliveryLongitude);
    const location = manualLocation ?? customerLocation;
    if (!location) throw new Error("Allow location access or enter the delivery pin coordinates.");
    const response = await authenticatedFetch(
      "/customers/addresses",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          line1,
          postalCode,
          latitude: location.latitude,
          longitude: location.longitude,
        }),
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
      const selectedAddress = addressId || (addingAddress ? await saveAddress() : "");
      if (!selectedAddress) throw new Error("Select or add a delivery address.");
      const selectedAddressRecord = addresses.find((address) => address.id === selectedAddress);
      const deliveryPin = addressLocation(selectedAddressRecord)
        ?? parseManualLocation(deliveryLatitude, deliveryLongitude)
        ?? customerLocation;
      if (!deliveryPin) {
        throw new Error("This saved address has no delivery pin. Add the address again with GPS or manual coordinates.");
      }

      const orderResponse = await authenticatedFetch(
        "/orders",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            kitchenId: cart[0].dish.kitchenId,
            addressId: selectedAddress,
            deliveryLocation: deliveryPin,
            items: cart.map((item) => ({
              dishId: item.dish.id,
              quantity: item.quantity,
              customisations: {},
            })),
          }),
        },
      );
      const order = (await orderResponse.json()) as {
        id: string;
        totalPaise: number;
        foodPaise: number;
        deliveryPaise: number;
        platformFeePaise: number;
        processingPaise: number;
        message?: string;
      };
      if (!orderResponse.ok) throw new Error(order.message ?? "Could not place your order.");

      const paymentResponse = await authenticatedFetch(
        `/orders/${order.id}/test-payment`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({}),
        },
      );
      const paymentResult = (await paymentResponse.json()) as { message?: string; deliveryOtp?: string };
      if (!paymentResponse.ok) throw new Error(paymentResult.message ?? "Test payment did not complete.");
      if (!paymentResult.deliveryOtp) throw new Error("Payment succeeded but the delivery code was not returned.");
      setCompletedOrder({
        ...order,
        deliveryOtp: paymentResult.deliveryOtp,
        items: cart.map((item) => ({
          name: item.dish.name,
          quantity: item.quantity,
          lineTotalPaise: Math.round(item.dish.price * 100) * item.quantity,
        })),
      });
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
          <p>Order {completedOrder.id} {tracking
            ? `status: ${tracking.status.replace(/_/g, " ").toLowerCase()}.`
            : "is waiting for kitchen confirmation."}</p>
          {tracking?.deliveryStatus && tracking.deliveryStatus !== "UNASSIGNED" && (
            <p>Delivery status: <strong>{tracking.deliveryStatus.replace(/_/g, " ").toLowerCase()}</strong></p>
          )}
          {tracking?.riderLocation && (
            <div className="rider-location">
              <strong>{Number(tracking.riderLocation.latitude).toFixed(5)}, {Number(tracking.riderLocation.longitude).toFixed(5)}</strong>
              <a
                className="text-button"
                href={`https://www.openstreetmap.org/?mlat=${Number(tracking.riderLocation.latitude)}&mlon=${Number(tracking.riderLocation.longitude)}#map=16/${Number(tracking.riderLocation.latitude)}/${Number(tracking.riderLocation.longitude)}`}
                target="_blank"
                rel="noreferrer"
              >
                View rider location
              </a>
              <time className="settings-help">Updated {new Date(tracking.riderLocation.recordedAt).toLocaleTimeString()}</time>
            </div>
          )}
          {tracking?.deliveryPartner && (
            <p className="delivery-partner-contact">
              Delivery partner: <strong>{tracking.deliveryPartner.name}</strong>{" "}
              <a href={`tel:${tracking.deliveryPartner.phone}`}>{tracking.deliveryPartner.phone}</a>
            </p>
          )}
          {trackingError && <p className="form-error" role="alert">{trackingError}</p>}
          <div className="payment-breakdown" aria-label="Payment breakdown">
            {completedOrder.items.map((item) => (
              <div key={item.name}>
                <span>{item.name} × {item.quantity}</span>
                <strong>Rs {(item.lineTotalPaise / 100).toFixed(2)}</strong>
              </div>
            ))}
            <div><span>Food subtotal</span><strong>Rs {(completedOrder.foodPaise / 100).toFixed(2)}</strong></div>
            <div><span>Delivery fee</span><strong>Rs {(completedOrder.deliveryPaise / 100).toFixed(2)}</strong></div>
            <div><span>Platform fee</span><strong>Rs {(completedOrder.platformFeePaise / 100).toFixed(2)}</strong></div>
            <div><span>Payment fee</span><strong>Rs {(completedOrder.processingPaise / 100).toFixed(2)}</strong></div>
            <div className="payment-total"><span>Total</span><strong>Rs {(completedOrder.totalPaise / 100).toFixed(2)}</strong></div>
          </div>
          <p>Delivery verification code: <strong>{completedOrder.deliveryOtp}</strong>. Share it with the rider only when your order arrives.</p>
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
                    <button aria-label={`Add one ${item.dish.name}`} disabled={item.quantity >= item.dish.left} onClick={() => setCart((current) => current.map((entry) =>
                      entry.dish.id === item.dish.id
                        ? { ...entry, quantity: Math.min(entry.quantity + 1, entry.dish.left) }
                        : entry
                    ))}>+</button>
                  </div>
                  <small className="portion-remaining">{Math.max(0, item.dish.left - item.quantity)} portions left</small>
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
                  {!customerLocation && (
                    <>
                      <p className="settings-help">Phone location is unavailable here. Enter the delivery pin to calculate the radius fee.</p>
                      <label>Latitude<input required type="number" step="any" min="-90" max="90" value={deliveryLatitude} onChange={(event) => setDeliveryLatitude(event.target.value)} /></label>
                      <label>Longitude<input required type="number" step="any" min="-180" max="180" value={deliveryLongitude} onChange={(event) => setDeliveryLongitude(event.target.value)} /></label>
                    </>
                  )}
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
              {!addingAddress && !addressLocation(addresses.find((address) => address.id === addressId)) && (
                <p className="settings-help">
                    This saved address has no pin. The current phone location will be used if available; otherwise add the address again with coordinates.
                </p>
              )}
            </div>
          )}

          {!session && (
            <div className="test-otp">
              Preview cart: sign in with the configured API to place this order.
              <button className="text-button" type="button" onClick={onSignIn}>Sign in to checkout</button>
            </div>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary full" disabled={busy || cart.length === 0 || !session} onClick={() => void placeOrder()}>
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
  session,
  onAddDish,
  cart,
  onSetDishQuantity,
  dishes,
  addresses,
  setAddresses,
  notify,
  participants,
  setParticipants,
  customerLocation,
  locationMessage,
  onSignIn,
}: {
  orderView: string;
  setOrderView: (value: string) => void;
  session: UserSession | null;
  onAddDish: (dish: DishListing) => void;
  cart: CartItem[];
  onSetDishQuantity: (dish: DishListing, quantity: number) => boolean;
  dishes: DishListing[];
  addresses: CustomerAddress[];
  setAddresses: Dispatch<SetStateAction<CustomerAddress[]>>;
  notify: (message: string) => void;
  participants: number;
  setParticipants: (value: number) => void;
  customerLocation: CustomerLocation | null;
  locationMessage: string;
  onSignIn: () => void;
}) {
  const availableDishes = useMemo(
    () => dishes.filter((dish) => !dish.ownKitchen && dish.left > 0),
    [dishes],
  );
  const availableKitchens = useMemo(
    () => [...new Map(availableDishes.map((dish) => [dish.kitchenId, dish.kitchen])).entries()],
    [availableDishes],
  );
  const [scheduleDishId, setScheduleDishId] = useState("");
  const [scheduleQuery, setScheduleQuery] = useState("");
  const [scheduleSearchResults, setScheduleSearchResults] = useState<DishListing[]>([]);
  const [scheduleSearchError, setScheduleSearchError] = useState("");
  const [groupKitchenId, setGroupKitchenId] = useState(availableKitchens[0]?.[0] ?? "");
  const [selectedAddressId, setSelectedAddressId] = useState(addresses[0]?.id ?? "");
  const [showAddressForm, setShowAddressForm] = useState(addresses.length === 0);
  const [addressLine, setAddressLine] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [deliveryLatitude, setDeliveryLatitude] = useState("");
  const [deliveryLongitude, setDeliveryLongitude] = useState("");
  const [scheduleDate, setScheduleDate] = useState(
    () => new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  );
  const [scheduleTime, setScheduleTime] = useState("19:30");
  const [scheduleQuantity, setScheduleQuantity] = useState(1);
  const [customQuery, setCustomQuery] = useState("");
  const [customDishId, setCustomDishId] = useState("");
  const [customSearchResults, setCustomSearchResults] = useState<DishListing[]>([]);
  const [customSearchError, setCustomSearchError] = useState("");
  const [customDishType, setCustomDishType] = useState<"SAVOURY" | "SWEET">("SAVOURY");
  const [customReferenceDish, setCustomReferenceDish] = useState<DishReference | null>(null);
  const [customQuantity, setCustomQuantity] = useState(1);
  const [spice, setSpice] = useState("MEDIUM");
  const [sweetness, setSweetness] = useState("MEDIUM");
  const [salt, setSalt] = useState("STANDARD");
  const [oil, setOil] = useState("NO_PREFERENCE");
  const [dietaryPreference, setDietaryPreference] = useState("NO_PREFERENCE");
  const [allergies, setAllergies] = useState("");
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [groupInvitation, setGroupInvitation] = useState("");
  const [myOrders, setMyOrders] = useState<CustomerOrder[]>([]);
  const [myOrdersLoading, setMyOrdersLoading] = useState(false);
  const [myOrdersError, setMyOrdersError] = useState("");
  const [deliveryCodes, setDeliveryCodes] = useState<Record<string, string>>({});
  const [loadingDeliveryCode, setLoadingDeliveryCode] = useState("");

  const scheduleDish = [...availableDishes, ...scheduleSearchResults].find((dish) => dish.id === scheduleDishId);
  const customDish = [...availableDishes, ...customSearchResults].find((dish) => dish.id === customDishId);
  const customIsSweet = customDish
    ? customDish.dishType === "SWEET"
    : customReferenceDish
      ? customReferenceDish.dishType === "SWEET"
      : customDishType === "SWEET";
  const searchResults = customDishId ? [] : customSearchResults;
  const scheduleCatalogSuggestions = searchDishCatalog(scheduleQuery, 8)
    .filter((entry) => !scheduleSearchResults.some((dish) => dish.name.toLowerCase() === entry.name.toLowerCase()));
  const customCatalogSuggestions = customDishId || customReferenceDish
    ? []
    : searchDishCatalog(customQuery, 8)
      .filter((entry) => !customSearchResults.some((dish) => dish.name.toLowerCase() === entry.name.toLowerCase()));
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  useEffect(() => {
    const query = scheduleQuery.trim();
    if (query.length < 2) {
      setScheduleSearchResults([]);
      setScheduleSearchError("");
      return;
    }
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => {
      const request = session
        ? searchCatalogDishes(query, controller.signal)
        : Promise.resolve(dishes.filter((dish) => !dish.ownKitchen && dish.name.toLowerCase().includes(query.toLowerCase())));
      void request
        .then((results) => {
          if (active) {
            setScheduleSearchResults(results);
            setScheduleSearchError("");
          }
        })
        .catch((error: unknown) => {
          if (active && !(error instanceof DOMException && error.name === "AbortError")) {
            setScheduleSearchResults([]);
            setScheduleSearchError(error instanceof Error ? error.message : "Could not search dishes.");
          }
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [dishes, scheduleQuery, session]);

  useEffect(() => {
    const query = customQuery.trim();
    if (query.length < 2) {
      setCustomSearchResults([]);
      setCustomSearchError("");
      return;
    }
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => {
      const request = session
        ? searchCatalogDishes(query, controller.signal)
        : Promise.resolve(dishes.filter((dish) => !dish.ownKitchen && dish.name.toLowerCase().includes(query.toLowerCase())));
      void request
        .then((results) => {
          if (active) {
            setCustomSearchResults(results);
            setCustomSearchError("");
          }
        })
        .catch((error: unknown) => {
          if (active && !(error instanceof DOMException && error.name === "AbortError")) {
            setCustomSearchResults([]);
            setCustomSearchError(error instanceof Error ? error.message : "Could not search dishes.");
          }
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [customQuery, dishes, session]);

  useEffect(() => {
    if (!groupKitchenId && availableKitchens.length) setGroupKitchenId(availableKitchens[0][0]);
    if (!selectedAddressId && addresses.length) setSelectedAddressId(addresses[0].id);
    if (addresses.length) setShowAddressForm(false);
  }, [addresses, availableKitchens, groupKitchenId, selectedAddressId]);

  useEffect(() => {
    if (orderView !== "orders") return;
    if (!session) {
      setMyOrders([]);
      setMyOrdersLoading(false);
      return;
    }

    let active = true;
    let loading = false;
    let errorShown = false;
    setMyOrdersLoading(true);
    const refreshOrders = async () => {
      if (!active || loading || document.visibilityState === "hidden") return;
      loading = true;
      try {
        const response = await authenticatedFetch("/orders/mine");
        const result = await response.json() as CustomerOrder[] | { message?: string };
        if (!response.ok) {
          throw new Error(!Array.isArray(result) && result.message ? result.message : "Could not load your orders.");
        }
        if (!Array.isArray(result)) throw new Error("Order history returned an invalid response.");
        if (active) {
          setMyOrders(result);
          setMyOrdersError("");
          errorShown = false;
        }
      } catch (error) {
        if (active && !errorShown) {
          setMyOrdersError(error instanceof Error ? error.message : "Could not refresh your orders.");
          errorShown = true;
        }
      } finally {
        loading = false;
        if (active) setMyOrdersLoading(false);
      }
    };
    void refreshOrders();
    const interval = window.setInterval(() => void refreshOrders(), 10000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void refreshOrders();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [orderView, session]);

  async function getDeliveryCode(orderId: string) {
    setLoadingDeliveryCode(orderId);
    setMyOrdersError("");
    try {
      const response = await authenticatedFetch(`/orders/${orderId}/delivery-code`, { method: "POST" });
      const result = await response.json() as { deliveryOtp?: string; message?: string };
      if (!response.ok) throw new Error(result.message ?? "Could not get the delivery OTP.");
      if (!result.deliveryOtp) throw new Error("The delivery OTP was not returned.");
      const deliveryOtp = result.deliveryOtp;
      setDeliveryCodes((current) => ({ ...current, [orderId]: deliveryOtp }));
    } catch (error) {
      setMyOrdersError(error instanceof Error ? error.message : "Could not get the delivery OTP.");
    } finally {
      setLoadingDeliveryCode("");
    }
  }

  async function postApi(path: string, body: Record<string, unknown>) {
    if (!session) throw new Error("Sign in to submit this request.");
    const response = await authenticatedFetch(
      path,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );
    const result = (await response.json()) as Record<string, unknown>;
    if (!response.ok) {
      throw new Error(typeof result.message === "string" ? result.message : "The request could not be completed.");
    }
    return result;
  }

  async function saveDeliveryAddress(): Promise<string> {
    if (!addressLine.trim() || !postalCode.trim()) throw new Error("Enter an address and postal code.");
    const location = parseManualLocation(deliveryLatitude, deliveryLongitude) ?? customerLocation;
    if (!location) throw new Error("Allow location access or enter the delivery pin coordinates.");
    const result = await postApi("/customers/addresses", {
      line1: addressLine.trim(),
      postalCode: postalCode.trim(),
      city: "Srinagar Garhwal",
      state: "Uttarakhand",
      latitude: location.latitude,
      longitude: location.longitude,
    });
    if (typeof result.id !== "string") throw new Error("Address was saved without an ID.");
    const address: CustomerAddress = {
      id: result.id,
      label: typeof result.label === "string" ? result.label : null,
      line1: typeof result.line1 === "string" ? result.line1 : addressLine.trim(),
      city: typeof result.city === "string" ? result.city : "Srinagar Garhwal",
      postalCode: typeof result.postalCode === "string" ? result.postalCode : postalCode.trim(),
      latitude: typeof result.latitude === "number" || typeof result.latitude === "string" ? result.latitude : null,
      longitude: typeof result.longitude === "number" || typeof result.longitude === "string" ? result.longitude : null,
    };
    setAddresses((current) => [...current, address]);
    setSelectedAddressId(address.id);
    setShowAddressForm(false);
    return address.id;
  }

  async function deliveryAddressId(): Promise<string> {
    const id = selectedAddressId || (showAddressForm ? await saveDeliveryAddress() : "");
    if (!id) throw new Error("Choose or add a delivery address.");
    return id;
  }

  async function submitSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFeedback("");
    try {
      if (!scheduleDish) throw new Error("Choose an available dish to schedule.");
      const addressId = await deliveryAddressId();
      const order = await postApi("/scheduled-orders", {
        kitchenId: scheduleDish.kitchenId,
        addressId,
        scheduledAt: new Date(`${scheduleDate}T${scheduleTime}:00`).toISOString(),
        items: [{ dishId: scheduleDish.id, quantity: scheduleQuantity }],
      });
      if (typeof order.id !== "string") throw new Error("Scheduled order was created without an ID.");
      await postApi(`/orders/${order.id}/test-payment`, {});
      setFeedback(`Scheduled order ${order.id.slice(0, 8)} is confirmed. Test payment only; no money was charged.`);
      notify("Scheduled order confirmed.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not schedule this order.");
    } finally {
      setBusy(false);
    }
  }

  async function submitCustomMeal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFeedback("");
    try {
      const dishName = customDish?.name ?? customQuery.trim();
      if (!dishName) throw new Error("Search for a dish or type the dish you want.");
      const customizationLines = [
        `Dish: ${dishName}`,
        `Type: ${customIsSweet ? "Sweet" : "Savory"}`,
        `Servings: ${customQuantity}`,
        ...(!customIsSweet ? [`Spice: ${spice}`] : []),
        ...(customIsSweet ? [`Sweetness: ${sweetness}`] : []),
        `Salt: ${salt}`,
        `Oil: ${oil}`,
        `Dietary preference: ${dietaryPreference}`,
        `Allergies: ${allergies.trim() || "None specified"}`,
        `Instructions: ${instructions.trim() || "None"}`,
      ];
      const kitchenIds = customDish
        ? [customDish.kitchenId]
        : [...new Set([
          ...customSearchResults.map((dish) => dish.kitchenId),
          ...(customSearchResults.length ? [] : availableDishes.map((dish) => dish.kitchenId)),
        ])];
      const result = await postApi("/custom-meals", {
        description: customizationLines.join("\n"),
        kitchenIds,
      });
      setFeedback(`Your custom meal request ${typeof result.id === "string" ? result.id.slice(0, 8) : ""} was sent to available kitchens.`);
      notify("Custom meal request sent.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not submit your custom meal.");
    } finally {
      setBusy(false);
    }
  }

  async function submitGroupOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFeedback("");
    setGroupInvitation("");
    try {
      if (!groupKitchenId) throw new Error("Choose an available kitchen for your group.");
      const addressId = await deliveryAddressId();
      const group = await postApi("/group-orders", {
        participantCount: participants,
        kitchenId: groupKitchenId,
        addressId,
      });
      if (typeof group.invitation !== "string") throw new Error("Group invitation was created without a link.");
      const invitation = group.invitation;
      setGroupInvitation(invitation);
      setFeedback("Invite created. Everyone can choose their own dishes; you will pay one combined bill at checkout.");
      notify("Group invitation created.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not create the group order.");
    } finally {
      setBusy(false);
    }
  }

  async function copyInvitation() {
    const link = `${window.location.origin}/group/${groupInvitation}`;
    try {
      await navigator.clipboard.writeText(link);
      notify("Group invite link copied.");
    } catch {
      setFeedback(`Copy this group invite link: ${link}`);
    }
  }

  const needsAddress = orderView === "scheduled" || orderView === "group";

  return (
    <>
      {locationMessage && <p className="location-note" role="status">{locationMessage}</p>}
      <nav className="section-tabs" aria-label="Order options">
        {[
          ["available", "Order What's Available", "Browse meals ready to order", "01"],
          ["scheduled", "Schedule an Order", "Choose a future delivery time", "02"],
          ["custom", "Create Your Own Meal", "Request a meal your way", "03"],
          ["group", "Group Order", "Invite others to order together", "04"],
          ["orders", "My Orders", "Track deliveries and view delivery OTPs", "05"],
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
            {availableDishes.map((dish) => (
              <article className="dish-card" key={dish.id}>
                <div className={`dish-art art-${dish.image}`}><span>{dish.image}</span></div>
                <div className="dish-content">
                  <div className="dish-heading">
                    <div><h3>{dish.name}</h3><p>{dish.kitchen}</p></div>
                    <strong>Rs {dish.price}</strong>
                  </div>
                  <div className="badges">
                    <span className="green">Kitchen online</span>
                    <span className={dish.mode === "Ready Now" ? "green" : "amber"}>{dish.mode}</span>
                    <span>{Math.max(0, dish.left - (cart.find((item) => item.dish.id === dish.id)?.quantity ?? 0))} portions left</span>
                    <span>{dish.prep}</span>
                  </div>
                  {(() => {
                    const quantity = cart.find((item) => item.dish.id === dish.id)?.quantity ?? 0;
                    return quantity === 0 ? (
                      <button className="primary full" onClick={() => onAddDish(dish)}>
                        Add to cart
                      </button>
                    ) : (
                      <div className="portion-picker">
                        <span>Portions in cart</span>
                        <div className="quantity-control">
                          <button aria-label={`Remove one ${dish.name}`} onClick={() => onSetDishQuantity(dish, quantity - 1)}>−</button>
                          <strong>{quantity}</strong>
                          <button aria-label={`Add one ${dish.name}`} disabled={quantity >= dish.left} onClick={() => onSetDishQuantity(dish, quantity + 1)}>+</button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </article>
            ))}
            {availableDishes.length === 0 && <div className="panel empty-state">No kitchens are serving meals right now.</div>}
          </div>
        )}

        {orderView === "orders" && (
          <section className="panel my-orders-panel">
            <div className="panel-title">
              <h2>My orders</h2>
              {session && <button className="secondary" type="button" disabled={myOrdersLoading} onClick={() => {
                setMyOrdersLoading(true);
                void authenticatedFetch("/orders/mine")
                  .then(async (response) => {
                    const result = await response.json() as CustomerOrder[] | { message?: string };
                    if (!response.ok) throw new Error(!Array.isArray(result) && result.message ? result.message : "Could not refresh your orders.");
                    if (!Array.isArray(result)) throw new Error("Order history returned an invalid response.");
                    setMyOrders(result);
                    setMyOrdersError("");
                  })
                  .catch((error: unknown) => setMyOrdersError(error instanceof Error ? error.message : "Could not refresh your orders."))
                  .finally(() => setMyOrdersLoading(false));
              }}>{myOrdersLoading ? "Refreshing..." : "Refresh orders"}</button>}
            </div>
            {!session ? (
              <div className="empty-state">
                <p>Sign in to see order status, delivery partner details, and delivery codes.</p>
                <button className="primary" type="button" onClick={onSignIn}>Sign in to view orders</button>
              </div>
            ) : (
              <>
                <p className="settings-help">Order status and rider location refresh automatically every 10 seconds while this tab is open.</p>
                {myOrdersError && <p className="form-error" role="alert">{myOrdersError}</p>}
                {myOrdersLoading && myOrders.length === 0 && <p className="settings-help">Loading your orders...</p>}
                {!myOrdersLoading && myOrders.length === 0 && <div className="empty-state">Your confirmed orders will appear here.</div>}
                <div className="my-orders-list">
                  {myOrders.map((order) => {
                    const terminal = ["DELIVERED", "COMPLETED", "CANCELLED", "REFUNDED"].includes(order.status);
                    const latitude = order.riderLocation ? Number(order.riderLocation.latitude) : null;
                    const longitude = order.riderLocation ? Number(order.riderLocation.longitude) : null;
                    const hasRiderPin = latitude !== null && longitude !== null
                      && Number.isFinite(latitude) && Number.isFinite(longitude);
                    return (
                      <article className="my-order-card" key={order.id}>
                        <div className="my-order-heading">
                          <div>
                            <p className="eyebrow">ORDER #{order.id.slice(0, 8)}</p>
                            <h3>{order.kitchen.name}</h3>
                            <small>{new Date(order.createdAt).toLocaleString()}</small>
                            {order.scheduledAt && <small>Scheduled for {new Date(order.scheduledAt).toLocaleString()}</small>}
                          </div>
                          <span className="status">{order.status.replace(/_/g, " ").toLowerCase()}</span>
                        </div>
                        <div className="my-order-items">
                          {order.items.map((item, index) => (
                            <div key={`${order.id}-${index}`}>
                              <span>{item.quantity} × {item.dish.name}</span>
                              <strong>Rs {(item.quantity * item.unitPricePaise / 100).toFixed(2)}</strong>
                            </div>
                          ))}
                        </div>
                        <div className="my-order-total">
                          <span>{order.deliveryStatus ? `Delivery ${order.deliveryStatus.replace(/_/g, " ").toLowerCase()}` : "Waiting for delivery assignment"}</span>
                          <strong>Total Rs {(order.totalPaise / 100).toFixed(2)}</strong>
                        </div>
                        {order.deliveryPartner && (
                          <div className="delivery-partner-card">
                            <div><small>Delivery partner</small><strong>{order.deliveryPartner.name}</strong></div>
                            <a href={`tel:${order.deliveryPartner.phone}`}>Call {order.deliveryPartner.phone}</a>
                          </div>
                        )}
                        {order.riderLocation && hasRiderPin && latitude !== null && longitude !== null && (
                          <div className="rider-location">
                            <strong>{latitude.toFixed(5)}, {longitude.toFixed(5)}</strong>
                            <a
                              className="text-button"
                              href={`https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=16/${latitude}/${longitude}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              View delivery partner location
                            </a>
                            <time className="settings-help">Updated {new Date(order.riderLocation.recordedAt).toLocaleTimeString()}</time>
                          </div>
                        )}
                        {!terminal && order.deliveryStatus && (
                          <div className="delivery-code-panel">
                            <p>Show this delivery OTP to the rider only when your order arrives.</p>
                            {deliveryCodes[order.id] && <strong className="delivery-otp">{deliveryCodes[order.id]}</strong>}
                            <button
                              className="secondary"
                              type="button"
                              disabled={loadingDeliveryCode === order.id}
                              onClick={() => void getDeliveryCode(order.id)}
                            >
                              {loadingDeliveryCode === order.id
                                ? "Getting OTP..."
                                : deliveryCodes[order.id] ? "Get a fresh delivery OTP" : "Show delivery OTP"}
                            </button>
                          </div>
                        )}
                        {terminal && order.status === "DELIVERED" && <p className="settings-help">Delivery completed.</p>}
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        )}

        {needsAddress && (
          <section className="panel address-panel">
            <div className="panel-title">
              <h2>Delivery address</h2>
              {addresses.length > 0 && (
                <button className="text-button" type="button" onClick={() => setShowAddressForm(!showAddressForm)}>
                  {showAddressForm ? "Choose saved" : "Add address"}
                </button>
              )}
            </div>
            {session ? showAddressForm ? (
              <form className="form-grid" onSubmit={(event) => {
                event.preventDefault();
                setBusy(true);
                void saveDeliveryAddress()
                  .catch((error: unknown) => setFeedback(error instanceof Error ? error.message : "Could not save address."))
                  .finally(() => setBusy(false));
              }}>
                <label>Address<input required value={addressLine} onChange={(event) => setAddressLine(event.target.value)} placeholder="House, street, locality" /></label>
                <label>Postal code<input required value={postalCode} onChange={(event) => setPostalCode(event.target.value)} inputMode="numeric" /></label>
                {!customerLocation && (
                  <>
                    <p className="settings-help">Phone location is unavailable. Enter the delivery pin so distance fees can be calculated.</p>
                    <label>Latitude<input required type="number" step="any" min="-90" max="90" value={deliveryLatitude} onChange={(event) => setDeliveryLatitude(event.target.value)} /></label>
                    <label>Longitude<input required type="number" step="any" min="-180" max="180" value={deliveryLongitude} onChange={(event) => setDeliveryLongitude(event.target.value)} /></label>
                  </>
                )}
                <button className="secondary" type="submit" disabled={busy}>Save address</button>
              </form>
            ) : (
              <label className="setting-select">Saved address
                <select value={selectedAddressId} onChange={(event) => setSelectedAddressId(event.target.value)}>
                  <option value="">Choose an address</option>
                  {addresses.map((address) => (
                    <option key={address.id} value={address.id}>{address.label ?? address.line1}, {address.city} {address.postalCode}</option>
                  ))}
                </select>
              </label>
            ) : <p className="settings-help">Sign in and add a delivery address to place this order.</p>}
          </section>
        )}

        {orderView === "scheduled" && (
          <form className="panel" onSubmit={(event) => void submitSchedule(event)}>
            <h2>Schedule a meal</h2>
            <div className="form-grid">
              <label className="wide">Search dishes across cuisines
                <input
                  value={scheduleQuery}
                  onChange={(event) => {
                    setScheduleQuery(event.target.value);
                    setScheduleDishId("");
                    setScheduleSearchResults([]);
                  }}
                  placeholder="Search SEVORA menus or dish ideas..."
                  autoComplete="off"
                />
              </label>
              <label>Date<input required type="date" min={tomorrow} value={scheduleDate} onChange={(event) => setScheduleDate(event.target.value)} /></label>
              <label>Time<input required type="time" value={scheduleTime} onChange={(event) => setScheduleTime(event.target.value)} /></label>
              <label>Portions<input required type="number" min="1" max="20" value={scheduleQuantity} onChange={(event) => setScheduleQuantity(Number(event.target.value))} /></label>
            </div>
            {scheduleSearchResults.length > 0 && !scheduleDishId && (
              <div className="search-results" role="listbox" aria-label="Schedule dish search results">
                {scheduleSearchResults.map((dish) => (
                  <button key={dish.id} type="button" role="option" aria-selected={false} onClick={() => {
                    setScheduleDishId(dish.id);
                    setScheduleQuery(dish.name);
                    setScheduleSearchResults([dish]);
                  }}>
                    <span><strong>{dish.name}</strong><small>{dish.kitchen}</small></span>
                    <span>{dish.left > 0
                      ? `${dish.availableNow ? "Available now" : "Schedule for later"} · Rs ${dish.price.toFixed(2)} · ${dish.left} portions`
                      : "Currently out of portions"}</span>
                  </button>
                ))}
              </div>
            )}
            {scheduleSearchError && <p className="form-error" role="alert">{scheduleSearchError}</p>}
            {scheduleCatalogSuggestions.length > 0 && !scheduleDish && (
              <div className="catalog-suggestions" role="listbox" aria-label="Catalog dish ideas">
                <p>SEVORA catalog ideas · live kitchen matches appear above when available</p>
                {scheduleCatalogSuggestions.map((dish) => (
                  <button key={`${dish.cuisine}-${dish.name}`} type="button" role="option" onClick={() => {
                    setCustomQuery(dish.name);
                    setCustomReferenceDish(dish);
                    setCustomDishType(dish.dishType);
                    setOrderView("custom");
                  }}>
                    <span><strong>{dish.name}</strong><small>{dish.cuisine}</small></span>
                    <span>Request from kitchens</span>
                  </button>
                ))}
              </div>
            )}
            {scheduleQuery.trim().length >= 2 && !scheduleSearchError && scheduleSearchResults.length === 0 && !scheduleDish && (
              <p className="settings-help">No matching SEVORA menu dish. You can send this as a custom meal request instead.</p>
            )}
            {scheduleDish && (
              <div className="selected-dish">
                <span><strong>{scheduleDish.name}</strong> · {scheduleDish.kitchen}<small>{scheduleDish.availableNow ? `Available now · Rs ${scheduleDish.price.toFixed(2)} · ${scheduleDish.left} portions` : `Not available right now · Rs ${scheduleDish.price.toFixed(2)} · schedule for a future date`}</small></span>
                <button className="text-button" type="button" onClick={() => {
                  setScheduleDishId("");
                  setScheduleQuery("");
                }}>Change</button>
              </div>
            )}
            {scheduleQuery.trim().length >= 2 && scheduleSearchResults.length === 0 && !scheduleSearchError && !scheduleDish && (
              <button className="text-button" type="button" onClick={() => {
                setCustomQuery(scheduleQuery);
                setCustomReferenceDish(null);
                setOrderView("custom");
              }}>Create a custom request for “{scheduleQuery}”</button>
            )}
            {scheduleDish && <p className="settings-help">Final price is confirmed by the server. Scheduling a dish does not depend on its current availability.</p>}
            <button className="primary" type="submit" disabled={busy || !scheduleDish}>{busy ? "Confirming..." : "Confirm scheduled order"}</button>
            {feedback && <p className="form-feedback" role="status">{feedback}</p>}
          </form>
        )}

        {orderView === "custom" && (
          <form className="panel custom-meal-form" onSubmit={(event) => void submitCustomMeal(event)}>
            <h2>Create your own meal</h2>
            <p className="settings-help">Search across SEVORA kitchen menus or type a dish name that is not listed.</p>
            <label className="wide">Search or enter a dish
              <input
                value={customQuery}
                onChange={(event) => {
                  setCustomQuery(event.target.value);
                  setCustomDishId("");
                  setCustomReferenceDish(null);
                  setCustomSearchResults([]);
                  setFeedback("");
                }}
                placeholder="Search the SEVORA catalog, or type your own..."
                autoComplete="off"
              />
            </label>
            {searchResults.length > 0 && (
              <div className="search-results" role="listbox" aria-label="Available dishes">
                {searchResults.map((dish) => (
                  <button key={dish.id} type="button" role="option" aria-selected={customDishId === dish.id} onClick={() => {
                    setCustomDishId(dish.id);
                    setCustomReferenceDish(null);
                    setCustomQuery(dish.name);
                    setCustomDishType(dish.dishType);
                  }}>
                    <span><strong>{dish.name}</strong><small>{dish.kitchen}</small></span>
                    <span>{dish.left > 0
                      ? `${dish.availableNow ? "Available now" : "Schedule for later"} · Rs ${dish.price.toFixed(2)} · ${dish.left} portions`
                      : `${dish.dishType === "SWEET" ? "Sweet" : "Savory"} · currently unavailable`}</span>
                  </button>
                ))}
              </div>
            )}
            {customCatalogSuggestions.length > 0 && (
              <div className="catalog-suggestions" role="listbox" aria-label="Dish catalog ideas">
                <p>SEVORA catalog ideas · live kitchen matches appear above when available</p>
                {customCatalogSuggestions.map((dish) => (
                  <button key={`${dish.cuisine}-${dish.name}`} type="button" role="option" onClick={() => {
                    setCustomReferenceDish(dish);
                    setCustomQuery(dish.name);
                    setCustomDishType(dish.dishType);
                  }}>
                    <span><strong>{dish.name}</strong><small>{dish.cuisine}</small></span>
                    <span>{dish.dishType === "SWEET" ? "Sweet" : "Savory"}</span>
                  </button>
                ))}
              </div>
            )}
            {customSearchError && <p className="form-error" role="alert">{customSearchError}</p>}
            {customQuery.trim().length >= 2 && !customSearchError && searchResults.length === 0 && !customDish && (
              <p className="settings-help">No nearby kitchen menu matches this dish yet. You can choose a catalog idea or request any dish by name.</p>
            )}
            {customDish && <p className="dish-type-note">Selected from {customDish.kitchen}: {customIsSweet ? "sweet dish" : "savory dish"}.</p>}
            {customReferenceDish && <p className="dish-type-note">Catalog idea from {customReferenceDish.cuisine}. Nearby kitchen availability is not guaranteed.</p>}
            {!customDish && !customReferenceDish && customQuery.trim() && (
              <label>Dish type
                <select value={customDishType} onChange={(event) => setCustomDishType(event.target.value as "SAVOURY" | "SWEET")}>
                  <option value="SAVOURY">Savory dish</option>
                  <option value="SWEET">Sweet dish</option>
                </select>
              </label>
            )}
            <div className="form-grid">
              {!customIsSweet && <label>Spice level<select value={spice} onChange={(event) => setSpice(event.target.value)}><option value="MILD">Mild</option><option value="MEDIUM">Medium</option><option value="HOT">Hot</option></select></label>}
              {customIsSweet && <label>Sweetness<select value={sweetness} onChange={(event) => setSweetness(event.target.value)}><option value="LIGHT">Lightly sweet</option><option value="MEDIUM">Medium sweet</option><option value="VERY_SWEET">Extra sweet</option></select></label>}
              <label>Salt<select value={salt} onChange={(event) => setSalt(event.target.value)}><option value="STANDARD">Standard</option><option value="LESS">Less salt</option><option value="NO_ADDED_SALT">No added salt</option></select></label>
              <label>Oil<select value={oil} onChange={(event) => setOil(event.target.value)}><option value="NO_PREFERENCE">No preference</option><option value="MUSTARD">Mustard oil</option><option value="GHEE">Ghee</option><option value="VEGETABLE">Vegetable oil</option><option value="LESS_OIL">Use less oil</option></select></label>
              <label>Dietary preference<select value={dietaryPreference} onChange={(event) => setDietaryPreference(event.target.value)}><option value="NO_PREFERENCE">No preference</option><option value="VEGETARIAN">Vegetarian</option><option value="VEGAN">Vegan</option><option value="JAIN">Jain</option></select></label>
              <label>Portions<input required type="number" min="1" max="20" value={customQuantity} onChange={(event) => setCustomQuantity(Number(event.target.value))} /></label>
            </div>
            <label className="wide">Allergies or ingredients to avoid<textarea value={allergies} onChange={(event) => setAllergies(event.target.value)} placeholder="For example: peanuts, dairy, onion..." /></label>
            <label className="wide">Anything else for the kitchen?<textarea value={instructions} onChange={(event) => setInstructions(event.target.value)} placeholder="Describe how you would like this dish prepared..." /></label>
            <button className="primary" type="submit" disabled={busy || !customQuery.trim()}>{busy ? "Sending request..." : "Send custom meal request"}</button>
            {feedback && <p className="form-feedback" role="status">{feedback}</p>}
            {!session && <p className="test-otp">Preview only: sign in to send this request to a kitchen.</p>}
          </form>
        )}

        {orderView === "group" && (
          <form className="panel" onSubmit={(event) => void submitGroupOrder(event)}>
            <h2>Group Order</h2>
            <label>Kitchen<select required value={groupKitchenId} onChange={(event) => setGroupKitchenId(event.target.value)}>
              <option value="">Choose a kitchen</option>
              {availableKitchens.map(([kitchenId, kitchenName]) => <option key={kitchenId} value={kitchenId}>{kitchenName}</option>)}
            </select></label>
            <p>How many people are ordering? (You plus your guests)</p>
            <div className="participant-control">
              <button type="button" aria-label="Remove one participant" onClick={() => setParticipants(Math.max(2, participants - 1))}>-</button>
              <strong>{participants}</strong>
              <button type="button" aria-label="Add one participant" onClick={() => setParticipants(Math.min(20, participants + 1))}>+</button>
            </div>
            <div className="group-summary">
              <span>{participants} PEOPLE · ONE ORGANIZER PAYMENT</span>
              <strong>Choose dishes after inviting</strong>
            </div>
            <button className="primary" type="submit" disabled={busy || !groupKitchenId}>{busy ? "Creating invite..." : "Create shareable invite"}</button>
            {feedback && <p className="form-feedback" role="status">{feedback}</p>}
            {groupInvitation && (
              <div className="group-invitation">
                <strong>Share this group order link</strong>
                <a href={`/group/${groupInvitation}`}>/group/{groupInvitation}</a>
                <button className="secondary" type="button" onClick={() => void copyInvitation()}>Copy invite link</button>
              </div>
            )}
          </form>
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
  onKitchenNameChange,
  notify,
}: {
  session: UserSession | null;
  online: boolean;
  setOnline: (value: boolean) => void;
  paused: boolean;
  setPaused: (value: boolean) => void;
  onKitchenNameChange: (name: string) => void;
  notify: (message: string) => void;
}) {
  type MenuDish = {
    id: string;
    name: string;
    dishType: "SAVOURY" | "SWEET";
    basePricePaise: number;
    portionsLeft: number;
    preparationMode: string;
    prepTimeMinutes: number;
    spiceOptions: string[];
    active: boolean;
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
  const [editingMenu, setEditingMenu] = useState(false);
  const [editingDishId, setEditingDishId] = useState<string | null>(null);
  const [dishName, setDishName] = useState("");
  const [dishType, setDishType] = useState<"SAVOURY" | "SWEET">("SAVOURY");
  const [dishPrice, setDishPrice] = useState("");
  const [portions, setPortions] = useState("5");
  const [prepMinutes, setPrepMinutes] = useState("45");
  const [preparationMode, setPreparationMode] = useState<"READY_NOW" | "MADE_TO_ORDER">("MADE_TO_ORDER");
  const [busy, setBusy] = useState(false);
  const [kitchenLatitude, setKitchenLatitude] = useState("");
  const [kitchenLongitude, setKitchenLongitude] = useState("");
  const [locationBusy, setLocationBusy] = useState(false);
  const [locationMessage, setLocationMessage] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(false);
  const previousOrderStatuses = useRef<Map<string, string> | null>(null);
  const soundEnabledRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const savedKitchenLocation = useRef<string | null>(null);

  async function loadKitchenData() {
    if (!session) {
      setMenu([{
        id: "sample-ap",
        name: "Aloo Puri",
        dishType: "SAVOURY",
        basePricePaise: 6500,
        portionsLeft: 8,
        preparationMode: "READY_NOW",
        prepTimeMinutes: 25,
        spiceOptions: ["MILD", "MEDIUM", "HOT"],
        active: true,
      }]);
      return;
    }
    const [profileResponse, ordersResponse, earningsResponse] = await Promise.all([
      authenticatedFetch("/kitchens/me"),
      authenticatedFetch("/orders/kitchen"),
      authenticatedFetch("/kitchens/earnings/summary"),
    ]);
    if (!profileResponse.ok || !ordersResponse.ok || !earningsResponse.ok) {
      throw new Error("Could not load your menu, orders, or earnings.");
    }
    const [profile, nextOrders, earnings] = await Promise.all([
      profileResponse.json() as Promise<{
        name: string;
        dishes: MenuDish[];
        latitude: number | string | null;
        longitude: number | string | null;
      }>,
      ordersResponse.json() as Promise<KitchenOrder[]>,
      earningsResponse.json() as Promise<{ todayPaise: number; weekPaise: number }>,
    ]);
    const previousStatuses = previousOrderStatuses.current;
    const savedLocationKey = `${profile.latitude ?? ""},${profile.longitude ?? ""}`;
    if (savedKitchenLocation.current !== savedLocationKey) {
      savedKitchenLocation.current = savedLocationKey;
      setKitchenLatitude(profile.latitude === null ? "" : String(profile.latitude));
      setKitchenLongitude(profile.longitude === null ? "" : String(profile.longitude));
    }
    if (previousStatuses && nextOrders.some(
      (order) => order.status === "PAYMENT_CONFIRMED" && previousStatuses.get(order.id) !== "PAYMENT_CONFIRMED",
    )) {
      playOrderChime();
    }
    previousOrderStatuses.current = new Map(nextOrders.map((order) => [order.id, order.status]));
    onKitchenNameChange(profile.name);
    setMenu(profile.dishes.filter((dish) => dish.active));
    setOrders(nextOrders);
    setTodayEarnings(earnings.todayPaise);
    setWeekEarnings(earnings.weekPaise);
  }

  useEffect(() => {
    if (!session) {
      void loadKitchenData().catch((error: unknown) =>
        notify(error instanceof Error ? error.message : "Could not load kitchen data."),
      );
      return;
    }
    let active = true;
    let loading = false;
    let errorShown = false;
    const refresh = async () => {
      if (!active || loading || document.visibilityState === "hidden") return;
      loading = true;
      try {
        await loadKitchenData();
        errorShown = false;
      } catch (error) {
        if (active && !errorShown) {
          notify(error instanceof Error ? error.message : "Could not refresh kitchen orders.");
          errorShown = true;
        }
      } finally {
        loading = false;
      }
    };
    void refresh();
    const interval = window.setInterval(() => void refresh(), 10000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [session]);

  function playOrderChime() {
    const context = audioContextRef.current;
    if (!soundEnabledRef.current || !context || context.state !== "running") return;
    const startAt = context.currentTime + 0.02;
    [880, 1174, 1568].forEach((frequency, index) => {
      const noteAt = startAt + index * 0.16;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, noteAt);
      gain.gain.exponentialRampToValueAtTime(0.16, noteAt + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, noteAt + 0.24);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(noteAt);
      oscillator.stop(noteAt + 0.26);
    });
  }

  async function enableOrderSound() {
    try {
      const context = audioContextRef.current ?? new window.AudioContext();
      audioContextRef.current = context;
      if (context.state !== "running") await context.resume();
      soundEnabledRef.current = true;
      setSoundEnabled(true);
      playOrderChime();
      notify("Order sound alerts are on while this app is open.");
    } catch (error) {
      notify(error instanceof Error ? `Could not enable order sound: ${error.message}` : "Could not enable order sound.");
    }
  }

  async function captureKitchenLocation() {
    setLocationBusy(true);
    setLocationMessage("");
    try {
      const location = await getCurrentDeviceLocation();
      setKitchenLatitude(String(location.latitude));
      setKitchenLongitude(String(location.longitude));
      setLocationMessage("Kitchen pin captured. Save it to use distance-based delivery fees.");
    } catch (error) {
      setLocationMessage(error instanceof Error ? error.message : "Could not read the device location.");
    } finally {
      setLocationBusy(false);
    }
  }

  async function saveKitchenLocation() {
    setLocationBusy(true);
    setLocationMessage("");
    try {
      const location = parseManualLocation(kitchenLatitude, kitchenLongitude);
      if (!location) throw new Error("Capture the kitchen location or enter coordinates manually.");
      savedKitchenLocation.current = `${location.latitude},${location.longitude}`;
      const response = await authenticatedFetch("/kitchens/location", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(location),
      });
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Could not save kitchen location.");
      setLocationMessage("Kitchen delivery pin saved.");
    } catch (error) {
      setLocationMessage(error instanceof Error ? error.message : "Could not save kitchen location.");
    } finally {
      setLocationBusy(false);
    }
  }

  function resetDishForm() {
    setEditingDishId(null);
    setDishName("");
    setDishType("SAVOURY");
    setDishPrice("");
    setPortions("5");
    setPrepMinutes("45");
    setPreparationMode("MADE_TO_ORDER");
  }

  function editDish(dish: MenuDish) {
    setEditingDishId(dish.id);
    setDishName(dish.name);
    setDishType(dish.dishType);
    setDishPrice((dish.basePricePaise / 100).toFixed(2));
    setPortions(String(dish.portionsLeft));
    setPrepMinutes(String(dish.prepTimeMinutes));
    setPreparationMode(dish.preparationMode === "READY_NOW" ? "READY_NOW" : "MADE_TO_ORDER");
    setShowDishForm(true);
  }

  async function saveDish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const updatingDish = editingDishId !== null;
      const currentDish = menu.find((dish) => dish.id === editingDishId);
      const response = await authenticatedFetch(
        `/kitchens/dishes${editingDishId ? `/${editingDishId}` : ""}`,
        {
          method: updatingDish ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: dishName,
            dishType,
            basePricePaise: Math.round(Number(dishPrice) * 100),
            portionsLeft: Number(portions),
            preparationMode,
            prepTimeMinutes: Number(prepMinutes),
            spiceOptions: currentDish?.spiceOptions ?? ["MILD", "MEDIUM", "HOT"],
          }),
        },
      );
      const result = (await response.json()) as MenuDish & { message?: string };
      if (!response.ok) throw new Error(result.message ?? `Could not ${updatingDish ? "update" : "add"} menu item.`);
      setMenu((current) => updatingDish
        ? current.map((dish) => dish.id === result.id ? result : dish)
        : [...current, result]);
      setShowDishForm(false);
      resetDishForm();
      notify(updatingDish ? "Dish updated." : "Dish added to your menu.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not save menu item.");
    } finally {
      setBusy(false);
    }
  }

  async function removeDish(dish: MenuDish) {
    if (!window.confirm(`Remove ${dish.name} from your menu?`)) return;
    setBusy(true);
    try {
      const response = await authenticatedFetch(`/kitchens/dishes/${dish.id}`, { method: "DELETE" });
      if (!response.ok) {
        const result = await response.json() as { message?: string };
        throw new Error(result.message ?? "Could not remove dish.");
      }
      setMenu((current) => current.filter((item) => item.id !== dish.id));
      if (editingDishId === dish.id) {
        setShowDishForm(false);
        resetDishForm();
      }
      notify("Dish removed from your menu.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not remove dish.");
    } finally {
      setBusy(false);
    }
  }

  async function respondToOrder(orderId: string, action: "accept" | "reject") {
    try {
      const response = await authenticatedFetch(`/orders/${orderId}/${action}`, { method: "PATCH" });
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
          <div className="panel-title">
            <h2>New order</h2>
            <div className="order-alert-controls">
              <button className="secondary" type="button" onClick={() => void enableOrderSound()}>
                {soundEnabled ? "Test order sound" : "Enable order sound"}
              </button>
              <span className="status amber">{pendingOrder ? "Awaiting action" : "No pending orders"}</span>
            </div>
          </div>
          {session && <p className="settings-help">Orders are checked every 10 seconds while this screen is open. Enable sound once on this device.</p>}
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
      {session && (
        <section className="panel kitchen-location-panel">
          <div className="panel-title">
            <h2>Kitchen delivery location</h2>
            <span className={kitchenLatitude && kitchenLongitude ? "status green" : "status amber"}>
              {kitchenLatitude && kitchenLongitude ? "Pin saved" : "Pin required"}
            </span>
          </div>
          <p className="settings-help">This pin is used to calculate delivery distance and fees. Use GPS or enter coordinates manually.</p>
          <div className="location-entry">
            <button className="secondary" type="button" disabled={locationBusy} onClick={() => void captureKitchenLocation()}>
              {locationBusy ? "Getting location..." : "Use current kitchen location"}
            </button>
            <label>Latitude<input type="number" step="any" min="-90" max="90" value={kitchenLatitude} onChange={(event) => setKitchenLatitude(event.target.value)} /></label>
            <label>Longitude<input type="number" step="any" min="-180" max="180" value={kitchenLongitude} onChange={(event) => setKitchenLongitude(event.target.value)} /></label>
            <button className="primary" type="button" disabled={locationBusy} onClick={() => void saveKitchenLocation()}>
              {locationBusy ? "Saving..." : "Save location"}
            </button>
          </div>
          {locationMessage && <p className="settings-help" role="status">{locationMessage}</p>}
        </section>
      )}
      <section className="panel">
        <div className="panel-title">
          <h2>Today's menu</h2>
          <div className="action-row">
            <button
              className="secondary"
              type="button"
              onClick={() => {
                if (showDishForm && !editingDishId) {
                  setShowDishForm(false);
                  resetDishForm();
                } else {
                  resetDishForm();
                  setShowDishForm(true);
                }
              }}
            >
              {showDishForm && !editingDishId ? "Cancel" : "Add dish"}
            </button>
            <button
              className="secondary"
              type="button"
              onClick={() => {
                setEditingMenu((current) => !current);
                setShowDishForm(false);
                resetDishForm();
              }}
            >
              {editingMenu ? "Done editing" : "Edit menu"}
            </button>
          </div>
        </div>
        {showDishForm && <form className="form-grid" onSubmit={(event) => void saveDish(event)}>
          <label>Dish name<input required value={dishName} onChange={(event) => setDishName(event.target.value)} /></label>
          <label>Dish type<select value={dishType} onChange={(event) => setDishType(event.target.value as "SAVOURY" | "SWEET")}><option value="SAVOURY">Savory</option><option value="SWEET">Sweet</option></select></label>
          <label>Price (Rs)<input required type="number" min="1" step="0.01" value={dishPrice} onChange={(event) => setDishPrice(event.target.value)} /></label>
          <label>Portions<input required type="number" min="0" value={portions} onChange={(event) => setPortions(event.target.value)} /></label>
          <label>Preparation (minutes)<input required type="number" min="1" value={prepMinutes} onChange={(event) => setPrepMinutes(event.target.value)} /></label>
          <label>Preparation mode
            <select value={preparationMode} onChange={(event) => setPreparationMode(event.target.value as "READY_NOW" | "MADE_TO_ORDER")}>
              <option value="READY_NOW">Ready now</option>
              <option value="MADE_TO_ORDER">Made to order</option>
            </select>
          </label>
          <div className="action-row">
            <button className="primary" type="submit" disabled={busy}>{busy ? "Saving..." : editingDishId ? "Save changes" : "Save dish"}</button>
            <button className="secondary" type="button" onClick={() => { setShowDishForm(false); resetDishForm(); }}>Cancel</button>
          </div>
        </form>}
        <div className="table">
          {menu.map((dish) => (
            <div className="table-row" key={dish.id}>
              <strong>{dish.name} <small>{dish.dishType === "SWEET" ? "Sweet" : "Savory"}</small></strong>
              <span>{dish.preparationMode === "READY_NOW" ? "Ready Now" : "Made to Order"}</span>
              <span>{dish.portionsLeft} portions</span>
              <div className="menu-price-actions">
                <strong>Rs {(dish.basePricePaise / 100).toFixed(2)}</strong>
                {editingMenu && (
                  <div className="menu-edit-actions">
                    <button className="secondary" type="button" disabled={busy} onClick={() => editDish(dish)}>Edit</button>
                    <button className="danger" type="button" disabled={busy} onClick={() => void removeDish(dish)}>Remove</button>
                  </div>
                )}
              </div>
            </div>
          ))}
          {menu.length === 0 && <p className="settings-help">Your menu is empty. Add a dish to get started.</p>}
        </div>
      </section>
    </>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <article className="metric"><p>{label}</p><strong>{value}</strong></article>;
}
