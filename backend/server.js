const fs = require("fs");
if (!process.env.NODE_TEST_CONTEXT && fs.existsSync(".env"))
  process.loadEnvFile();
const express = require("express"),
  jwt = require("jsonwebtoken"),
  crypto = require("crypto");
const { rateLimit } = require("express-rate-limit");
const {
  clock,
  add,
  maintain,
  shift,
  moves,
  titles,
} = require("./src/fitness/engine");
const { simulate, weatherNow } = require("./src/fitness/features");
const { schedule } = require("./src/fitness/jobs");
const { live } = require("./src/fitness/integrations");
const { unblock, blockExpiry } = require("./src/blocks");
const key = process.env.JWT_SECRET || crypto.randomBytes(48);
const hash = require("util").promisify(crypto.scrypt);
function blockedAccount(user) {
  return {
    code: "ACCOUNT_BLOCKED",
    error: "Tài khoản đã bị khóa",
    reason: user.blockReason || "",
    blockedUntil: user.blockedUntil || null,
  };
}
function check(ok, msg = "Dữ liệu không hợp lệ", status = 400) {
  if (!ok) throw Object.assign(Error(msg), { status });
}
function num(x, min, max, int = false) {
  const v = Number(x);
  check(
    String(x ?? "").trim() &&
      Number.isFinite(v) &&
      v >= min &&
      v <= max &&
      (!int || Number.isInteger(v)),
    "Cần nhập số từ " + min + " đến " + max,
  );
  return v;
}
function str(x, n = 80) {
  check(
    typeof x === "string" && x.trim() && x.trim().length <= n,
    "Kiểm tra lại trường văn bản (tối đa " + n + " ký tự).",
  );
  return x.trim();
}
function profile(u, b, c) {
  const p = {
    name: str(b.name),
    height: num(b.height, 50, 260),
    weight: num(b.weight, 10, 400),
    days: num(b.days, 1, 6, true),
    maxKg: num(b.maxKg, 0, 500),
    time: str(b.time),
    city: str(b.city),
    phone: String(b.phone || "").slice(0, 20),
    chat: u.chat || "",
    remind: !!b.remind,
  };
  check(
    /^([01]\d|2[0-2]):[0-5]\d$/.test(p.time) && p.time >= "00:30",
    "Giờ tập từ 00:30 đến 22:59 (HH:mm)",
  );
  check(/^\d{0,18}$/.test(p.chat), "Chat ID cá nhân chỉ gồm chữ số");
  check(
    Array.isArray(b.gear) && b.gear.every((x) => c.equipment.includes(x)),
    "Kiểm tra dụng cụ",
  );
  p.gear = [...new Set(b.gear)].sort();
  const day = clock().slice(0, 10);
  if (p.days !== u.days || String(p.gear) !== String(u.gear)) {
    const keep = u.plan.filter(
      (x) =>
        x.date < day ||
        (x.date === day && ["done", "missed"].includes(x.status)),
    );
    u.plan = keep;
    u.cursor = 0;
  }
  if (u.weight !== p.weight || u.height !== p.height)
    u.metrics.unshift({ date: day, weight: p.weight, height: p.height });
  if (p.city !== u.city) {
    delete u.forecast;
    delete u.weatherDay;
    delete u.retryAt;
  }
  if (!p.remind) u.delivery = null;
  Object.assign(u, p);
}
function validate(c) {
  for (const k of ["equipment", "groups", "tips", "exercises", "patterns"])
    check(Array.isArray(c[k]));
  for (const s of [...c.groups, ...c.equipment, ...c.tips, c.swimText])
    str(s, 600);
  check(c.equipment.includes("Hồ bơi"));
  for (const k of ["progress", "weather", "shift"])
    check(typeof c[k] === "boolean");
  num(c.cold, -50, 60);
  for (let i = 1; i <= 6; i++) {
    let p = c.patterns[i];
    check(
      typeof p === "string" &&
        /^[0-6]+$/.test(p) &&
        p.length === i &&
        new Set(p).size === i,
      "Sai mẫu lịch " + i + " ngày",
    );
  }
  check(new Set(c.exercises.map((x) => x.id)).size === c.exercises.length);
  for (const x of c.exercises) {
    check(
      Number.isSafeInteger(x.id) &&
        x.id > 0 &&
        ["upper", "lower", "swim"].includes(x.type) &&
        c.groups.includes(x.group) &&
        Array.isArray(x.gear) &&
        x.gear.every((g) => c.equipment.includes(g)),
    );
    str(x.name);
    str(x.guide, 1000);
    delete x.video;
    check(
      !x.image ||
        (typeof x.image === "string" &&
          x.image.length < 220000 &&
          /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(x.image)),
      "Ảnh JPEG vượt giới hạn",
    );
    x.kg = num(x.kg, 0, 500);
    x.sets = num(x.sets, 1, 50, true);
    x.reps = num(x.reps, 1, 500, true);
    x.rest = num(x.rest, 5, 600, true);
  }
  for (const type of ["upper", "lower", "swim"])
    check(
      c.exercises.some(
        (x) =>
          x.type === type &&
          x.active &&
          x.gear.every((g) => type === "swim" && g === "Hồ bơi"),
      ),
      "Giữ ít nhất một bài cơ bản mỗi loại",
    );
}
async function build() {
  const db = await require("./src/database/store")(),
    app = express();
  if (process.env.TRUST_PROXY_HOPS === "1") app.set("trust proxy", 1);
  app.use(express.json({ limit: "9mb" }));
  const community = await require("./src/community/community")(db, key);
  const expiry = blockExpiry(db, community.broadcast);
  await expiry.flush();
  app.use(["/api", "/admin/api", "/community-media"], async (q, r, next) => {
    await expiry.flush();
    next();
  });
  const cfg = () => db.config;
  const day = () => clock().slice(0, 10);
  const sign = (u) =>
    jwt.sign({ sub: u.id, version: u.version }, key, { expiresIn: "14d" });
  const publicMove = ({ image, ...x }) => ({
    ...x,
    photo: image
      ? "/api/images/" +
        x.id +
        "?v=" +
        crypto.createHash("sha256").update(image).digest("hex").slice(0, 12)
      : null,
  });
  app.get("/api/images/:id", (q, r) => {
    const e = cfg().exercises.find(
      (e) => e.active && e.id === Number(q.params.id),
    );
    if (!e?.image) return r.sendStatus(404);
    r.type("image/jpeg")
      .set("Cache-Control", "private,max-age=3600")
      .send(Buffer.from(e.image.split(",")[1], "base64"));
  });
  function state(u) {
    const byType = Object.fromEntries(
      Object.keys(titles).map((t) => [t, moves(u, t, cfg()).map(publicMove)]),
    );
    const {
      salt,
      password,
      version,
      chat,
      delivery,
      telegramHistory,
      weatherHistory,
      ...safe
    } = u;
    return {
      ...safe,
      telegramEnabled: live.enabled,
      today: day(),
      plan: u.plan
        .filter((x) => x.date >= day())
        .slice(0, 66)
        .map((x) => ({
          ...x,
          title: titles[x.type],
          moves: byType[x.type],
        })),
      past: u.plan.filter((x) => x.date < day()),
      swimText: cfg().swimText,
    };
  }
  app.get("/health", (q, r) => r.json({ ok: true, time: clock() }));
  app.get("/api/catalog", (q, r) =>
    r.json({
      equipment: cfg().equipment,
      tips: cfg().tips,
      exercises: cfg()
        .exercises.filter((x) => x.active)
        .map(publicMove),
    }),
  );
  app.use(
    ["/api/login", "/api/register", "/admin/api"],
    rateLimit({
      windowMs: 60000,
      limit: 40,
      message: { error: "Thử lại sau một phút" },
    }),
  );
  app.get("/api/challenge", (q, r) => {
    const a = crypto.randomInt(1, 10),
      b = crypto.randomInt(1, 10),
      nonce = crypto.randomUUID();
    r.json({
      question: a + " + " + b,
      proof: jwt.sign(
        {
          nonce,
          digest: crypto
            .createHmac("sha256", key)
            .update(nonce + (a + b))
            .digest("hex"),
        },
        key,
        { expiresIn: "15m" },
      ),
    });
  });
  app.post("/api/register", async (q, r) => {
    const b = q.body,
      username = str(b.username, 50).toLowerCase(),
      email = str(b.email, 160).toLowerCase();
    check(
      /^[a-z0-9_.-]{3,50}$/.test(username),
      "Tên đăng nhập từ 3 ký tự, không dấu và không khoảng trắng",
    );
    check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Email không hợp lệ");
    check(
      typeof b.password === "string" &&
        b.password.length >= 6 &&
        b.password.length <= 128,
      "Mật khẩu từ 6 đến 128 ký tự",
    );
    const proof = jwt.verify(b.proof || "", key);
    check(
      proof.digest ===
        crypto
          .createHmac("sha256", key)
          .update(proof.nonce + String(b.answer).trim())
          .digest("hex"),
      "Sai kết quả phép tính",
    );
    const salt = crypto.randomUUID(),
      password = (await hash(b.password, salt, 64)).toString("hex");
    const u = await db.update(crypto.randomUUID(), (u) => {
      check(
        ![...db.users.values()].some(
          (x) => x.email === email || x.username === username,
        ),
        "Tên đăng nhập hoặc email đã được sử dụng",
      );
      Object.assign(u, {
        username,
        email,
        password,
        salt,
        version: 0,
        plan: [],
        targets: {},
        metrics: [],
        logs: [],
        notes: [],
        cursor: 0,
      });
      if (clock().slice(11) >= "23:00") u.lateStart = day();
      profile(u, b, cfg());
      maintain(u, clock(), cfg());
    });
    r.json({ token: sign(u), ...state(u) });
  });
  app.post("/api/login", async (q, r) => {
    const name = str(q.body.username, 160).toLowerCase(),
      u = [...db.users.values()].find(
        (x) => x.username === name || x.email === name,
      );
    check(
      u &&
        crypto.timingSafeEqual(
          await hash(String(q.body.password), u.salt, 64),
          Buffer.from(u.password, "hex"),
        ),
      "Sai tài khoản hoặc mật khẩu",
    );
    await expiry.flush();
    const current = db.users.get(u.id);
    if (current?.blocked) return r.status(403).json(blockedAccount(current));
    check(current && current.password === u.password, "Vui lòng đăng nhập lại", 401);
    r.json({ token: sign(current) });
  });
  community.publicRoutes(app);
  app.get("/admin", (q, r) => r.sendFile("admin/index.html", { root: __dirname }));
  app.use("/admin/api", (q, r, next) => {
    check(
      process.env.ADMIN_KEY &&
        q.headers.authorization === "Bearer " + process.env.ADMIN_KEY,
      "Kiểm tra ADMIN_KEY trong backend/.env",
      403,
    );
    next();
  });
  community.adminRoutes(app);
  app.get("/admin/api", (q, r) =>
    r.json({
      config: cfg(),
      system: {
        today: day(),
        now: Date.now(),
        database: db.driver,
        weather: live.weatherName,
        telegram: live.enabled,
        tick: db.lastTick || null,
      },
      users: [...db.users.values()].map(
        ({ id, username, email, name, blocked, blockedUntil }) =>
          ({ id, username, email, name, blocked: !!blocked, blockedUntil: blockedUntil || null }),
      ),
      telegram: [...db.users.values()]
        .flatMap(u => (u.telegramHistory || []).map(({ at, tries, ok }) => ({ at, tries, ok })))
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, 100),
    }),
  );
  app.post("/admin/api/simulate", async (q, r) => {
    check(["rain", "shift", "progress", "remind"].includes(q.body.kind));
    r.json(await simulate(q.body.kind, cfg()));
  });
  app.post("/admin/api/weather", async (q, r) => {
    const city = str(q.body.city);
    try {
      r.json(await live.weather(city));
    } catch {
      r.status(502).json({
        error:
          "Không tra được thời tiết. Kiểm tra tên thành phố, mạng và khóa nếu có.",
      });
    }
  });
  app.put("/admin/api", async (q, r) => {
    validate(q.body);
    check(
      JSON.stringify(q.body).length < 7000000,
      "Kho ảnh tối đa 7 MB. Hãy thu nhỏ ảnh.",
    );
    await db.save(q.body);
    r.json({ ok: true });
  });
  app.post("/admin/api/:id/:action", async (q, r) => {
    const { id, action } = q.params;
    check(action === "block", "Thao tác không được hỗ trợ", 404);
    const updated = await db.update(id, (u, exists) => {
      check(exists);
      const { blocked, reason, durationMinutes = null } = q.body || {};
      check(typeof blocked === "boolean", "Cần chọn khóa hoặc mở khóa tài khoản");
      check(blocked !== !!u.blocked, "Trạng thái tài khoản đã thay đổi. Hãy tải lại danh sách.", 409);
      if (!blocked) return unblock(u);
      check(typeof reason === "string" && reason.trim() && reason.trim().length <= 300,
        "Vui lòng nhập lý do khóa tài khoản từ 1 đến 300 ký tự.");
      check(durationMinutes === null || (Number.isSafeInteger(durationMinutes) &&
        durationMinutes >= 1 && durationMinutes <= 525600),
        "Thời hạn khóa phải từ 1 phút đến 365 ngày.");
      u.blockReason = reason.trim();
      u.blockedUntil = durationMinutes === null ? null : new Date(Date.now() + durationMinutes * 60000).toISOString();
      u.blocked = true;
      u.version++;
    });
    expiry.schedule();
    community.broadcast();
    r.json({ ok: true, blockedUntil: updated.blockedUntil || null });
  });
  app.use("/api", (q, r, next) => {
    const token = jwt.verify((q.headers.authorization || "").slice(7), key),
      u = db.users.get(token.sub);
    // Only sessions invalidated by this block may read its reason.
    if (u?.blocked && token.version === u.version - 1)
      return r.status(401).json(blockedAccount(u));
    check(
      u && !u.blocked && token.version === u.version,
      "Vui lòng đăng nhập lại",
      401,
    );
    q.user = u;
    next();
  });
  community.userRoutes(app);
  const limit = rateLimit({
    windowMs: 60000,
    limit: 8,
    message: { error: "Vui lòng thử lại sau một phút" },
  });
  app.post("/api/telegram/link", limit, async (q, r) => {
    check(live.enabled, "Chưa cấu hình BOT_TOKEN trên laptop");
    try {
      r.json({ url: await live.pair(q.user.id) });
    } catch {
      r.status(502).json({
        error: "Không mở được bot. Kiểm tra token và mạng.",
      });
    }
  });
  app.get("/api/weather", async (q, r) => {
    const forecast = await weatherNow(q.user.city);
    r.json({ forecast });
  });
  app.post("/api/password", limit, async (q, r) => {
    const { current, next } = q.body;
    check(
      typeof current === "string" &&
        typeof next === "string" &&
        next.length >= 8 &&
        next.length <= 128 &&
        current !== next,
      "Mật khẩu mới cần 8–128 ký tự và khác mật khẩu cũ.",
    );
    const user = await db.update(q.user.id, async (u, exists) => {
      check(
        exists && !u.blocked && u.version === q.user.version,
        "Hãy đăng nhập lại",
        401,
      );
      check(
        crypto.timingSafeEqual(
          await hash(current, u.salt, 64),
          Buffer.from(u.password, "hex"),
        ),
        "Mật khẩu hiện tại chưa đúng",
      );
      u.salt = crypto.randomUUID();
      u.password = (await hash(next, u.salt, 64)).toString("hex");
      u.version++;
    });
    r.json({ token: sign(user) });
  });
  app.post("/api/telegram/test", limit, async (q, r) => {
    check(live.enabled && q.user.linked, "Mở bot, nhấn Start và đợi liên kết.");
    const text = "Smart Fitness Split • Đã kết nối Telegram thành công.";
    let ok = false;
    try {
      await live.send(q.user, text);
      ok = true;
    } catch {}
    await db.update(q.user.id, (u, exists) => {
      check(exists);
      (u.telegramHistory ??= []).unshift({ at: clock(), text, ok, tries: 1 });
    });
    check(ok, "Bot không gửi được tin thử.", 502);
    r.json({ ok });
  });
  const update = (fn) => async (q, r) => {
    const u = await db.update(q.user.id, async (u, exists) => {
      check(
        exists && !u.blocked && u.version === q.user.version,
        "Đăng nhập lại",
        401,
      );
      maintain(u, clock(), cfg());
      await fn(u, q.body);
      maintain(u, clock(), cfg());
    });
    r.json(state(u));
  };
  app.post(
    "/api/telegram/unlink",
    update((u) => {
      live.unlink(u.id);
      u.linked = false;
      u.chat = "";
      u.delivery = null;
    }),
  );
  app.get(
    "/api/me",
    update(() => {}),
  );
  app.put(
    "/api/profile",
    update((u, b) => profile(u, b, cfg())),
  );
  app.post(
    "/api/skip",
    update((u, b) =>
      check(b.date === day() && shift(u, day()), "Buổi tập không còn khả dụng"),
    ),
  );
  app.post(
    "/api/workout-logs",
    update((u, b) => {
      const x = u.plan.find((x) => x.date === day());
      check(
        x?.status === "pending" && x.date === b.date && x.type === b.type,
        "Lịch đã thay đổi, vui lòng tải lại",
      );
      const swim = x.type === "swim";
      const rows = moves(u, x.type, cfg()).map((e) => {
        check(Array.isArray(b.rows));
        const a = b.rows.find((y) => y.id === e.id);
        check(a, "Tải lại danh sách bài");
        return {
          name: e.name,
          id: e.id,
          goal: e.sets,
          target: e.reps,
          sets: num(a.sets, 0, e.sets, true),
          kg: swim ? 0 : num(a.kg, 0, u.maxKg),
          reps: num(a.reps, 1, 500, true),
          rpe: num(a.rpe, 1, 10, true),
        };
      });
      check(
        rows.some((a) => a.sets > 0),
        "Hãy ghi ít nhất 1 hiệp",
      );
      u.logs.unshift({
        date: x.date,
        type: x.type,
        title: titles[x.type],
        rows,
        meters: swim ? num(b.meters, 1, 100000) : 0,
        minutes: swim ? num(b.minutes, 0.01, 1440) : 0,
        feedback: String(b.feedback || "").slice(0, 500),
      });
      x.status = "done";
    }),
  );
  app.use((e, q, r, next) => {
    // A member can be blocked while an authenticated write is waiting in the queue.
    const current = q.user && db.users.get(q.user.id);
    if (e.status === 401 && current?.blocked && q.user.version === current.version - 1)
      return r.status(401).json(blockedAccount(current));
    const bad = e.name.includes("Token") || e.name === "JsonWebTokenError";
    if (!bad && !e.status) console.error(e.message);
    r.status(bad ? 401 : e.status || 500).json({
      error: bad
        ? "Phiên đã hết hạn, vui lòng thử lại"
        : e.status
          ? e.message
          : "Không thể xử lý yêu cầu",
    });
  });
  return { app, db, community };
}
if (require.main === module)
  build().then(({ app, db, community }) => {
    const server = app.listen(process.env.PORT || 3000, "0.0.0.0", () =>
      console.log(
        "Smart Fitness API • http://localhost:" +
          (process.env.PORT || 3000) +
          "/admin",
      ),
    );
    community.attach(server);
    console.log("Cơ sở dữ liệu:", db.driver, "• Thời tiết:", live.weatherName);
    schedule(db);
  });
module.exports = build;
