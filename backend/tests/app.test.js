const test = require("node:test"),
  assert = require("node:assert/strict");
const {
  defaults: c,
  maintain,
  moves,
  rain,
  shift,
  progress,
  clock,
  add,
} = require("../src/fitness/engine");
function sample(days = 4, gear = ["Tạ đơn", "Xà đơn", "Hồ bơi"]) {
  const u = {
    gear,
    days,
    plan: [],
    cursor: 0,
    targets: {},
    logs: [],
    notes: [],
    maxKg: 15,
  };
  maintain(u, "2026-12-14T10:00", c);
  return u;
}
test("1–6 buổi, đúng số lượng qua ba chu kỳ, không trùng ngày", () => {
  for (let n = 1; n <= 6; n++) {
    const u = sample(n);
    for (let i = 0; i < 3; i++)
      assert.equal(
        u.plan.slice(i * 7, i * 7 + 7).filter((x) => x.status === "pending")
          .length,
        n,
      );
    assert.equal(new Set(u.plan.map((x) => x.date)).size, u.plan.length);
  }
});
test("4 buổi tại nhà + bơi", () => {
  const u = sample();
  assert.deepEqual(
    u.plan.slice(0, 7).map((x) => x.type),
    ["upper", "swim", "rest", "lower", "rest", "swim", "rest"],
  );
  assert.deepEqual(
    moves(u, "upper", c).map((x) => x.id),
    [1, 4, 6],
  );
});
test("Không dụng cụ vẫn có bài, loại bỏ bơi và bài yêu cầu ghế", () => {
  const u = sample(5, []);
  assert(!u.plan.some((x) => x.type === "swim"));
  for (const t of ["upper", "lower"]) {
    const a = moves(u, t, c);
    assert.equal(a.length, 3);
    assert(a.every((x) => !x.gear.length));
  }
});
test("23 giờ dời chuỗi đến ngày nghỉ và không lặp", () => {
  const u = sample();
  maintain(u, "2026-12-14T23:00", c);
  maintain(u, "2026-12-14T23:01", c);
  assert.deepEqual(
    u.plan.slice(0, 4).map((x) => x.type),
    ["upper", "upper", "swim", "lower"],
  );
  assert.equal(u.notes.length, 1);
  assert(!shift(u, "2026-12-14"));
});
test("Mưa hoặc lạnh đổi bơi và tạ một lần", () => {
  for (const w of [
    { rain: true, temp: 25 },
    { rain: false, temp: 16 },
  ]) {
    const u = sample();
    assert(!rain(u, "2026-12-15", c, { rain: false, temp: 24 }));
    assert(rain(u, "2026-12-15", c, w));
    assert.equal(u.plan[3].type, "swim");
    assert.equal(u.plan[1].type, "lower");
    assert(!rain(u, "2026-12-15", c, w));
  }
});
test("Chủ nhật xét toàn bộ hiệp, RPE, giới hạn kg, không tăng lặp", () => {
  const u = sample();
  const r = { goal: 3, sets: 3, reps: 10, target: 10, kg: 9, rpe: 7 };
  u.logs = [
    {
      date: "2026-12-19",
      type: "upper",
      rows: [
        { ...r, id: 1 },
        { ...r, id: 2, sets: 2 },
        { ...r, id: 3, rpe: 9 },
        { ...r, id: 4, kg: 0 },
        { ...r, id: 5, kg: 15 },
      ],
    },
  ];
  progress(u, "2026-12-20", c);
  progress(u, "2026-12-20", c);
  assert.deepEqual(
    Object.values(u.targets).map((x) => x.kg),
    [10, 9, 8, 0, 15],
  );
  assert.equal(u.targets[4].reps, 12);
});
test("API thật: JWT, hồ sơ, bơi, RPE, chặn ghi trùng, khóa tài khoản và lưu SQLite", async (t) => {
  process.env.DB_FILE =
    require("os").tmpdir() +
    "/fitness-" +
    require("crypto").randomUUID() +
    ".db";
  delete process.env.MYSQL_URL;
  process.env.ADMIN_KEY = "test-only";
  const build = require("../server"),
    { app, db } = await build();
  const server = app.listen(0, "127.0.0.1");
  await require("events").once(server, "listening");
  t.after(() => server.close());
  let token = "";
  async function call(
    path,
    body,
    status = 200,
    method = body ? "POST" : "GET",
  ) {
    const res = await fetch(
      "http://127.0.0.1:" + server.address().port + path,
      {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: body ? JSON.stringify(body) : undefined,
      },
    );
    const v = await res.json();
    assert.equal(res.status, status, JSON.stringify(v).slice(0, 160));
    return v;
  }
  await call("/api/me", null, 401);
  let ch = await call("/api/challenge");
  const p = {
    name: "A",
    username: "tester",
    email: "a@b.vn",
    password: "example7",
    weight: 60,
    height: 170,
    days: 4,
    maxKg: 15,
    gear: ["Hồ bơi"],
    city: "Hanoi",
    time: "18:30",
    proof: ch.proof,
    answer: ch.question
      .split(" + ")
      .map(Number)
      .reduce((a, b) => a + b),
  };
  const u = await call("/api/register", p);
  assert(!u.password);
  await call("/api/register", p, 400);
  token = (await call("/api/login", p)).token;
  const changed = await call("/api/password", {
    current: p.password,
    next: "sampleChanged9",
  });
  await call("/api/me", null, 401);
  token = changed.token;
  const me = await call("/api/profile", { ...p, weight: 64 }, 200, "PUT");
  assert.equal(me.metrics.length, 2);
  // Seed today's swim in the test fixture; admins cannot change member plans.
  await db.update(u.id, current => {
    const session = current.plan.find(x => x.date === clock().slice(0, 10));
    session.type = "swim";
    session.status = "pending";
  });
  const x = (await call("/api/me")).plan[0];
  const b = {
    date: x.date,
    type: "swim",
    rows: x.moves.map((e) => ({ ...e, rpe: 11 })),
    meters: 300,
    minutes: 15,
  };
  await call("/api/workout-logs", b, 400);
  b.rows.forEach((e) => (e.rpe = 6));
  assert.equal((await call("/api/workout-logs", b)).logs[0].meters, 300);
  await call("/api/workout-logs", b, 400);
  const other = await build();
  assert.equal(other.db.users.get(u.id).logs.length, 1);
  await call("/admin/api", null, 403);
  const tmp = token;
  token = "test-only";
  const beforeRetired = structuredClone(db.users.get(u.id));
  for (const action of ["profile", "swim", "rain", "calendar", "review", "hideHistory"])
    await call("/admin/api/" + u.id + "/" + action, {}, 404);
  assert.deepEqual(db.users.get(u.id), beforeRetired);
  await db.update(u.id, current => {
    current.telegramHistory = [{ at: "2026-12-18T09:00", tries: 1, ok: true, text: "Private workout reminder" }];
  });
  const admin = await call("/admin/api");
  assert.deepEqual(Object.keys(admin.users.find(a => a.id === u.id)).sort(),
    ["blocked", "email", "id", "name", "username"]);
  assert.deepEqual(admin.telegram, [{ at: "2026-12-18T09:00", tries: 1, ok: true }]);
  const exportResponse = await fetch("http://127.0.0.1:" + server.address().port + "/admin/api/export", {
    headers: { Authorization: "Bearer " + token }
  });
  assert.equal(exportResponse.status, 404);
  const accountPath = "/admin/api/" + u.id + "/account";
  const beforeAccount = structuredClone(db.users.get(u.id));
  await call(accountPath, { username: "bad username", name: "A", email: "a@b.vn" }, 400);
  await call(accountPath, { username: "tester", name: "A", email: "invalid" }, 400);
  const secondChallenge = await call("/api/challenge");
  const second = await call("/api/register", {
    ...p, username: "second", email: "other@example.com",
    proof: secondChallenge.proof,
    answer: secondChallenge.question.split(" + ").map(Number).reduce((a, b) => a + b),
  });
  await call(accountPath, { username: "second", name: "A", email: "a@b.vn" }, 409);
  await call(accountPath, { username: "tester", name: "A", email: second.email }, 409);
  token = tmp;
  await call(accountPath, { username: "newtester", name: "New name", email: "new@example.com" }, 403);
  token = "test-only";
  await call(accountPath, { username: "NewTester", name: "New name", email: "NEW@example.com",
    days: 1, weight: 100, gear: [] });
  const edited = db.users.get(u.id);
  assert.equal(edited.username, "newtester");
  assert.equal(edited.email, "new@example.com");
  assert.equal(edited.name, "New name");
  assert.equal(edited.version, beforeAccount.version + 1);
  for (const property of ["plan", "logs", "metrics", "gear", "days", "weight", "password", "salt"])
    assert.deepEqual(edited[property], beforeAccount[property]);
  token = tmp;
  await call("/api/me", null, 401);
  token = (await call("/api/login", { username: "newtester", password: "sampleChanged9" })).token;
  const nextToken = token;
  token = "test-only";
  await call("/admin/api", c, 200, "PUT");
  await call("/admin/api/" + u.id + "/block", {});
  token = nextToken;
  await call("/api/me", null, 401);
});
