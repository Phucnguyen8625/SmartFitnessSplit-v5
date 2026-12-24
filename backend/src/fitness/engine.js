const titles = {
  upper: "Thân trên",
  lower: "Thân dưới",
  swim: "Bơi phục hồi",
  rest: "Nghỉ chủ động",
};
const defaults = {
  equipment: ["Tạ đơn", "Xà đơn", "Ghế điều chỉnh", "Dây kháng lực", "Hồ bơi"],
  groups: ["Ngực", "Lưng", "Chân", "Vai", "Mông", "Toàn thân"],
  patterns: ["", "0", "04", "025", "0135", "01245", "012345"],
  weather: true,
  shift: true,
  progress: true,
  cold: 19,
  swimText: "Nhớ mang kính, mũ bơi, đồ bơi và khăn tắm.",
  tips: ["Nhấn +1 hiệp để bắt đầu đếm ngược thời gian nghỉ."],
  exercises: [
    [
      "Kéo xà đơn",
      "upper",
      "Lưng",
      [1],
      5,
      90,
      "Kéo người có kiểm soát, tránh đung đưa.",
    ],
    [
      "Đẩy ngực trên ghế",
      "upper",
      "Ngực",
      [0, 2],
      10,
      90,
      "Tựa lưng vào ghế, đẩy hai tạ lên đều.",
    ],
    [
      "Kéo tạ một tay",
      "upper",
      "Lưng",
      [0],
      10,
      90,
      "Giữ lưng ổn định, kéo khuỷu tay về hông.",
    ],
    [
      "Đẩy vai tạ đơn",
      "upper",
      "Vai",
      [0],
      8,
      90,
      "Giữ cổ tay thẳng và đẩy tạ lên cao.",
    ],
    [
      "Kéo dây ngang",
      "upper",
      "Lưng",
      [3],
      12,
      60,
      "Kéo hai đầu dây sang hai bên ngang ngực.",
    ],
    [
      "Chống đẩy",
      "upper",
      "Ngực",
      [],
      10,
      60,
      "Giữ thân thẳng, hạ ngực rồi đẩy lên.",
    ],
    [
      "Nâng tay chữ Y",
      "upper",
      "Vai",
      [],
      10,
      60,
      "Nằm sấp, đưa tay hình chữ Y và nhấc nhẹ.",
    ],
    [
      "Kéo khuỷu tay nằm sấp",
      "upper",
      "Lưng",
      [],
      10,
      60,
      "Nằm sấp, kéo hai khuỷu tay về sát sườn.",
    ],
    [
      "Goblet squat",
      "lower",
      "Chân",
      [0],
      10,
      90,
      "Giữ tạ trước ngực, hạ hông rồi đứng dậy.",
    ],
    [
      "Deadlift tạ đơn",
      "lower",
      "Mông",
      [0],
      10,
      90,
      "Đẩy hông ra sau, giữ tạ gần chân.",
    ],
    [
      "Bước ngang với dây",
      "lower",
      "Mông",
      [3],
      12,
      60,
      "Giữ dây căng khi bước ngang từng bên.",
    ],
    [
      "Squat",
      "lower",
      "Chân",
      [],
      12,
      60,
      "Hạ hông như ngồi ghế, giữ bàn chân chạm sàn.",
    ],
    [
      "Nâng hông",
      "lower",
      "Mông",
      [],
      12,
      60,
      "Nằm ngửa co gối, nâng hông rồi hạ chậm.",
    ],
    [
      "Nhón gót",
      "lower",
      "Chân",
      [],
      15,
      60,
      "Đứng vững, nâng gót rồi hạ chậm.",
    ],
    [
      "Bơi ếch",
      "swim",
      "Toàn thân",
      [4],
      25,
      60,
      "Bơi nhẹ theo từng lượt, nghỉ giữa các lượt.",
    ],
    [
      "Bơi sải",
      "swim",
      "Toàn thân",
      [4],
      25,
      60,
      "Luân phiên tay, xoay đầu sang bên để hít vào.",
    ],
  ].map(([name, type, group, ids, reps, rest, guide], i) => ({
    id: i + 1,
    name,
    type,
    group,
    gear: ids.map(
      (j) =>
        ["Tạ đơn", "Xà đơn", "Ghế điều chỉnh", "Dây kháng lực", "Hồ bơi"][j],
    ),
    sets: 3,
    reps,
    rest,
    guide,
    active: true,
    kg: 0,
  })),
};
function clock(now = Date.now()) {
  return new Date(now + 7 * 3600000).toISOString().slice(0, 16);
}
function add(date, n) {
  return new Date(Date.parse(date) + 86400000 * n).toISOString().slice(0, 10);
}
function note(u, date, text) {
  u.notes.unshift({ date, text });
  u.notes.length = Math.min(50, u.notes.length);
}
function generate(u, date, c) {
  const offsets = c.patterns[u.days];
  for (let i = 0; i < 7; i++) {
    let type = "rest";
    if (offsets.includes(String(i))) {
      const seq = u.gear.includes("Hồ bơi")
        ? ["upper", "swim", "lower", "swim"]
        : ["upper", "lower"];
      type = seq[u.cursor++ % seq.length];
    }
    u.plan.push({
      date: add(date, i),
      type,
      status: type === "rest" ? "rest" : "pending",
    });
  }
}
function shift(u, d) {
  const i = u.plan.findIndex((x) => x.date === d && x.status === "pending");
  if (i < 0) return false;
  const j = u.plan.findIndex((x, k) => k > i && x.status === "rest");
  if (j < 0) return false;
  for (let k = j; k > i; k--)
    u.plan[k] = { ...u.plan[k - 1], date: u.plan[k].date };
  u.plan[i] = { date: d, type: u.plan[i].type, status: "missed" };
  note(u, d, titles[u.plan[i].type] + " đã dời sang " + add(d, 1) + ".");
  return true;
}
function rain(u, d, c, w) {
  const a = u.plan.find((x) => x.date === d);
  if (
    !a ||
    a.type !== "swim" ||
    a.status !== "pending" ||
    !c.weather ||
    !(w.rain || w.temp < c.cold)
  )
    return false;
  const b = u.plan.find(
    (x) =>
      x.date > d &&
      x.status === "pending" &&
      ["upper", "lower"].includes(x.type),
  );
  if (!b) return false;
  a.type = b.type;
  b.type = "swim";
  note(
    u,
    d,
    "Thời tiết không thuận lợi. Đổi sang " +
      titles[a.type] +
      ", bơi ngày " +
      b.date +
      ".",
  );
  return true;
}
function progress(u, end, c) {
  if (!c.progress || u.progressDate >= end) return;
  const entries = {};
  for (const l of u.logs.filter(
    (x) => x.date >= add(end, -6) && x.date <= end && x.type !== "swim",
  ))
    for (const r of l.rows) (entries[r.id] ??= []).push(r);
  for (const [id, rows] of Object.entries(entries)) {
    const r = rows[0],
      easy = rows.every(
        (x) => x.sets === x.goal && x.reps >= x.target && x.rpe <= 7,
      );
    const delta = rows.some((x) => x.rpe >= 9) ? -1 : easy ? 1 : 0;
    const kg = r.kg ? Math.min(u.maxKg, Math.max(0, r.kg + delta)) : 0;
    const reps = r.kg
      ? r.target
      : Math.max(1, Math.min(100, r.target + delta * 2));
    u.targets[id] = { kg, reps };
    if (delta)
      note(
        u,
        end,
        r.name + " · Mục tiêu mới " + (r.kg ? kg + " kg" : reps + " lần") + ".",
      );
  }
  u.progressDate = end;
}
function maintain(u, now, c) {
  const [d, t] = now.split("T");
  if (!u.plan.length) generate(u, d, c);
  else if (u.plan.at(-1).date <= d) generate(u, add(u.plan.at(-1).date, 1), c);
  // Bound catch-up cost after a long absence.
  if (u.plan.at(-1).date < add(d, -28)) {
    u.plan = [];
    generate(u, d, c);
  }
  while (u.plan.at(-1).date < add(d, 65))
    generate(u, add(u.plan.at(-1).date, 1), c);
  for (const x of [...u.plan]) {
    if (x.date > d || (x.date === d && t < "23:00")) break;
    if (c.shift && !(x.date === d && u.lateStart === d)) shift(u, x.date);
  }
  u.plan = u.plan.filter((x) => x.date >= add(d, -62));
  let sunday = add(d, -new Date(d).getUTCDay());
  if (sunday === d && t < "23:00") sunday = add(d, -7);
  progress(u, sunday, c);
}
function moves(u, type, c) {
  const list = c.exercises.filter(
    (x) =>
      x.active && x.type === type && x.gear.every((g) => u.gear.includes(g)),
  );
  // Prioritize available equipment and avoid duplicate muscle groups where possible.
  list.sort((a, b) => b.gear.length - a.gear.length);
  const picked = [];
  for (const e of list)
    if (!picked.some((x) => x.group === e.group)) picked.push(e);
  return [...new Set([...picked, ...list])]
    .slice(0, type === "swim" ? 2 : 3)
    .map((e) => ({
      ...e,
      ...u.targets[e.id],
      kg: Math.min(u.maxKg, u.targets[e.id]?.kg ?? e.kg),
    }));
}
module.exports = {
  defaults,
  titles,
  clock,
  add,
  maintain,
  moves,
  rain,
  shift,
  progress,
  note,
};
