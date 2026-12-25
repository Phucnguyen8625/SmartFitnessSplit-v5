const { WebSocketServer, WebSocket } = require("ws");
const jwt = require("jsonwebtoken");
module.exports = function liveCommunity(db, key) {
  let wss, timer, pending, tick;
  function verified(token) {
    try {
      const x = jwt.verify(token, key),
        u = db.users.get(x.sub);
      if (!x.scope && u && !u.blocked && u.version === x.version)
        return { id: u.id, version: u.version, expires: x.exp * 1000 };
    } catch {}
  }
  function ensureActive(ws) {
    const u = db.users.get(ws.viewer?.id);
    if (u?.blocked && ws.viewer.version === u.version - 1 && Date.now() < ws.viewer.expires) {
      // A close frame cannot carry a full Vietnamese reason. Send it privately first.
      ws.send(JSON.stringify({ type: "accountBlocked", reason: u.blockReason || "", blockedUntil: u.blockedUntil || null }));
      ws.close(4003, "ACCOUNT_BLOCKED");
    } else if (!u || u.blocked || u.version !== ws.viewer.version || Date.now() >= ws.viewer.expires)
      ws.close(1008, "Session expired");
    else return true;
    return false;
  }
  // Private events only invalidate the recipient's cache. Fetch data via the authenticated API.
  function notify(userId, type = "inbox") {
    if (!wss) return;
    for (const ws of wss.clients) {
      if (ws.viewer?.id !== userId || ws.readyState !== WebSocket.OPEN) continue;
      if (ensureActive(ws) && ws.bufferedAmount < 16384) ws.send(JSON.stringify({ type }));
    }
  }
  function broadcast() {
    if (!wss || pending) return;
    pending = setTimeout(() => {
      pending = null;
      for (const ws of wss.clients)
        if (ws.viewer && ws.readyState === WebSocket.OPEN && ensureActive(ws) && ws.bufferedAmount < 16384)
          ws.send('{"type":"changed"}');
    }, 180).unref();
  }
  function attach(server) {
    wss = new WebSocketServer({
      server,
      path: "/community-live",
      maxPayload: 8192,
      perMessageDeflate: false,
    });
    wss.on("connection", (ws) => {
      if (wss.clients.size > 200) {
        ws.close(1013, "Busy");
        return;
      }
      ws.alive = true;
      ws.on("error", () => {});
      ws.on("pong", () => (ws.alive = true));
      const deadline = setTimeout(() => {
        if (!ws.viewer) ws.close(1008, "Authentication required");
      }, 5000).unref();
      ws.on("close", () => clearTimeout(deadline));
      ws.on("message", (data) => {
        if (ws.viewer) {
          ws.close(1008, "Unexpected message");
          return;
        }
        try {
          const x = JSON.parse(data.toString());
          ws.viewer = verified(x.token);
        } catch {}
        if (!ws.viewer) {
          ws.close(1008, "Unauthorized");
          return;
        }
        clearTimeout(deadline);
        ws.send('{"type":"ready"}');
      });
    });
    timer = setInterval(() => {
      for (const ws of wss.clients) {
        if (!ws.alive) {
          ws.terminate();
          continue;
        }
        if (ws.readyState !== WebSocket.OPEN || (ws.viewer && !ensureActive(ws))) continue;
        ws.alive = false;
        ws.ping();
      }
    }, 30000).unref();
    wss.on("close", () => {
      clearInterval(timer);
      clearTimeout(pending);
      pending = null;
    });
    server.on("close", () => wss.close());
    return () => {
      for (const ws of wss.clients) ws.terminate();
      wss.close();
    };
  }
  return { broadcast, attach, notify };
};
