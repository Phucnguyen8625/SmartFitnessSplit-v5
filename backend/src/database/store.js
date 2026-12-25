const fs = require("node:fs"),
  path = require("node:path"),
  tables = require("./relational"),
  { defaults } = require("../fitness/engine");
const backend = path.resolve(__dirname, "../..");
const readSql = (name) => fs.readFileSync(path.join(backend, "sql", name), "utf8");

async function open() {
  const file = path.join(backend, ".mysql.json");
  const options =
    process.env.MYSQL_URL ||
    (!process.env.NODE_TEST_CONTEXT && fs.existsSync(file)
      ? JSON.parse(fs.readFileSync(file, "utf8"))
      : null);
  // Docker shares only the database's public CA certificate with the API.
  // Keep the original local connection configuration when no CA is specified.
  const poolOptions = options && process.env.MYSQL_SSL_CA_FILE
    ? {
        ...(typeof options === "string" ? { uri: options } : options),
        ssl: {
          ca: fs.readFileSync(process.env.MYSQL_SSL_CA_FILE),
          rejectUnauthorized: true,
        },
      }
    : options;
  const db = options
    ? require("mysql2/promise").createPool(poolOptions)
    : new (require("node:sqlite").DatabaseSync)(
        process.env.DB_FILE || "fitness.db",
      );
  const connection =
    (c) =>
    async (sql, args = []) =>
      options
        ? (await (args.length ? c.execute(sql, args) : c.query(sql)))[0]
        : c.prepare(sql).all(...args);
  const run = connection(db);
  if (!options) await run("PRAGMA foreign_keys=ON");
  async function tx(fn) {
    const c = options ? await db.getConnection() : db,
      exec = connection(c);
    try {
      await exec("BEGIN");
      const v = await fn(exec, tables(exec));
      await exec("COMMIT");
      return v;
    } catch (e) {
      await exec("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      if (options) c.release();
    }
  }
  for (const f of ["schema.sql", "relational.sql"])
    for (const stmt of readSql(f).split(";"))
      if (stmt.trim()) await run(stmt);
  const decode = (x) => (typeof x === "string" ? JSON.parse(x) : x);
  // One transaction for the V2 import. The row in cronjob_rules marks a committed migration.
  let config = await tables(run).readConfig();
  if (!config) {
    for (const [, name] of readSql("relational.sql")
      .matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)) {
      if ((await run("SELECT 1 FROM " + name + " LIMIT 1")).length)
        throw Error(
          "Bảng " +
            name +
            " đã có dữ liệu ngoài cấu trúc V2. Dừng chuyển để bảo vệ dữ liệu.",
        );
    }
    const legacy = (await run("SELECT profile FROM accounts")).map((x) =>
      decode(x.profile),
    );
    const cfg =
      decode(
        (await run("SELECT config FROM settings WHERE id=1"))[0]?.config,
      ) || structuredClone(defaults);
    for (const e of cfg.exercises) delete e.video;
    cfg.equipment = [
      ...new Set([...cfg.equipment, ...legacy.flatMap((u) => u.gear || [])]),
    ];
    await tx(async (exec, t) => {
      await t.catalog(cfg);
      for (const u of legacy) {
        if (!u.weatherHistory && u.forecast) u.weatherHistory = [u.forecast];
        await t.member(u);
      }
      const copy = await t.read();
      if (
        copy.size !== legacy.length ||
        legacy.some((u) =>
          ["plan", "logs", "metrics", "notes", "gear"].some(
            (k) => copy.get(u.id)[k].length !== (u[k] || []).length,
          ),
        )
      )
        throw Error("Đối chiếu dữ liệu cũ thất bại");
    });
    config = await tables(run).readConfig();
  }
  for (const stmt of readSql("community.sql")
    .split(";"))
    if (stmt.trim()) await run(stmt);
  const users = await tables(run).read();
  const lifecycle = new AbortController();
  let queue = Promise.resolve();
  function edit(fn) {
    const result = queue.then(fn);
    queue = result.catch(() => {});
    return result;
  }
  return {
    users,
    communityRead(fn) {
      return edit(() => fn(run));
    },
    communityWrite(fn) {
      return edit(() => tx(fn));
    },
    signal: lifecycle.signal,
    close() {
      lifecycle.abort();
      return options ? db.end() : db.close();
    },
    driver: options ? "MySQL" : "SQLite",
    get config() {
      return config;
    },
    update(id, fn) {
      return edit(async () => {
        const old = users.get(id),
          u = structuredClone(old || { id });
        await fn(u, !!old);
        const data = JSON.stringify(u);
        if (data !== JSON.stringify(old)) {
          await tx(async (exec, t) => {
            await t.member(u, old);
            if (u.blocked && !old?.blocked)
              await exec("UPDATE community_member_reports SET reviewed_at=? WHERE target_id=? AND reviewed_at IS NULL",
                [new Date().toISOString(), id]);
            // Atomic compatibility copy for existing v_* views and SQLite → MySQL export.
            await exec(
              old
                ? "UPDATE accounts SET username=?,email=?,profile=? WHERE id=?"
                : "INSERT INTO accounts(username,email,profile,id) VALUES(?,?,?,?)",
              [u.username, u.email, data, id],
            );
          });
          users.set(id, u);
        }
        return u;
      });
    },
    remove(id) {
      return edit(async () => {
        const files = await tx(async (exec) => {
          const rows = await exec(
            "SELECT id FROM community_posts WHERE user_id=? AND media_type IS NOT NULL",
            [id],
          );
          await exec("DELETE FROM users WHERE id=?", [id]);
          await exec("DELETE FROM accounts WHERE id=?", [id]);
          return rows.map((p) => p.id);
        });
        users.delete(id);
        return files;
      });
    },
    save(c) {
      return edit(async () => {
        if (
          [...users.values()].some((u) =>
            u.gear.some((g) => !c.equipment.includes(g)),
          )
        )
          throw Object.assign(Error("Dụng cụ đang được thành viên sử dụng"), {
            status: 400,
          });
        await tx(async (exec, t) => {
          await t.catalog(c);
          await exec("REPLACE INTO settings(id,config) VALUES(1,?)", [
            JSON.stringify(c),
          ]);
        });
        config = c;
      });
    },
  };
}
module.exports = open;
