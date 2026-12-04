
const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
const db = require("./database");

// ==============================
// SERVER CONFIGURATION
// ==============================

const app = express();
const server = http.createServer(app);

const PORT = 5000;
const FRONTEND_URL = "http://localhost:5173";

const io = new Server(server, {
  cors: {
    origin: FRONTEND_URL
  }
});

app.use(cors({
  origin: FRONTEND_URL
}));

app.use(express.json({ limit: "10kb" }));

// ==============================
// SERVER STATUS
// ==============================

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Restaurant Backend is Running"
  });
});

// ==============================
// GET FOOD MENU
// ==============================

app.get("/api/menu", (req, res) => {

  const menu = db.prepare(`
    SELECT * FROM menu_items
    ORDER BY food_code
  `).all();

  res.json(menu);
});

// ==============================
// GET RESTAURANT TABLES
// ==============================

app.get("/api/tables", (req, res) => {

  const tables = db.prepare(`
    SELECT * FROM table_devices
    ORDER BY table_number
  `).all();

  res.json(tables);
});

// ==============================
// ORDER DETAILS QUERY
// ==============================

const orderQuery = `
  SELECT
    o.*,
    m.food_name,
    t.table_number,
    o.unit_price * o.quantity AS total_price

  FROM orders o

  JOIN menu_items m
    ON o.food_code = m.food_code

  JOIN table_devices t
    ON o.device_id = t.device_id
`;

// ==============================
// GET ALL ORDERS
// ==============================

app.get("/api/orders", (req, res) => {

  const orders = db.prepare(`
    ${orderQuery}
    ORDER BY o.id DESC
  `).all();

  res.json(orders);
});

// ==============================
// RECEIVE NEW ORDER
// ==============================

app.post("/api/orders", (req, res) => {

  const {
    deviceId,
    foodCode,
    requestId,
    quantity = 1
  } = req.body || {};

  // Validate input
  if (
    typeof deviceId !== "string" ||
    typeof foodCode !== "string" ||
    !/^[0-9]{3}$/.test(foodCode) ||
    typeof requestId !== "string" ||
    !requestId.trim() ||
    requestId.length > 100 ||
    quantity !== 1
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid order data"
    });
  }

  // Find registered device
  const device = db.prepare(`
    SELECT * FROM table_devices
    WHERE device_id = ?
  `).get(deviceId);

  if (!device) {
    return res.status(404).json({
      success: false,
      message: "Invalid device ID"
    });
  }

  // Prevent duplicate requests
  const existing = db.prepare(`
    ${orderQuery}
    WHERE o.device_id = ?
    AND o.request_id = ?
  `).get(deviceId, requestId);

  if (existing) {

    if (existing.food_code !== foodCode) {
      return res.status(409).json({
        success: false,
        message: "Request ID conflict"
      });
    }

    return res.json({
      success: true,
      duplicate: true,
      order: existing
    });
  }

  // Find food item
  const food = db.prepare(`
    SELECT * FROM menu_items
    WHERE food_code = ?
    AND available = 1
  `).get(foodCode);

  if (!food) {
    return res.status(404).json({
      success: false,
      message: "Invalid or unavailable food code"
    });
  }

  // Save order to database
  const result = db.prepare(`
    INSERT INTO orders (
      device_id,
      food_code,
      quantity,
      unit_price,
      request_id
    )
    VALUES (?, ?, ?, ?, ?)
  `).run(
    deviceId,
    foodCode,
    quantity,
    food.price,
    requestId
  );

  // Retrieve saved order
  const order = db.prepare(`
    ${orderQuery}
    WHERE o.id = ?
  `).get(Number(result.lastInsertRowid));

  // Send real-time notification
  io.emit("new-order", order);

  // Print order in terminal
  console.log("========================");
  console.log("NEW ORDER RECEIVED");
  console.log("Order ID:", order.id);
  console.log("Table:", order.table_number);
  console.log("Food Code:", order.food_code);
  console.log("Food:", order.food_name);
  console.log("Quantity:", order.quantity);
  console.log("Price: Rs.", order.total_price);
  console.log("========================");

  // Return success response
  res.status(201).json({
    success: true,
    message: "Order received successfully",
    order
  });
});

// ==============================
// UPDATE ORDER STATUS
// ==============================

app.patch("/api/orders/:id/status", (req, res) => {

  const id = Number(req.params.id);
  const { status } = req.body || {};

  const allowedStatuses = [
    "Pending",
    "Preparing",
    "Served",
    "Cancelled"
  ];

  if (
    !Number.isSafeInteger(id) ||
    id <= 0 ||
    !allowedStatuses.includes(status)
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid order ID or status"
    });
  }

  const result = db.prepare(`
    UPDATE orders
    SET status = ?
    WHERE id = ?
  `).run(status, id);

  if (result.changes === 0) {
    return res.status(404).json({
      success: false,
      message: "Order not found"
    });
  }

  const order = db.prepare(`
    ${orderQuery}
    WHERE o.id = ?
  `).get(id);

  io.emit("order-updated", order);

  res.json({
    success: true,
    message: "Order status updated",
    order
  });
});

// ==============================
// SOCKET.IO CONNECTION
// ==============================

io.on("connection", (socket) => {

  console.log("Reception dashboard connected");

  socket.on("disconnect", () => {
    console.log("Reception dashboard disconnected");
  });

});

// ==============================
// START BACKEND SERVER
// ==============================

server.listen(PORT, "127.0.0.1", () => {

  console.log("==============================");
  console.log("Restaurant Server Started");
  console.log("http://127.0.0.1:" + PORT);
  console.log("==============================");

});
