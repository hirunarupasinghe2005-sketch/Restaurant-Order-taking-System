
import { useEffect, useState } from "react";
import axios from "axios";
import { io } from "socket.io-client";
import chickenKottu from "./assets/menu/chicken-kottu.jpg";
import noodles from "./assets/menu/noodles.jpg";
import friedRice from "./assets/menu/fried-rice.jpg";
import eggKottu from "./assets/menu/egg-kottu.jpg";
import cocaCola from "./assets/menu/coca-cola.jpg";
import chickenBurger from "./assets/menu/chicken-burger.jpg";
import pizza from "./assets/menu/pizza.jpg";

import {
  UtensilsCrossed,
  LayoutDashboard,
  BookOpen,
  Clock,
  CookingPot,
  CheckCircle,
  Wallet,
  Wifi,
  WifiOff,
  ClipboardList,
  RefreshCw
} from "lucide-react";

const API = "http://127.0.0.1:5000";

const menuPhotos = new Map([
  ["123", chickenKottu],
  ["124", noodles],
  ["125", friedRice],
  ["126", eggKottu],
  ["127", cocaCola],
  ["128", chickenBurger],
  ["129", pizza]
]);

const money = (value) =>
  "Rs. " + Number(value).toLocaleString("en-LK");

function formatTime(value) {
  const date = new Date(value.replace(" ", "T") + "Z");
  return date.toLocaleString("en-LK", {
    timeZone: "Asia/Colombo"
  });
}

