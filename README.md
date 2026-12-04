# RESTRO local setup

The browser simulator sends orders over HTTPS through Cloudflare to the authenticated device gateway on port 5001. The gateway forwards valid orders to the Node server on port 5000. The server writes to SQLite, then emits a Socket.IO event for the dashboard on port 5173.

## Start the services

Use PowerShell and Node.js 22.13 or newer. Install [cloudflared for your platform](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) and make it available on your PATH. Run dependency installation from the repository root.

```powershell
npm.cmd --prefix backend ci
npm.cmd --prefix frontend ci
```

Generate a temporary 256-bit key from the repository root. This command creates the ignored gateway environment file and refuses to overwrite an existing one.

```powershell
node -e "require('node:fs').writeFileSync('backend/.env.gateway', 'DEVICE_KEY=' + require('node:crypto').randomBytes(32).toString('hex') + '\n', { flag: 'wx' })"
```

Run each of these commands in its own terminal from the repository root.

```powershell
node backend/server.js
node backend/gateway.js
npm.cmd --prefix frontend run dev -- --host localhost --port 5173 --strictPort
cloudflared tunnel --url http://127.0.0.1:5001 --protocol http2
```

Open the [reception dashboard](http://localhost:5173/) and leave **Live Orders** visible. Cloudflared prints a temporary `https://<host>.trycloudflare.com` URL. Wait for its registered connection and copy the hostname. Starting a new Quick Tunnel can assign a different hostname. Keep the gateway and tunnel terminals running while testing.

## Configure and run Wokwi

1. Open the [ESP32 browser project](https://wokwi.com/projects/482437220755502081) in an unsaved session. Copy the contents of `simulation/sketch.ino`, `simulation/diagram.json`, and `simulation/libraries.txt` into their corresponding editor tabs.
2. Add the following definitions at the top of the Wokwi sketch, before the includes. Use the hostname from the current tunnel, without the scheme or path, and the value after `DEVICE_KEY=` in `backend/.env.gateway`. For a local Arduino checkout, the same definitions can go in the ignored `simulation/secrets.h`.

   ```cpp
   #define RESTRO_GATEWAY_HOST "YOUR-TUNNEL.trycloudflare.com"
   #define RESTRO_DEVICE_KEY "YOUR_TEMPORARY_TEST_KEY"
   ```

3. Start the simulation and open its Serial Monitor. Press `D` for a credential-free probe. A healthy run logs Wi-Fi association, an assigned IP, DNS resolution, UTC time, a successful TCP connection to port 443, and an HTTPS 404 with the gateway's JSON response. The OLED displays **GATEWAY REACHED**.
4. Press `1`, `2`, `3`, then `#` on the simulated keypad. Expect HTTP 201 in Serial Monitor, a Chicken Kottu order on the dashboard without refreshing, and **ORDER ACCEPTED** with the food name, price and ID on the OLED.
5. If delivery is unconfirmed, restore connectivity and press `#` again in the same running simulation. The request ID is retained until a definitive result. A successful replay returns HTTP 200 and the original order ID. Restarting the simulation clears the in-memory pending order, so check the dashboard before entering it again.

Keep key-bearing sketch changes unsaved. The free Wokwi Public Gateway is intended for testing. Use a throwaway key and revoke it after testing by replacing the ignored gateway configuration and restarting the gateway. Stop the Quick Tunnel when done. Never push `.env.gateway`, `secrets.h`, or the SQLite files. Revoke any key previously included in a saved or shared Wokwi project.

## Check each layer

| Check | Expected result |
| --- | --- |
| `curl.exe -i http://127.0.0.1:5000/api/menu` | HTTP 200 with menu item 123, Chicken Kottu |
| `curl.exe -i http://127.0.0.1:5001/api/device/orders` | HTTP 404 with `Endpoint not available`, since GET is only used as a reachability check |
| Same GET through the current HTTPS tunnel hostname | Same gateway JSON response with a valid server certificate |
| POST through either gateway with a wrong key | HTTP 401 |
| Authenticated keypad order `999#` | HTTP 404, **Invalid Food Code**, and no new order |
| Replay the same device, food code and request ID after a confirmed order | HTTP 200 with `duplicate: true`, the same SQLite row ID, and no additional `new-order` event |
| Stop the Node backend while leaving the gateway and tunnel running, then press `123#` | Gateway HTTP 502 or 504. Restart the backend and press `#`. The serial request ID must remain the same, with one order confirmed |

The public endpoint accepts `POST /api/device/orders` with `Content-Type: application/json` and the `x-device-key` header. A valid request body is `{"deviceId":"TABLE_01","foodCode":"123","quantity":1,"requestId":"unique-request-id"}`. The backend uses the device and request ID as its idempotency key.

The ESP32 logs the connection stage and reports the TLS error separately from the HTTP status. An X.509 validation error calls for checking the UTC clock, hostname, and CA chain. An unexpected EOF alone does not identify which peer closed the connection or why. Compare the simulator's `D` probe with the same HTTPS request from the host PC. If DNS and TCP succeed but Wokwi alone fails during TLS, download the simulation's Wi-Fi capture before changing certificates or tunnel providers. Keep certificate verification enabled.

Use the repository's `diagram.json`, including its explicit 80 MHz simulator CPU limit. At Wokwi's default CPU cap, a packet capture showed that verified TLS received the server certificate but the connection closed about 12 seconds later. The simulated ESP32 sent its next handshake message after about 16 seconds. The higher CPU limit reduces the simulated time spent on certificate verification and key exchange. [Wokwi CPU frequency limit](https://docs.wokwi.com/guides/esp32#cpu-frequency-limit)

If Wokwi's toolbar reports an error connecting to `wss://netwi.wokwi.com/`, the browser's connection to Wokwi's public Internet gateway has failed before reaching Cloudflare. Stop and restart the simulation to open a new browser connection. Wait for the `[dhcp]` serial line before submitting the first order. If the WebSocket failure persists, the Cloudflare endpoint can still be checked independently with the HTTPS probe above.

A Quick Tunnel is temporary. A named Cloudflare Tunnel can provide a stable hostname if contributors have a domain configured with Cloudflare. It still routes through Wokwi's public Internet gateway and still needs the device authentication, rate limiting, and HTTPS validation. Use the same device-gateway-only origin if you switch.

## Verified integration run

With the 80 MHz diagram and verified HTTPS, the browser ESP32 submitted `123#` through the Quick Tunnel. The gateway forwarded the request and returned HTTP 201. SQLite stored order #1 for Chicken Kottu at Rs. 850, the dashboard showed it via Socket.IO without a refresh, and the OLED displayed the confirmation. An HTTPS replay of that request returned HTTP 200 with the same order ID, one SQLite row, and no extra order event. The public gateway also returned HTTP 401 for a wrong key and HTTP 404 for an unavailable code. A separate test with a disposable database verified a gateway error during a backend outage and successful submission of the same request after recovery.

[Wokwi ESP32 networking](https://docs.wokwi.com/guides/esp32-wifi) · [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)
