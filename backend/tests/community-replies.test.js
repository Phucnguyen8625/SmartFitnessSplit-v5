const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { once } = require("node:events");
const { DatabaseSync } = require("node:sqlite");

test("Comment replies: upgrade, nesting, ownership, visibility, persistence and deletion", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "community-replies-"));
  const filename = path.join(dir, "data.db");
  process.env.DB_FILE = filename;
  process.env.COMMUNITY_MEDIA_DIR = path.join(dir, "media");
  delete process.env.MYSQL_URL;
  const build = require("../server");
  const root = "/api/community";
  let server, db, base;
  async function start() {
    const built = await build();
    db = built.db;
    server = built.app.listen(0, "127.0.0.1");
    await once(server, "listening");
    base = "http://127.0.0.1:" + server.address().port;
  }
  async function stop() {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (db) await db.close();
    server = db = undefined;
  }
  t.after(async () => { await stop(); await fs.rm(dir, { recursive: true, force: true }); });
  await start();
  async function request(url, token, body, status = 200) {
    const r = await fetch(base + url, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json", Authorization: token ? "Bearer " + token : "" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const result = await r.json();
    assert.equal(r.status, status, JSON.stringify(result));
    return result;
  }
  async function sign(username) {
    const ch = await request("/api/challenge");
    return request("/api/register", null, {
      username, password: "testPassword9", name: username, email: username + "@example.com",
      weight: 60, height: 170, days: 4, maxKg: 15, gear: [], city: "Hanoi", time: "18:30",
      proof: ch.proof, answer: ch.question.split(" + ").map(Number).reduce((a, b) => a + b),
    });
  }
  const a = await sign("reply_test_a"), b = await sign("reply_test_b");
  const post = await request(root + "/posts", a.token, { body: "Original post" }, 201);
  const other = await request(root + "/posts", a.token, { body: "Other post" }, 201);
  const comments = root + "/posts/" + post.id + "/comments";
  const original = await request(comments, b.token, { body: "Original comment" }, 201);

  // Simulate a database created before the new relation table existed.
  await stop();
  const old = new DatabaseSync(filename);
  old.exec("DROP TABLE community_comment_replies");
  old.close();
  await start();
  assert.equal((await request(comments + "?threaded=1", a.token)).comments[0].id, original.id);

  const response = await request(comments, a.token, { body: "First reply", parentId: original.id }, 201);
  assert.equal(response.rootId, original.id);
  const nested = await request(comments, b.token, { body: "Reply to a reply", parentId: response.id }, 201);
  assert.equal(nested.rootId, original.id);
  await request(root + "/posts/" + other.id + "/comments", a.token, { body: "Cross-post reply", parentId: original.id }, 404);
  await request(comments, a.token, { body: "Bad parent", parentId: "unknown" }, 404);
  await request(root + "/comments/" + response.id + "/delete", b.token, {}, 403);

  let top = await request(comments + "?threaded=1", a.token);
  assert.equal(top.comments.length, 1);
  assert.equal(top.comments[0].replyCount, 2);
  let replies = await request(comments + "?rootId=" + original.id, b.token);
  assert.equal(replies.comments.length, 2);
  const child = replies.comments.find((c) => c.id === nested.id);
  assert.equal(child.parentId, response.id);
  assert.equal(child.replyTo.name, "reply_test_a");
  assert.equal(child.rootId, original.id);
  assert.equal((await request(comments, a.token)).comments.length, 3);
  const feed = await request(root + "/feed", a.token);
  assert.equal(feed.posts.find((p) => p.id === post.id).comments, 3);

  await stop();
  await start();
  assert.equal((await request(comments + "?rootId=" + original.id, a.token)).comments.length, 2);
  await request(root + "/comments/" + response.id + "/delete", a.token, {});
  replies = await request(comments + "?rootId=" + original.id, a.token);
  assert.equal(replies.comments.length, 1);
  assert.equal(replies.comments[0].id, nested.id);
  assert.equal(replies.comments[0].parentId, null);
  assert.equal(replies.comments[0].replyTo, null);
  await request(root + "/comments/" + original.id + "/delete", b.token, {});
  top = await request(comments + "?threaded=1", a.token);
  assert.equal(top.comments.length, 1);
  assert.equal(top.comments[0].id, nested.id);
  assert.equal(top.comments[0].rootId, nested.id);
  assert.equal(top.comments[0].replyCount, 0);
  await request(comments + "?rootId=" + original.id, a.token, undefined, 404);
});
