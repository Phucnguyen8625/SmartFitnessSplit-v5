// Isolated walkthrough: no writes to any account or database.
const { defaults: c, maintain, rain, progress } = require("../src/fitness/engine");
const u = {
  gear: ["Tạ đơn", "Xà đơn", "Hồ bơi"],
  days: 4,
  plan: [],
  cursor: 0,
  targets: {},
  logs: [],
  notes: [],
  maxKg: 15,
};
function show(title) {
  console.log(title);
  console.table(u.plan.slice(0, 7));
}
maintain(u, "2026-12-14T08:00", c);
show("1. Khởi tạo 4 buổi");
maintain(u, "2026-12-14T23:00", c);
show("2. Bỏ lỡ thứ Hai • dời buổi tạ và bơi");
u.plan[1].status = "done";
rain(u, "2026-12-16", c, { rain: true, temp: 18 });
show("3. Thứ Tư 05:00 • mưa, đảo buổi bơi và thân dưới");
u.logs = [
  {
    date: "2026-12-15",
    type: "upper",
    rows: [
      {
        id: 4,
        name: "Đẩy vai",
        sets: 3,
        goal: 3,
        target: 8,
        reps: 8,
        kg: 8,
        rpe: 7,
      },
    ],
  },
];
progress(u, "2026-12-20", c);
console.log("4. Chủ nhật 23:00 • 3/3 hiệp, 8 kg, RPE 7");
console.table(u.notes);
