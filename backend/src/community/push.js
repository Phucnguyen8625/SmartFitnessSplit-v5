const axios = require("axios");

module.exports = function messagePush({ db, active, check, read, write }) {
  async function register(q, r) {
    const token = q.body?.token;
    check(typeof token === "string" && token.length <= 255 &&
      /^(Expo|Exponent)PushToken\[[\w-]+\]$/.test(token), "Token thiết bị không hợp lệ");
    await write(async (run) => {
      active(q);
      if (q.body.remove === true) {
        await run("DELETE FROM community_push_devices WHERE token=? AND user_id=?", [token, q.user.id]);
        return;
      }
      // A shared phone belongs to the most recently signed-in account.
      await run("DELETE FROM community_push_devices WHERE token=?", [token]);
      await run(`INSERT INTO community_push_devices(token,user_id,session_version,updated_at)
        VALUES(?,?,?,?)`, [token, q.user.id, q.user.version, new Date().toISOString()]);
    });
    r.json({ ok: true });
  }

  async function send(id) {
    const devices = await read((run) => run(
      "SELECT token,updated_at,session_version FROM community_push_devices WHERE user_id=?", [id]));
    const user = db.users.get(id);
    if (!user || user.blocked) return;
    const valid = devices.filter(d => d.session_version === user.version);
    for (let i = 0; i < valid.length; i += 100) {
      const batch = valid.slice(i, i + 100);
      const { data } = await axios.post("https://exp.host/--/api/v2/push/send",
        batch.map(({ token }) => ({
          to: token, title: "Smart Fitness Split", body: "Bạn có tin nhắn mới",
          sound: "default", channelId: "messages", priority: "high",
          data: { kind: "message" },
        })), { timeout: 8000 });
      for (const [index, ticket] of data.data.entries()) {
        if (ticket.status !== "error") continue;
        if (ticket.details?.error === "DeviceNotRegistered") {
          const device = batch[index];
          await write(run => run(
            "DELETE FROM community_push_devices WHERE token=? AND user_id=? AND updated_at=?",
            [device.token, id, device.updated_at]));
        } else console.warn("Expo push:", ticket.details?.error || "error");
      }
    }
  }
  return { register, send };
};
