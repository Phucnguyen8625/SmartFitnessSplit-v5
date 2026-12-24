// V3 reads member data from the relational tables. Keep snapshot names in workout_details
// so a deleted exercise does not invalidate the completed workout.
function tables(run) {
  async function insert(name, rows) {
    if (!rows.length) return;
    const placeholders = "(" + rows[0].map(() => "?").join(",") + ")";
    for (let i = 0; i < rows.length; i += 50) {
      const group = rows.slice(i, i + 50);
      await run(
        "INSERT INTO " +
          name +
          " VALUES " +
          group.map(() => placeholders).join(","),
        group.flat().map((x) => x ?? null),
      );
    }
  }
  async function catalog(c) {
    for (const t of [
      "exercise_equipment",
      "exercises",
      "muscle_groups",
      "articles",
      "cronjob_rules",
    ])
      await run("DELETE FROM " + t);
    await insert(
      "muscle_groups",
      c.groups.map((x, i) => [x, i]),
    );
    const items = (await run("SELECT name FROM equipment")).map((x) => x.name);
    for (const item of items)
      if (!c.equipment.includes(item))
        await run("DELETE FROM equipment WHERE name=?", [item]);
    for (const [i, x] of c.equipment.entries()) {
      if (items.includes(x))
        await run("UPDATE equipment SET seq=? WHERE name=?", [i, x]);
      else await insert("equipment", [[x, i]]);
    }
    await insert(
      "exercises",
      c.exercises.map((x) => [
        x.id,
        x.name,
        x.type,
        x.group,
        x.sets,
        x.reps,
        x.rest,
        x.kg,
        x.guide,
        +!!x.active,
        x.image || "",
      ]),
    );
    await insert(
      "exercise_equipment",
      c.exercises.flatMap((x) => x.gear.map((g, i) => [x.id, g, i])),
    );
    await insert(
      "articles",
      c.tips.map((s, i) => [i, s]),
    );
    await insert("cronjob_rules", [
      [
        1,
        +c.weather,
        +c.shift,
        +c.progress,
        c.cold,
        c.swimText,
        JSON.stringify(c.patterns),
      ],
    ]);
  }
  async function member(u, old) {
    const {
      id,
      username,
      email,
      name,
      phone,
      height,
      weight,
      days,
      maxKg,
      time,
      city,
      remind,
      blocked,
      password,
      salt,
      version,
      metrics = [],
      gear = [],
      plan = [],
      logs = [],
      notes = [],
      telegramHistory = [],
      weatherHistory = [],
      ...other
    } = u;
    const fields = [
      username,
      email,
      name,
      phone,
      height,
      weight,
      days,
      maxKg,
      time,
      city,
      +!!remind,
      +!!blocked,
      password,
      salt,
      version || 0,
      JSON.stringify(other),
    ].map((x) => x ?? null);
    if (!old) await insert("users", [[id, ...fields]]);
    else
      await run(
        "UPDATE users SET username=?,email=?,full_name=?,phone=?,height_cm=?,weight_kg=?,days_per_week=?,max_kg=?,workout_time=?,city=?,remind=?,blocked=?,password_hash=?,salt=?,session_version=?,automation_state=? WHERE id=?",
        [...fields, id],
      );
    async function replace(table, key, rows) {
      if (old && JSON.stringify(old[key]) === JSON.stringify(u[key]))
        return false;
      await run("DELETE FROM " + table + " WHERE user_id=?", [id]);
      await insert(
        table,
        rows.map((r) => [id, ...r]),
      );
      return true;
    }
    await replace(
      "body_metrics",
      "metrics",
      metrics.map((m, i) => [i, m.date, m.height, m.weight]),
    );
    await replace(
      "user_equipment",
      "gear",
      gear.map((g) => [g]),
    );
    await replace(
      "workout_schedules",
      "plan",
      plan.map((x) => [x.date, x.type, x.status]),
    );
    await replace(
      "notifications",
      "notes",
      notes.map((n, i) => [i, n.date, n.text]),
    );
    await replace(
      "telegram_history",
      "telegramHistory",
      telegramHistory.map((n, i) => [i, n.at, n.text, +n.ok, n.tries]),
    );
    await replace(
      "weather_logs",
      "weatherHistory",
      weatherHistory.map((n, i) => [
        i,
        n.at,
        n.city,
        n.source,
        n.temp,
        +n.rain,
      ]),
    );
    if (
      await replace(
        "workout_logs",
        "logs",
        logs.map((l) => [l.date, l.type, l.title]),
      )
    ) {
      await insert(
        "swimming_logs",
        logs
          .filter((l) => l.type === "swim")
          .map((l) => [id, l.date, l.meters, l.minutes]),
      );
      await insert(
        "feedback",
        logs
          .filter((l) => l.feedback)
          .map((l) => [id, l.date, l.feedback, +!!l.reviewed]),
      );
      await insert(
        "workout_details",
        logs.flatMap((l) =>
          l.rows.map((a, i) => [
            id,
            l.date,
            i,
            a.id,
            a.name,
            a.sets,
            a.reps,
            a.kg,
            a.rpe,
            a.goal,
            a.target,
          ]),
        ),
      );
    }
  }
  async function read() {
    const users = new Map(),
      sessions = new Map();
    const date = (x) =>
      typeof x === "string"
        ? x
        : new Date(x.getTime() - x.getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 10);
    for (const a of await run("SELECT * FROM users"))
      users.set(a.id, {
        ...JSON.parse(a.automation_state),
        id: a.id,
        username: a.username,
        email: a.email,
        name: a.full_name,
        phone: a.phone,
        height: a.height_cm,
        weight: a.weight_kg,
        days: a.days_per_week,
        maxKg: a.max_kg,
        time: a.workout_time,
        city: a.city,
        remind: !!a.remind,
        blocked: !!a.blocked,
        password: a.password_hash,
        salt: a.salt,
        version: a.session_version,
        metrics: [],
        gear: [],
        plan: [],
        logs: [],
        notes: [],
        weatherHistory: [],
        telegramHistory: [],
      });
    async function rows(table, order, fn) {
      for (const a of await run(
        "SELECT * FROM " + table + " ORDER BY " + order,
      ))
        fn(users.get(a.user_id), a);
    }
    await rows("user_equipment", "item", (u, a) => u.gear.push(a.item));
    await rows("body_metrics", "seq", (u, a) =>
      u.metrics.push({
        date: date(a.measured),
        weight: a.weight_kg,
        height: a.height_cm,
      }),
    );
    await rows("notifications", "seq", (u, a) =>
      u.notes.push({ date: date(a.sent_date), text: a.message_text }),
    );
    await rows("workout_schedules", "workout_date", (u, a) =>
      u.plan.push({
        date: date(a.workout_date),
        type: a.workout_type,
        status: a.workout_status,
      }),
    );
    await rows("weather_logs", "seq", (u, a) =>
      u.weatherHistory.push({
        at: a.observed,
        city: a.city,
        source: a.provider,
        temp: a.temperature,
        rain: !!a.rain,
      }),
    );
    await rows("telegram_history", "seq", (u, a) =>
      u.telegramHistory.push({
        at: a.attempted,
        text: a.message_text,
        ok: !!a.successful,
        tries: a.attempt_no,
      }),
    );
    const key = (a) => a.user_id + "/" + date(a.workout_date);
    await rows("workout_logs", "workout_date DESC", (u, a) => {
      const l = {
        date: date(a.workout_date),
        type: a.workout_type,
        title: a.title,
        meters: 0,
        minutes: 0,
        feedback: "",
        rows: [],
      };
      sessions.set(key(a), l);
      u.logs.push(l);
    });
    await rows("swimming_logs", "workout_date", (u, a) =>
      Object.assign(sessions.get(key(a)), {
        meters: a.meters,
        minutes: a.minutes,
      }),
    );
    await rows("feedback", "workout_date", (u, a) =>
      Object.assign(sessions.get(key(a)), {
        feedback: a.comment_text,
        reviewed: !!a.reviewed,
      }),
    );
    await rows("workout_details", "seq", (u, a) =>
      sessions
        .get(key(a))
        .rows.push({
          id: a.exercise_id,
          name: a.exercise_name,
          sets: a.sets_done,
          reps: a.reps,
          kg: a.kg,
          rpe: a.rpe,
          goal: a.sets_goal,
          target: a.reps_goal,
        }),
    );
    return users;
  }
  async function readConfig() {
    const [r] = await run("SELECT * FROM cronjob_rules WHERE id=1");
    if (!r) return null;
    const gear = await run("SELECT * FROM exercise_equipment ORDER BY seq");
    return {
      equipment: (await run("SELECT * FROM equipment ORDER BY seq")).map(
        (x) => x.name,
      ),
      groups: (await run("SELECT * FROM muscle_groups ORDER BY seq")).map(
        (x) => x.name,
      ),
      tips: (await run("SELECT * FROM articles ORDER BY seq")).map(
        (x) => x.content,
      ),
      progress: !!r.progress,
      weather: !!r.weather,
      shift: !!r.auto_shift,
      cold: r.cold,
      swimText: r.swim_text,
      patterns: JSON.parse(r.patterns),
      exercises: (await run("SELECT * FROM exercises ORDER BY id")).map(
        (e) => ({
          id: e.id,
          name: e.name,
          type: e.kind,
          group: e.muscle,
          gear: gear.filter((a) => a.exercise_id === e.id).map((a) => a.item),
          sets: e.sets_goal,
          reps: e.reps_goal,
          rest: e.rest_sec,
          guide: e.guide,
          kg: e.kg,
          active: !!e.active,
          image: e.image_data || "",
        }),
      ),
    };
  }
  return { member, catalog, read, readConfig };
}
module.exports = tables;
