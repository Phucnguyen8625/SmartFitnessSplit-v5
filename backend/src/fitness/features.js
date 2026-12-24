const { clock, add, titles, maintain, defaults } = require("./engine");
const { tick } = require("./jobs");
const { live } = require("./integrations");
const cache = new Map();
async function weatherNow(city) {
  let hit = cache.get(city);
  if (!hit || hit.end < Date.now()) {
    if (cache.size > 200) cache.clear();
    const data = live
      .weather(city)
      .then((w) => ({ ...w, at: clock() }))
      .catch(() => null);
    hit = { data, end: Date.now() + 900000 };
    cache.set(city, hit);
    data.then((v) => {
      if (!v) hit.end = Date.now() + 60000;
    });
  }
  return hit.data;
}
// Run the production cron function against an isolated account with deterministic inputs.
async function simulate(kind, config) {
  const c = structuredClone(config);
  const u = {
    id: "demo",
    username: "Demo",
    time: "18:30",
    days: 4,
    gear: ["Hồ bơi", "Tạ đơn"],
    plan: [],
    logs: [],
    notes: [],
    targets: {},
    maxKg: 15,
    cursor: 0,
    remind: true,
    linked: true,
    city: "Hanoi",
  };
  maintain(u, "2026-12-14T07:00", c);
  const swim = u.plan.find((x) => x.type === "swim");
  const first = u.plan.find((x) => x.type === "upper");
  const hour = {
    rain: swim.date + "T05:00",
    shift: first.date + "T23:00",
    progress: "2026-12-20T23:00",
    remind: swim.date + "T18:00",
  }[kind];
  if (!hour) throw Error("Kịch bản không hợp lệ");
  for (const x of u.plan)
    if (
      x.status === "pending" &&
      (x.date < hour.slice(0, 10) ||
        (kind === "progress" && x.date === hour.slice(0, 10)))
    )
      x.status = "done";
  if (kind === "progress")
    u.logs = [
      {
        date: first.date,
        type: "upper",
        rows: [
          {
            id: 4,
            name: "Đẩy vai",
            sets: 3,
            goal: 3,
            reps: 8,
            target: 8,
            rpe: 7,
            kg: 8,
          },
        ],
      },
    ];
  const out = [];
  const snapshot = () =>
    u.plan
      .filter((x) => x.date >= hour.slice(0, 10))
      .slice(0, 7)
      .map((x) => ({ date: x.date, label: titles[x.type], status: x.status }));
  const before = snapshot();
  await tick(
    {
      users: new Map([[u.id, u]]),
      config: c,
      update: async (id, f) => {
        await f(u, true);
        return u;
      },
    },
    hour,
    {
      enabled: true,
      weather: async () => ({
        rain: kind === "rain",
        temp: kind === "rain" ? 18 : 28,
        source: "Demo",
        city: "Hanoi",
      }),
      send: async (u, text) => out.push(text),
    },
  );
  return {
    hour,
    before,
    after: snapshot(),
    notes: u.notes,
    out,
    kg: u.targets[4]?.kg,
  };
}
async function workbook(users) {
  const Excel = require("exceljs"),
    wb = new Excel.Workbook();
  function sheet(title, keys, rows) {
    const s = wb.addWorksheet(title, {
      views: [{ state: "frozen", ySplit: 1 }],
    });
    s.addRow(keys);
    s.addRows(rows);
    s.columns.forEach((col, i) => {
      col.width = Math.min(
        45,
        Math.max(
          16,
          keys[i].length + 4,
          ...rows.slice(0, 300).map((x) => String(x[i] ?? "").length + 3),
        ),
      );
      col.alignment = { vertical: "middle", wrapText: true };
    });
    const h = s.getRow(1);
    h.height = 25;
    h.font = { bold: true, color: { argb: "FFDAF866" } };
    h.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF142124" },
    };
    s.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: keys.length },
    };
  }
  const all = (fn) =>
    users.flatMap((u) => fn(u).map((a) => [u.username, ...a]));
  sheet(
    "Thành viên",
    [
      "Tài khoản",
      "Họ tên",
      "Chiều cao (cm)",
      "Cân nặng (kg)",
      "Buổi mỗi tuần",
      "Buổi đã lưu",
      "Bơi (m)",
    ],
    users.map((u) => [
      u.username,
      u.name,
      u.height,
      u.weight,
      u.days,
      u.logs.length,
      u.logs.reduce((s, l) => s + l.meters, 0),
    ]),
  );
  sheet(
    "Lịch tập",
    ["Tài khoản", "Ngày", "Buổi", "Trạng thái"],
    all((u) => u.plan.map((x) => [x.date, titles[x.type], x.status])),
  );
  sheet(
    "Chi tiết",
    ["Tài khoản", "Ngày", "Bài", "Hiệp", "Số lần hoặc mét", "Tạ (kg)", "RPE"],
    all((u) =>
      u.logs.flatMap((l) =>
        l.rows.map((a) => [l.date, a.name, a.sets, a.reps, a.kg, a.rpe]),
      ),
    ),
  );
  sheet(
    "Bơi",
    ["Tài khoản", "Ngày", "Mét", "Phút"],
    all((u) =>
      u.logs
        .filter((l) => l.type === "swim")
        .map((l) => [l.date, l.meters, l.minutes]),
    ),
  );
  sheet(
    "Cơ thể",
    ["Tài khoản", "Ngày", "Chiều cao (cm)", "Cân nặng (kg)"],
    all((u) => u.metrics.map((m) => [m.date, m.height, m.weight])),
  );
  sheet(
    "Telegram",
    ["Tài khoản", "Lúc", "Nội dung", "Trạng thái"],
    all((u) =>
      (u.telegramHistory || []).map((n) => [
        n.at,
        n.text,
        n.ok ? "Đã gửi" : "Lỗi",
      ]),
    ),
  );
  return wb.xlsx.writeBuffer();
}
module.exports = { simulate, weatherNow, workbook };