function App() {

  const [orders, setOrders] = useState([]);
  const [tables, setTables] = useState([]);
  const [menu, setMenu] = useState([]);

  const [connected, setConnected] = useState(false);
  const [page, setPage] = useState("orders");
  const [selectedTable, setSelectedTable] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Connect to backend and load data
  useEffect(() => {

    let active = true;
    let requestNumber = 0;

    async function loadData() {

      const currentRequest = ++requestNumber;

      try {

        const [orderRes, tableRes, menuRes] =
          await Promise.all([
            axios.get(`${API}/api/orders`),
            axios.get(`${API}/api/tables`),
            axios.get(`${API}/api/menu`)
          ]);

        if (!active || currentRequest !== requestNumber) {
          return;
        }

        setOrders(orderRes.data);
        setTables(tableRes.data);
        setMenu(menuRes.data);
        setError("");

      } catch {

        if (active && currentRequest === requestNumber) {
          setError("Unable to load server data.");
        }

      }
    }

    const socket = io(API, {
      autoConnect: false
    });

    socket.on("connect", () => {
      setConnected(true);
      loadData();
    });

    socket.on("disconnect", () => {
      setConnected(false);
    });

    socket.on("connect_error", () => {
      setConnected(false);
    });

    // Receive new orders in real time
    socket.on("new-order", (order) => {
      console.log("New order received:", order);
      loadData();
    });

    socket.on("order-updated", () => {
      loadData();
    });

    socket.connect();
    loadData();

    return () => {
      active = false;
      socket.removeAllListeners();
      socket.disconnect();
    };

  }, []);

  // Update order status
  async function updateStatus(id, status) {

    setBusy(true);

    try {

      const response = await axios.patch(
        `${API}/api/orders/${id}/status`,
        { status }
      );

      const updatedOrder = response.data.order;

      setOrders((previous) =>
        previous.map((order) =>
          order.id === id ? updatedOrder : order
        )
      );

      setError("");

    } catch {

      setError("Failed to update order status.");

    } finally {

      setBusy(false);

    }

  }

  // Dashboard statistics
  const pending = orders.filter(
    (o) => o.status === "Pending"
  ).length;

  const preparing = orders.filter(
    (o) => o.status === "Preparing"
  ).length;

  const served = orders.filter(
    (o) => o.status === "Served"
  ).length;

  const total = orders
    .filter((o) => o.status !== "Cancelled")
    .reduce(
      (sum, order) => sum + order.total_price,
      0
    );

  // Filter orders
  const filteredOrders = orders.filter((order) => {

    const tableMatches =
      selectedTable === "all" ||
      String(order.table_number) === selectedTable;

    const statusMatches =
      selectedStatus === "all" ||
      order.status === selectedStatus;

    return tableMatches && statusMatches;

  });

  return (

    <div className="app">

      {/* SIDEBAR */}

      <aside className="sidebar">

        <div className="brand">
          <UtensilsCrossed size={32} />

          <div>
            <h2>RESTRO.</h2>
            <p>Restaurant System</p>
          </div>
        </div>

        <p className="nav-label">WORKSPACE</p>

        <button
          className={`nav-button ${
            page === "orders" ? "active" : ""
          }`}
          onClick={() => setPage("orders")}
        >
          <LayoutDashboard size={20} />
          Live Orders
        </button>

        <button
          className={`nav-button ${
            page === "menu" ? "active" : ""
          }`}
          onClick={() => setPage("menu")}
        >
          <BookOpen size={20} />
          Food Menu
        </button>

        <div className="sidebar-bottom">

          {connected ? (
            <Wifi size={18} />
          ) : (
            <WifiOff size={18} />
          )}

          <span>
            {connected
              ? "Server Connected"
              : "Server Offline"}
          </span>

        </div>

      </aside>

      {/* MAIN CONTENT */}

      <main className="main-content">

        <header className="header">

          <div>

            <p className="eyebrow">
              RESTAURANT MANAGEMENT
            </p>

            <h1>
              {page === "orders"
                ? "Live Orders"
                : "Food Menu"}
            </h1>

            <p className="subtitle">
              {page === "orders"
                ? "Monitor and manage customer orders."
                : "View available food items and prices."}
            </p>

          </div>

          <div className={
            `connection ${connected ? "online" : "offline"}`
          }>
            <span className="status-dot"></span>

            {connected ? "System Online" : "Offline"}
          </div>

        </header>

        {error && (
          <div className="error-message">
            {error}

            <button
              onClick={() => window.location.reload()}
            >
              <RefreshCw size={16} />
              Retry
            </button>
          </div>
        )}

        {page === "orders" ? (

          <>

            {/* STATISTICS */}

            <section className="stats-grid">

              <div className="stat-card">
                <div className="stat-icon orange">
                  <Clock />
                </div>
                <p>Pending Orders</p>
                <h2>{pending}</h2>
              </div>

              <div className="stat-card">
                <div className="stat-icon blue">
                  <CookingPot />
                </div>
                <p>Preparing</p>
                <h2>{preparing}</h2>
              </div>

              <div className="stat-card">
                <div className="stat-icon green">
                  <CheckCircle />
                </div>
                <p>Served Orders</p>
                <h2>{served}</h2>
              </div>

              <div className="stat-card">
                <div className="stat-icon purple">
                  <Wallet />
                </div>
                <p>Total Order Value</p>
                <h2>{money(total)}</h2>
              </div>

            </section>

            {/* FILTERS */}

            <section className="toolbar">

              <div>
                <h2>Customer Orders</h2>
                <p>{filteredOrders.length} orders found</p>
              </div>

              <div className="filters">

                <select
                  value={selectedTable}
                  onChange={(e) =>
                    setSelectedTable(e.target.value)
                  }
                >
                  <option value="all">All Tables</option>

                  {tables.map((table) => (

                    <option
                      key={table.device_id}
                      value={table.table_number}
                    >
                      Table {
                        String(table.table_number)
                          .padStart(2, "0")
                      }
                    </option>

                  ))}

                </select>

                <select
                  value={selectedStatus}
                  onChange={(e) =>
                    setSelectedStatus(e.target.value)
                  }
                >

                  <option value="all">All Statuses</option>
                  <option value="Pending">Pending</option>
                  <option value="Preparing">Preparing</option>
                  <option value="Served">Served</option>
                  <option value="Cancelled">Cancelled</option>

                </select>

              </div>

            </section>

            {/* CUSTOMER ORDER CARDS */}

            <section className="orders-grid">

              {filteredOrders.map((order) => (

                <article
                  className="order-card"
                  key={order.id}
                >

                  <div className="order-top">

                    <span className="table-tag">
                      TABLE {
                        String(order.table_number)
                          .padStart(2, "0")
                      }
                    </span>

                    <span className={
                      `badge ${order.status.toLowerCase()}`
                    }>
                      {order.status}
                    </span>

                  </div>

                  <p className="order-id">
                    Order #{order.id}
                  </p>

                  <h3>{order.food_name}</h3>

                  <div className="order-details">

                    <span>
                      Food Code: <b>{order.food_code}</b>
                    </span>

                    <span>
                      Quantity: <b>{order.quantity}</b>
                    </span>

                  </div>

                  <p className="order-time">
                    <Clock size={14} />
                    {formatTime(order.created_at)}
                  </p>

                  <div className="order-price">
                    <span>Order Total</span>
                    <strong>
                      {money(order.total_price)}
                    </strong>
                  </div>

                  <div className="order-actions">

                    {order.status === "Pending" && (

                      <button
                        className="primary-button"
                        disabled={busy}
                        onClick={() =>
                          updateStatus(
                            order.id, "Preparing"
                          )
                        }
                      >
                        Start Preparing
                      </button>

                    )}

                    {order.status === "Preparing" && (

                      <button
                        className="primary-button"
                        disabled={busy}
                        onClick={() =>
                          updateStatus(order.id, "Served")
                        }
                      >
                        Mark as Served
                      </button>

                    )}

                    {["Pending", "Preparing"].includes(
                      order.status
                    ) && (

                      <button
                        className="cancel-button"
                        disabled={busy}
                        onClick={() => {

                          if (window.confirm(
                            "Cancel this order?"
                          )) {
                            updateStatus(
                              order.id, "Cancelled"
                            );
                          }

                        }}
                      >
                        Cancel
                      </button>

                    )}

                    {order.status === "Served" && (
                      <p className="completed-text">
                        Order completed
                      </p>
                    )}

                    {order.status === "Cancelled" && (
                      <p className="cancelled-text">
                        Order cancelled
                      </p>
                    )}

                  </div>

                </article>

              ))}

            </section>

            {filteredOrders.length === 0 && (

              <div className="empty-state">
                <ClipboardList size={48} />
                <h3>No orders found</h3>
                <p>New customer orders will appear here.</p>
              </div>

            )}

          </>

        ) : (

          /* FOOD MENU PAGE */

          <section className="menu-grid">

            {menu.map((food) => {
              const photo = menuPhotos.get(String(food.food_code));

              return (
                <article className="menu-card" key={food.food_code}>
                  <div className="menu-photo">
                    {photo ? (
                      <img src={photo} alt="" loading="lazy" decoding="async" />
                    ) : (
                      <UtensilsCrossed size={36} aria-hidden="true" />
                    )}
                  </div>

                  <div className="menu-card-details">
                    <span className="table-tag">CODE: {food.food_code}</span>
                    <h3>{food.food_name}</h3>

                    <div className="menu-card-footer">
                      <p>{money(food.price)}</p>
                      <span className={`badge ${food.available ? "served" : "cancelled"}`}>
                        {food.available ? "Available" : "Unavailable"}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}

          </section>

        )}

      </main>

    </div>

  );

}

export default App;
