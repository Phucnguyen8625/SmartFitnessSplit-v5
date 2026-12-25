import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { api, base } from "./api";

const empty = { messages: 0, notifications: 0 };

// A single socket per signed-in app. No chat contents travel on the feed channel.
export function useInbox(token, onExpired) {
  const [counts, setCounts] = useState(null);
  const [online, setOnline] = useState(false);
  const [signal, setSignal] = useState(0);
  const [feedSignal, setFeedSignal] = useState(0);
  const current = useRef(token), expired = useRef(onExpired);
  const sequence = useRef(0);
  current.current = token;
  expired.current = onExpired;

  const request = useCallback(async (path, body) => {
    try {
      return await api("community/" + path, body, token);
    } catch (error) {
      if (error.status === 401 && current.current === token && token) {
        current.current = "";
        expired.current(token, error);
      }
      throw error;
    }
  }, [token]);

  const refresh = useCallback(async () => {
    if (!token || token !== current.current) return;
    const seq = ++sequence.current;
    try {
      const data = await request("inbox");
      if (seq === sequence.current && token === current.current)
        setCounts((old) => old?.messages === data.messages &&
          old.notifications === data.notifications ? old : data);
    } catch {
      // Leave the last known count visible until the next reconnect or poll.
    }
  }, [request, token]);

  useEffect(() => {
    setCounts(null);
    setOnline(false);
    if (!token) return;
    let disposed = false, socket, retry, pending, privateEvent = false;
    function update(includeChat = true) {
      if (disposed || AppState.currentState === "background") return;
      if (includeChat) setSignal((v) => v + 1);
      refresh();
    }
    function connect() {
      if (disposed || AppState.currentState === "background") return;
      clearTimeout(retry);
      try {
        const ws = new WebSocket(base.replace(/^http/, "ws") + "/community-live");
        socket = ws;
        ws.onopen = () => {
          if (!disposed && socket === ws) ws.send(JSON.stringify({ token }));
        };
        ws.onmessage = (e) => {
          if (disposed || socket !== ws || current.current !== token) return;
          let message;
          try { message = JSON.parse(e.data); } catch { return; }
          const type = message?.type;
          if (type === "accountBlocked") {
            current.current = "";
            expired.current(token, { code: "ACCOUNT_BLOCKED", reason: message.reason, blockedUntil: message.blockedUntil });
            return;
          }
          if (type === "ready") setOnline(true);
          if (type === "changed") setFeedSignal((v) => v + 1);
          if (["message", "inbox", "ready"].includes(type)) privateEvent = true;
          if ((type === "changed" || privateEvent) && !pending) {
            pending = setTimeout(() => {
              pending = null;
              update(privateEvent);
              privateEvent = false;
            }, 160);
          }
        };
        ws.onerror = () => {};
        ws.onclose = (event) => {
          if (disposed || socket !== ws || current.current !== token) return;
          setOnline(false);
          if (event.code === 4003) {
            current.current = "";
            expired.current(token, { code: "ACCOUNT_BLOCKED" });
            return;
          }
          // A rejected handshake can mean the account was locked while offline.
          if (event.code === 1008) update(false);
          retry = setTimeout(connect, 6000);
        };
      } catch { retry = setTimeout(connect, 6000); }
    }
    refresh();
    connect();
    const poll = setInterval(update, 15000);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        update();
        if (!socket || socket.readyState > 1) connect();
      } else if (state === "background") {
        clearTimeout(retry);
        socket?.close();
      }
    });
    return () => {
      disposed = true;
      sequence.current++;
      clearInterval(poll);
      clearTimeout(pending);
      clearTimeout(retry);
      sub.remove();
      socket?.close();
    };
  }, [token, refresh]);
  return { counts: counts || empty, ready: !!counts, online, signal, feedSignal, request, refresh };
}
