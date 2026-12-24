"use client";

import { useMemo, useState } from "react";

type Role = "Customer" | "Home Kitchen" | "Rider" | "Admin";

const dishes = [
  { name: "Aloo Puri", kitchen: "Garhwali Rasoi", price: 65, left: 8, mode: "Ready Now", image: "AP", prep: "25 min", ownKitchen: true },
  { name: "Dal Chawal", kitchen: "Pahadi Maa", price: 65, left: 4, mode: "Made to Order", image: "DC", prep: "50 min", ownKitchen: false },
  { name: "Kafuli", kitchen: "Mountain Kitchen", price: 65, left: 6, mode: "Made to Order", image: "KA", prep: "45 min", ownKitchen: false },
];

export default function Home() {
  const [role, setRole] = useState<Role>("Customer");
  const [cartCount, setCartCount] = useState(0);
  const [toast, setToast] = useState("");
  const [orderView, setOrderView] = useState("available");
  const [riderOnline, setRiderOnline] = useState(false);
  const [kitchenOnline, setKitchenOnline] = useState(false);
  const [paused, setPaused] = useState(false);
  const [participants, setParticipants] = useState(2);

  const today = useMemo(
    () => new Intl.DateTimeFormat("en-IN", { weekday: "long", month: "short", day: "numeric" }).format(new Date()),
    [],
  );

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }

  function changeRole(nextRole: Role) {
    if (nextRole !== "Home Kitchen" && kitchenOnline) {
      setKitchenOnline(false);
      if (nextRole === "Customer") {
        notify("Your kitchen is now offline while you’re in Customer mode.");
      }
    }
    setRole(nextRole);
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <button className="brand" onClick={() => changeRole("Customer")} aria-label="SEVORA home">
          <span className="brand-mark">S</span>
          <span>SEVORA</span>
        </button>
        <nav aria-label="Main navigation">
          {(["Customer", "Home Kitchen", "Rider", "Admin"] as Role[]).map((item) => (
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
            <strong>Aditya</strong>
            <small>+91 99999 99901</small>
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
              <button className="cart-button" onClick={() => notify(cartCount ? `${cartCount} meal(s) in your cart` : "Your cart is empty")}>
                Cart <b>{cartCount}</b>
              </button>
            )}
            <button className="icon-button" aria-label="Notifications" onClick={() => notify("No new notifications")}>Bell</button>
          </div>
        </header>

        {role === "Customer" && (
          <CustomerView
            orderView={orderView}
            setOrderView={setOrderView}
            cartCount={cartCount}
            setCartCount={setCartCount}
            notify={notify}
            participants={participants}
            setParticipants={setParticipants}
          />
        )}
        {role === "Home Kitchen" && (
          <KitchenView
            online={kitchenOnline}
            setOnline={setKitchenOnline}
            paused={paused}
            setPaused={setPaused}
            notify={notify}
          />
        )}
        {role === "Rider" && (
          <RiderView online={riderOnline} setOnline={setRiderOnline} notify={notify} />
        )}
        {role === "Admin" && <AdminView notify={notify} />}
      </section>
      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}

function CustomerView({
  orderView,
  setOrderView,
  cartCount,
  setCartCount,
  notify,
  participants,
  setParticipants,
}: {
  orderView: string;
  setOrderView: (value: string) => void;
  cartCount: number;
  setCartCount: (value: number) => void;
  notify: (message: string) => void;
  participants: number;
  setParticipants: (value: number) => void;
}) {
  return (
    <>
      <div className="section-tabs" role="tablist">
        {[
          ["available", "Order What's Available"],
          ["scheduled", "Schedule an Order"],
          ["custom", "Create Your Own Meal"],
          ["group", "Group Order"],
        ].map(([id, label]) => (
          <button key={id} role="tab" className={orderView === id ? "active" : ""} onClick={() => setOrderView(id)}>
            {label}
          </button>
        ))}
      </div>

      {orderView === "available" && (
        <div className="grid-three">
          {dishes.filter((dish) => !dish.ownKitchen).map((dish) => (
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
                <button className="primary full" onClick={() => { setCartCount(cartCount + 1); notify(`${dish.name} added to cart`); }}>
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
            <label>Dish<select defaultValue="Aloo Puri"><option>Aloo Puri</option><option>Dal Chawal</option></select></label>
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
    </>
  );
}

function KitchenView({
  online,
  setOnline,
  paused,
  setPaused,
  notify,
}: {
  online: boolean;
  setOnline: (value: boolean) => void;
  paused: boolean;
  setPaused: (value: boolean) => void;
  notify: (message: string) => void;
}) {
  return (
    <>
      <div className="metric-grid">
        <Metric label="Today's orders" value="12" />
        <Metric label="Completed meals" value="38" />
        <Metric label="Today's earnings" value="Rs 1,248" />
        <Metric label="Weekly summary" value="Rs 8,420" />
      </div>
      <div className="two-column">
        <section className="panel">
          <div className="panel-title"><h2>Kitchen status</h2><span className={online ? "status green" : "status"}>{online ? "Online" : "Offline"}</span></div>
          <div className="toggle-row"><div><strong>Accepting orders</strong><p>Allow new customers to order</p></div><button className={online ? "toggle on" : "toggle"} onClick={() => setOnline(!online)}><span /></button></div>
          <div className="toggle-row"><div><strong>Pause incoming orders</strong><p>Finish current preparation queue</p></div><button className={paused ? "toggle on" : "toggle"} onClick={() => setPaused(!paused)}><span /></button></div>
        </section>
        <section className="panel">
          <div className="panel-title"><h2>New order</h2><span className="status amber">Awaiting action</span></div>
          <div className="order-details"><strong>#SV-1042</strong><span>2 x Aloo Puri</span><b>Rs 130</b></div>
          <div className="action-row">
            <button className="danger" onClick={() => notify("Order rejected")}>Reject</button>
            <button className="primary" onClick={() => notify("Order accepted")}>Accept</button>
          </div>
        </section>
      </div>
      <section className="panel">
        <div className="panel-title"><h2>Today's menu</h2><button className="secondary" onClick={() => notify("Add dish form opened")}>Add dish</button></div>
        <div className="table">
          {dishes.slice(0, 2).map((dish) => <div className="table-row" key={dish.name}><strong>{dish.name}</strong><span>{dish.mode}</span><span>{dish.left} portions</span><strong>Rs {dish.price}</strong></div>)}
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
