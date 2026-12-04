
const { DatabaseSync } = require("node:sqlite");
const path = require("node:path");

// Create database
const db = new DatabaseSync(
  path.join(__dirname, "restaurant.db")
);

db.exec("PRAGMA foreign_keys = ON");

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS menu_items (
    food_code TEXT PRIMARY KEY,
    food_name TEXT NOT NULL,
    price INTEGER NOT NULL,
    available INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS table_devices (
    device_id TEXT PRIMARY KEY,
    table_number INTEGER UNIQUE NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id TEXT NOT NULL,
    food_code TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    unit_price INTEGER NOT NULL,
    status TEXT DEFAULT 'Pending',
    request_id TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,

    UNIQUE(device_id, request_id),

    FOREIGN KEY (device_id)
      REFERENCES table_devices(device_id),

    FOREIGN KEY (food_code)
      REFERENCES menu_items(food_code)
  );
`);

// Default food menu
const foods = [
  ["123", "Chicken Kottu", 850],
  ["124", "Noodles", 650],
  ["125", "Fried Rice", 750],
  ["126", "Egg Kottu", 600],
  ["127", "Coca Cola", 250],
  ["128", "Chicken Burger", 900],
  ["129", "Pizza", 1500]
];

// Insert menu items
const insertFood = db.prepare(`
  INSERT OR IGNORE INTO menu_items
  (food_code, food_name, price)
  VALUES (?, ?, ?)
`);

for (const food of foods) {
  insertFood.run(...food);
}

// Register restaurant tables
const insertDevice = db.prepare(`
  INSERT OR IGNORE INTO table_devices
  (device_id, table_number)
  VALUES (?, ?)
`);

for (let i = 1; i <= 10; i++) {
  const deviceId =
    "TABLE_" + String(i).padStart(2, "0");

  insertDevice.run(deviceId, i);
}

console.log("Database initialized successfully");

module.exports = db;
