const http = require("http"), fs = require("fs"), path = require("path");
const { WebSocketServer } = require("ws");
const html = fs.readFileSync(path.join(__dirname, "index.html"));
const srv = http.createServer((req, res) => {
  if (req.url.startsWith("/health")) { res.end("ok"); return; }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" });
  res.end(html);
});
const wss = new WebSocketServer({ server: srv, path: "/ws", maxPayload: 16384 });
const rooms = new Map();
let nid = 1;
const newCode = () => { let c; do { c = String(Math.floor(1000 + Math.random() * 9000)); } while (rooms.has(c)); return c; };
const send = (w, o) => { if (w && w.readyState === 1) w.send(JSON.stringify(o)); };
wss.on("connection", (ws, req) => {
  ws.on("error", () => {});
  const u = new URL(req.url, "http://x");
  if (u.searchParams.get("host")) {
    let c = u.searchParams.get("code"), room = c && rooms.get(c);
    if (room) { clearTimeout(room.timer); if (room.host && room.host !== ws) { try { room.host.close(); } catch (e) {} } room.host = ws; }
    else { c = newCode(); room = { host: ws, players: new Map(), state: null, timer: null }; rooms.set(c, room); }
    send(ws, { t: "room", code: c });
    for (const [cid, p] of room.players) if (p.last) send(ws, { t: "p", cid, d: p.last });
    ws.on("message", m => {
      let o; try { o = JSON.parse(m); } catch (e) { return; }
      if (o.t === "state") { room.state = o.d; const s = JSON.stringify({ t: "state", d: o.d }); for (const p of room.players.values()) if (p.ws.readyState === 1) p.ws.send(s); }
    });
    ws.on("close", () => {
      if (room.host !== ws) return;
      room.host = null;
      room.timer = setTimeout(() => { for (const p of room.players.values()) { try { p.ws.close(); } catch (e) {} } rooms.delete(c); }, 10 * 60 * 1000);
    });
  } else {
    const c = u.searchParams.get("r"), room = rooms.get(c);
    if (!room) { send(ws, { t: "nope" }); ws.close(); return; }
    const cid = nid++, p = { ws, last: null };
    room.players.set(cid, p);
    if (room.state) send(ws, { t: "state", d: room.state });
    ws.on("message", m => {
      let o; try { o = JSON.parse(m); } catch (e) { return; }
      if (o.t === "p" && o.d && typeof o.d === "object") { p.last = o.d; send(room.host, { t: "p", cid, d: o.d }); }
    });
    ws.on("close", () => { room.players.delete(cid); send(room.host, { t: "leave", cid }); });
  }
});
srv.listen(process.env.PORT || 3000, () => console.log("up"));
