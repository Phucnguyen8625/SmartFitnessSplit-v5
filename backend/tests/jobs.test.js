const test = require("node:test"),
  assert = require("node:assert/strict");
const { tick } = require("../src/fitness/jobs"),
  { services } = require("../src/fitness/integrations"),
  { maintain, defaults } = require("../src/fitness/engine");
async function fixture(t) {
  process.env.DB_FILE = ":memory:";
  delete process.env.MYSQL_URL;
  const db = await require("../src/database/store")();
  t.after(() => db.close());
  await db.update("user", (u) => {
    Object.assign(u, {
      email: "demo@example.com",
      username: "demo",
      city: "Hanoi",
      days: 4,
      gear: ["Hồ bơi"],
      cursor: 0,
      targets: {},
      metrics: [],
      maxKg: 20,
      plan: [],
      notes: [],
      logs: [],
      linked: true,
      chat: "123",
      remind: true,
      time: "18:30",
    });
    maintain(u, "2026-12-14T08:00", defaults);
  });
  return db;
}
test("Cron 23:00 dời buổi, 05:00 mưa đổi lịch đúng một lần", async (t) => {
  const db = await fixture(t),
    sent = [];
  const io = {
    enabled: true,
    send: async (u, s) => sent.push(s),
    weather: async () => ({ rain: true, temp: 22, source: "OpenWeather" }),
  };
  await tick(db, "2026-12-14T23:00", io);
  assert.equal(db.users.get("user").plan[1].type, "upper");
  await db.update("user", (u) => (u.plan[1].status = "done"));
  await tick(db, "2026-12-16T05:00", io);
  await tick(db, "2026-12-16T05:01", io);
  assert.equal(db.users.get("user").plan[2].type, "lower");
  assert.equal(sent.length, 2);
});
test("Cron Chủ nhật xét đủ hiệp và RPE, không tăng hai lần", async (t) => {
  const db = await fixture(t);
  await db.update("user", (u) => {
    for (const x of u.plan)
      if (x.date < "2026-12-21" && x.status === "pending") x.status = "done";
    u.logs = [
      {
        date: "2026-12-15",
        type: "upper",
        rows: [{ id: 1, goal: 3, sets: 3, target: 8, reps: 8, rpe: 6, kg: 8 }],
      },
    ];
  });
  for (const time of ["22:59", "23:00", "23:01"])
    await tick(db, "2026-12-20T" + time, { enabled: false });
  assert.equal(db.users.get("user").targets[1].kg, 9);
  assert.equal(db.users.get("user").notes.length, 1);
});
test("Nhắc chuẩn bị đồ bơi trước 30 phút, thử lại khi lỗi và không gửi trùng", async (t) => {
  const db = await fixture(t);
  await db.update("user", (u) => (u.plan[0].status = "done"));
  let calls = 0;
  const io = {
    enabled: true,
    weather: async () => ({ rain: false, temp: 28 }),
    send: async (u, text) => {
      assert.match(text, /kính/);
      if (++calls === 1) throw Error("timeout");
    },
  };
  for (const time of ["17:59", "18:00", "18:01", "18:02"])
    await tick(db, "2026-12-15T" + time, io);
  assert.equal(calls, 2);
  const u = db.users.get("user");
  assert.equal(u.lastTelegram.ok, true);
  assert.equal(u.notes.length, 1);
  assert.equal(u.delivery, null);
});
test("OpenWeather nhận đúng thành phố, độ C và nhận diện mưa", async () => {
  const io = services(
    { WEATHER_KEY: "fixture" },
    {
      get: async (url, { params }) => {
        assert.equal(params.q, "Hanoi");
        assert.equal(params.units, "metric");
        return { data: { main: { temp: 25 }, weather: [{ main: "Rain" }] } };
      },
    },
  );
  assert.equal((await io.weather("Hanoi")).rain, true);
});
test("Mất kết nối thời tiết giữ lịch và hẹn tra lại", async (t) => {
  const db = await fixture(t);
  await db.update("user", (u) => (u.plan[0].status = "done"));
  await tick(db, "2026-12-15T05:00", {
    weather: async () => {
      throw Error("timeout");
    },
  });
  const u = db.users.get("user");
  assert.equal(u.plan[1].type, "swim");
  assert.ok(u.retryAt > Date.now());
});
test("Telegram chỉ ghép cuộc trò chuyện riêng đúng mã, gửi tới ID đã xác nhận", async (t) => {
  const db = await fixture(t);
  await db.update("user", (u) => {
    u.linked = false;
    u.chat = "";
  });
  let list = [],
    received;
  const io = services(
    { BOT_TOKEN: "fixture" },
    {
      post: async (url, b) => {
        const method = url.split("/").at(-1);
        if (method === "sendMessage") received = b;
        return {
          data: {
            ok: true,
            result: method === "getMe" ? { username: "demo_bot" } : list,
          },
        };
      },
    },
  );
  const link = await io.pair("user");
  const cmd = "/start " + new URL(link).searchParams.get("start");
  function message(id, type, text) {
    return {
      update_id: id,
      message: { text, chat: { type, id }, from: { id } },
    };
  }
  list = [message(1, "private", "/start wrong"), message(2, "group", cmd)];
  await io.poll(db);
  assert.equal(db.users.get("user").linked, false);
  list = [message(3, "private", cmd), message(4, "private", cmd)];
  await io.poll(db);
  await io.send(db.users.get("user"), "demo");
  assert.deepEqual(received, { chat_id: "3", text: "demo" });
});
