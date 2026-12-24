const { clock, maintain, rain, note, titles } = require("./engine");
const cron = require("node-cron");
const { live } = require("./integrations");
async function tick(db, now = clock(), io = live) {
  const [day, time] = now.split("T"),
    cities = new Map();
  for (const user of db.users.values()) {
    if (user.blocked) continue;
    try {
      let forecast;
      const today = user.plan.find((x) => x.date === day);
      if (
        db.config.weather &&
        time >= "05:00" &&
        time < user.time &&
        today?.type === "swim" &&
        today.status === "pending" &&
        user.weatherDay !== day &&
        (!user.retryAt || Date.now() > user.retryAt)
      ) {
        if (!cities.has(user.city))
          cities.set(user.city, await io.weather(user.city).catch(() => false));
        forecast = cities.get(user.city);
      }
      const saved = await db.update(user.id, (u, exists) => {
        if (!exists) throw Error("removed");
        if (u.blocked) return;
        const prev = u.notes[0];
        maintain(u, now, db.config);
        if (
          forecast &&
          user.city === u.city &&
          u.plan.some(
            (x) =>
              x.date === day && x.type === "swim" && x.status === "pending",
          )
        ) {
          rain(u, day, db.config, forecast);
          u.weatherDay = day;
          u.forecast = { ...forecast, at: now };
          (u.weatherHistory ??= []).unshift(u.forecast);
          delete u.retryAt;
        }
        if (forecast === false) u.retryAt = Date.now() + 900000;
        const x = u.plan.find((x) => x.date === day);
        const [h, m] = u.time.split(":").map(Number),
          [a, b] = time.split(":").map(Number),
          left = (h - a) * 60 + m - b;
        if (
          u.remind &&
          x?.status === "pending" &&
          left > 0 &&
          left <= 30 &&
          u.sent !== day
        ) {
          note(
            u,
            day,
            titles[x.type] +
              " lúc " +
              u.time +
              ". " +
              (x.type === "swim"
                ? db.config.swimText
                : "Chuẩn bị dụng cụ tập nhé!"),
          );
          u.sent = day;
        }
        if (!u.remind || !u.linked || u.delivery?.day !== day)
          u.delivery = null;
        if (u.remind && u.linked && io.enabled && prev !== u.notes[0]) {
          const text = u.notes
            .slice(
              0,
              prev && u.notes.includes(prev)
                ? u.notes.indexOf(prev)
                : u.notes.length,
            )
            .map((n) => n.text)
            .join("\n");
          u.delivery = { day, text: text.slice(0, 3800), tries: 0 };
        }
      });
      const task = saved.delivery;
      if (task && io.enabled && !saved.blocked && task.tries < 3) {
        let ok = false;
        try {
          await io.send(saved, task.text);
          ok = true;
        } catch {}
        await db.update(user.id, (u, exists) => {
          if (!exists) throw Error("removed");
          if (u.delivery?.text !== task.text) return;
          u.lastTelegram = { ok, at: now };
          (u.telegramHistory ??= []).unshift({
            ok,
            at: now,
            text: task.text,
            tries: task.tries + 1,
          });
          if (ok) u.delivery = null;
          else u.delivery.tries++;
        });
      }
    } catch (e) {
      console.warn("Tác vụ nền chưa hoàn tất", e.code || e.name);
    }
  }
  db.lastTick = now;
}
function schedule(db) {
  cron.schedule("* * * * *", () => tick(db), {
    timezone: "Asia/Ho_Chi_Minh",
    noOverlap: true,
  });
  if (live.enabled)
    cron.schedule(
      "*/8 * * * * *",
      () =>
        live
          .poll(db)
          .catch(() =>
            console.warn("Không thể ghép Telegram. Kiểm tra token và webhook."),
          ),
      { noOverlap: true },
    );
  return tick(db);
}
module.exports = { tick, schedule };
