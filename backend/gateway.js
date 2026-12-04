
const express = require("express");
const crypto = require("node:crypto");
const path = require("node:path");

require("dotenv").config({
  path: path.join(__dirname, ".env.gateway")
});

const app = express();

const PORT = 5001;
const BACKEND_URL = "http://127.0.0.1:5000";
const DEVICE_KEY = process.env.DEVICE_KEY;

if (!DEVICE_KEY || DEVICE_KEY.length < 32) {
  throw new Error("Missing or invalid DEVICE_KEY");
}

// ==============================
// DEVICE AUTHENTICATION
// ==============================

function authenticateDevice(req, res, next) {

  const providedKey = Buffer.from(
    req.get("x-device-key") || ""
  );

  const expectedKey = Buffer.from(DEVICE_KEY);

  if (
    providedKey.length !== expectedKey.length ||
    !crypto.timingSafeEqual(providedKey, expectedKey)
  ) {
    console.warn("[device] rejected request: invalid device key");
    return res.status(401).json({
      success: false,
      message: "Unauthorized device"
    });
  }

  next();
}

// ==============================
// BASIC RATE LIMITING
// ==============================

let requestCount = 0;
let windowStart = Date.now();

function rateLimit(req, res, next) {

  if (Date.now() - windowStart >= 60000) {
    requestCount = 0;
    windowStart = Date.now();
  }

  requestCount++;

  if (requestCount > 30) {
    res.set("Retry-After", String(Math.ceil((windowStart + 60000 - Date.now()) / 1000)));
    return res.status(429).json({
      success: false,
      message: "Too many requests"
    });
  }

  next();
}

// ==============================
// RECEIVE ESP32 ORDERS
// ==============================

app.post(
  "/api/device/orders",

  authenticateDevice,
  rateLimit,
  express.json({ limit: "2kb" }),

  async (req, res) => {

    const {
      deviceId,
      foodCode,
      requestId,
      quantity = 1
    } = req.body || {};

    // Only Table 01 is authorized
    if (deviceId !== "TABLE_01") {
      return res.status(403).json({
        success: false,
        message: "Device not registered"
      });
    }

    // Validate order data
    if (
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

    try {

      // Forward order to local backend
      const response = await fetch(
        `${BACKEND_URL}/api/orders`,
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json"
          },

          body: JSON.stringify({
            deviceId,
            foodCode,
            requestId,
            quantity
          }),

          signal: AbortSignal.timeout(5000)
        }
      );

      if (response.status >= 500) {
        console.warn("[device] backend HTTP %d for request %j", response.status, requestId);
        return res.status(502).json({
          success: false,
          message: "Backend unavailable"
        });
      }

      const data = await response.json();

      console.log(
        "[device] %s code=%s request=%j HTTP %d order=%s",
        deviceId, foodCode, requestId, response.status, data.order?.id ?? "-"
      );

      return res.status(response.status).json(data);

    } catch (error) {
      const timedOut = error.name === "TimeoutError";
      console.warn("[device] upstream %s for request %j", error.cause?.code ?? error.name, requestId);

      return res.status(timedOut ? 504 : 502).json({
        success: false,
        message: timedOut ? "Backend timeout" : "Backend unavailable"
      });

    }

  }
);

// Block all other endpoints
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Endpoint not available"
  });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  const status = error.status === 413 ? 413 : error.status === 400 ? 400 : 500;
  if (status === 500) console.error("[device] unexpected error:", error.name);
  return res.status(status).json({
    success: false,
    message: {
      400: "Invalid JSON body",
      413: "Request body too large",
      500: "Gateway error"
    }[status]
  });
});

// Start device gateway
app.listen(PORT, "127.0.0.1", () => {

  console.log("============================");
  console.log("Device Gateway Started");
  console.log("http://127.0.0.1:" + PORT);
  console.log("Authentication Enabled");
  console.log("============================");

});
