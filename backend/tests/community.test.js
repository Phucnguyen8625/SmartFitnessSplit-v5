const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs/promises"),
  os = require("node:os"),
  path = require("node:path");
test("Cộng đồng: hai tài khoản, ảnh/video, lọc, thích, bình luận, theo dõi, báo cáo, quyền và lưu bền", async (t) => {
  // A dot-prefixed parent directory must not hide authorized media files.
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), ".community-"));
  process.env.DB_FILE = path.join(dir, "data.db");
  process.env.COMMUNITY_MEDIA_DIR = path.join(dir, "media");
  process.env.ADMIN_KEY = "community-test";
  delete process.env.MYSQL_URL;
  const build = require("../server");
  let { app, db, community } = await build(),
    server = app.listen(0, "127.0.0.1");
  await require("node:events").once(server, "listening");
  let root = "http://127.0.0.1:" + server.address().port;
  const stopWs = community.attach(server);

  t.after(async () => {
    stopWs();
    await new Promise((r) => server.close(r));
    await db.close();
    await fs.rm(dir, { recursive: true, force: true });
  });
  async function fetcher(endpoint, token, body, status = 200, method) {
    const multipart = body instanceof FormData;
    const r = await fetch(root + endpoint, {
      method: method || (body === undefined ? "GET" : "POST"),
      headers: {
        Authorization: token ? "Bearer " + token : "",
        ...(multipart ? {} : { "Content-Type": "application/json" }),
      },
      body:
        body === undefined
          ? undefined
          : multipart
            ? body
            : JSON.stringify(body),
    });
    const x = await r.json();
    assert.equal(r.status, status, JSON.stringify(x));
    return x;
  }
  const sign = async (username) => {
    const ch = await fetcher("/api/challenge");
    return fetcher("/api/register", null, {
      username,
      password: "testPassword9",
      name: username,
      email: username + "@example.com",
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
    });
  };
  const a = await sign("fitness_a"),
    b = await sign("fitness_b"),
    p = "/api/community",
    admin = "community-test";
  await fetcher(p + "/feed", null, undefined, 401);
  const WS = require("ws"),
    events = require("node:events");
  const ws = new WS(root.replace("http:", "ws:") + "/community-live");
  await events.once(ws, "open");
  const ready = events.once(ws, "message");
  ws.send(JSON.stringify({ token: b.token }));
  assert.equal(JSON.parse((await ready)[0]).type, "ready");
  const change = events.once(ws, "message");
  const post = await fetcher(
    p + "/posts",
    a.token,
    { body: "Tập hôm nay" },
    201,
  );
  assert.equal(JSON.parse((await change)[0]).type, "changed");
  ws.close();
  await events.once(ws, "close");
  let feed = await fetcher(p + "/feed", b.token);
  assert.equal(feed.posts[0].author.username, "fitness_a");
  assert.equal(feed.posts[0].author.email, undefined);
  assert(!feed.posts[0].mine);
  await fetcher(p + "/posts/" + post.id + "/delete", b.token, {}, 403);
  await fetcher(p + "/posts/" + post.id + "/like", b.token, { like: true });
  await fetcher(p + "/posts/" + post.id + "/like", b.token, { like: true });
  await fetcher(
    p + "/posts/" + post.id + "/comments",
    b.token,
    { body: "Cố lên!" },
    201,
  );
  feed = await fetcher(p + "/feed", a.token);
  assert.equal(feed.posts[0].likes, 1);
  assert.equal(feed.posts[0].comments, 1);
  const c = await fetcher(p + "/posts/" + post.id + "/comments", a.token);
  assert.equal(c.comments[0].body, "Cố lên!");
  await fetcher(
    p + "/comments/" + c.comments[0].id + "/delete",
    a.token,
    {},
    403,
  );
  await fetcher(p + "/comments/" + c.comments[0].id + "/delete", b.token, {});
  await fetcher(p + "/members/" + a.id + "/follow", b.token, { follow: true });
  assert.equal(
    (await fetcher(p + "/feed?scope=following", b.token)).posts.length,
    1,
  );
  let fd = new FormData();
  fd.append("body", "Ảnh tập");
  fd.append(
    "media",
    new Blob(
      [
        Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
          "base64",
        ),
      ],
      { type: "image/png" },
    ),
    "test.png",
  );
  const image = await fetcher(p + "/posts", a.token, fd, 201);
  fd = new FormData();
  fd.append("body", "Video");
  const clip = Buffer.from(
    "00000018667479706d703432000000006d70343269736f6d",
    "hex",
  );
  fd.append("media", new Blob([clip], { type: "video/mp4" }), "test.mp4");
  const video = await fetcher(p + "/posts", b.token, fd, 201);
  feed = await fetcher(p + "/feed", a.token);
  const v = feed.posts.find((p) => p.id === video.id),
    im = feed.posts.find((p) => p.id === image.id);
  assert(v.mediaUrl && im.mediaUrl);
  const bare = await fetch(root + v.mediaUrl.split("?")[0]);
  assert.equal(bare.status, 401);
  const range = await fetch(root + v.mediaUrl, {
    headers: { Range: "bytes=0-7" },
  });
  assert.equal(range.status, 206);
  assert.equal((await range.arrayBuffer()).byteLength, 8);
  assert.equal(
    (await fetch(root + im.mediaUrl)).headers.get("content-type"),
    "image/png",
  );
  await fetcher(
    p + "/feed",
    new URL(root + v.mediaUrl).searchParams.get("ticket"),
    undefined,
    401,
  );
  fd = new FormData();
  fd.append("media", new Blob(["<svg>"], { type: "image/png" }), "fake.png");
  await fetcher(p + "/posts", a.token, fd, 400);
  await fetcher(p + "/posts/" + video.id + "/report", a.token, {
    reason: "Kiểm tra báo cáo",
  });
  const mod = await fetcher("/admin/api/community/posts", admin);
  const playback = await fetch(root + "/admin/api/community/media/" + video.id, {
    headers: { Authorization: "Bearer " + admin },
  });
  assert.equal(playback.status, 200);
  assert.deepEqual(Buffer.from(await playback.arrayBuffer()), clip);
  assert.equal(mod.posts[0].id, video.id);
  assert.equal(mod.posts[0].reports, 1);
  await fetcher("/admin/api/community/posts", a.token, undefined, 403);
  await fetcher("/admin/api/community/posts/" + video.id, admin, {
    action: "hide",
  });
  assert(
    !(await fetcher(p + "/feed", a.token)).posts.some((p) => p.id === video.id),
  );
  assert.equal((await fetch(root + v.mediaUrl)).status, 404);
  await fetcher("/admin/api/community/posts/" + video.id, admin, {
    action: "restore",
  });
  // Reopen actual persistent database. JWT survives inside process.
  await new Promise((r) => server.close(r));
  await db.close();
  ({ app, db } = await build());
  server = app.listen(0, "127.0.0.1");
  await require("node:events").once(server, "listening");
  root = "http://127.0.0.1:" + server.address().port;
  assert.equal((await fetcher(p + "/feed", a.token)).posts.length, 3);
  await fetcher("/admin/api/" + a.id + "/delete", admin, {}, 404);
  assert.equal((await fetcher(p + "/feed", b.token)).posts.length, 3);
  assert.equal(
    (await fs.readdir(path.join(dir, "media"))).filter((x) =>
      x.endsWith(".bin"),
    ).length,
    2,
  );
});
