const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { randomUUID } = require("node:crypto");
const path = require("node:path");
const fs = require("node:fs/promises");
const os = require("node:os");
const WebSocket = require("ws");

async function setup(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), ".fitness-inbox-"));
  process.env.DB_FILE = path.join(dir, "inbox.db");
  process.env.COMMUNITY_MEDIA_DIR = path.join(dir, "media");
  process.env.ADMIN_KEY = "admin-test";
  delete process.env.MYSQL_URL;
  const build = require("../server");
  let server, closeWs, db, url;
  async function start() {
    const instance = await build();
    db = instance.db;
    server = instance.app.listen(0, "127.0.0.1");
    await once(server, "listening");
    url = "http://127.0.0.1:" + server.address().port;
    closeWs = instance.community.attach(server);
  }
  async function stop() {
    closeWs();
    await new Promise((resolve) => server.close(resolve));
    await db.close();
  }
  await start();
  t.after(async () => { await stop(); await fs.rm(dir, { recursive: true, force: true }); });
  async function request(account, endpoint, data, expected = 200) {
    const res = await fetch(url + (endpoint.startsWith("/") ? endpoint : "/api/community/" + endpoint), {
      method: data === undefined ? "GET" : "POST",
      headers: { Authorization: "Bearer " + (account?.token || ""), "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const result = await res.json();
    assert.equal(res.status, expected, endpoint + ": " + JSON.stringify(result));
    return result;
  }
  async function register(username) {
    const ch = await request(null, "/api/challenge");
    return request(null, "/api/register", {
      username, name: username, email: username + "@example.com", password: "localTest123",
      height: 170, weight: 65, maxKg: 12, days: 3, gear: [], city: "Hanoi", time: "18:30",
      proof: ch.proof, answer: ch.question.split(" + ").map(Number).reduce((x, y) => x + y),
    });
  }
  async function listen(account) {
    const ws = new WebSocket(url.replace("http:", "ws:") + "/community-live");
    await once(ws, "open");
    const ready = once(ws, "message");
    ws.send(JSON.stringify({ token: account.token }));
    assert.equal(JSON.parse((await ready)[0]).type, "ready");
    return ws;
  }
  return { a: await register("test_alpha"), b: await register("test_bravo"),
    c: await register("test_charlie"), request, listen, seed: (fn) => db.communityWrite(fn),
    getAvatar: (account, owner, key) => fetch(url + "/api/avatars/" + owner.id + "/" + key, {
      headers: account ? { Authorization: "Bearer " + account.token } : {},
    }),
    restart: async () => { await stop(); await start(); } };
}

test("Ảnh đại diện riêng từng tài khoản, lưu bền và hiển thị trong cộng đồng, tin nhắn", async t => {
  const sharp = require("sharp");
  const { a, b, request, getAvatar, restart } = await setup(t);
  const image = (await sharp({ create: { width: 500, height: 400, channels: 3, background: "#238559" } })
    .png().toBuffer()).toString("base64");
  const before = await request(a, "/api/me");
  await request(null, "/api/avatar", { image }, 401);
  const { avatarId } = await request(a, "/api/avatar", { image, userId: b.id });
  assert.ok(avatarId);
  assert.equal((await request(b, "/api/me")).avatarId, undefined);
  assert.equal((await getAvatar(null, a, avatarId)).status, 401);
  assert.equal((await getAvatar(b, b, avatarId)).status, 404);
  const res = await getAvatar(b, a, avatarId);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "image/jpeg");
  const meta = await sharp(Buffer.from(await res.arrayBuffer())).metadata();
  assert.deepEqual([meta.width, meta.height, meta.format], [320, 320, "jpeg"]);
  await request(a, "/api/avatar", {}, 400);
  await request(a, "/api/avatar", { image: "/9j/AA==" }, 400);
  await request(a, "/api/avatar", { image: "abc" }, 400);
  await request(a, "posts", { body: "Chào mọi người" }, 201);
  await request(a, "messages/" + b.id, { body: "Xin chào" }, 201);
  await restart();
  const login = await request(null, "/api/login", { username: a.username, password: "localTest123" });
  const me = await request(login, "/api/me");
  assert.equal(me.avatarId, avatarId);
  assert.deepEqual(me.plan, before.plan);
  assert.equal((await request(b, "feed")).posts[0].author.avatarId, avatarId);
  assert.equal((await request(b, "messages")).items[0].person.avatarId, avatarId);
  const next = await request(login, "/api/avatar", { image });
  assert.notEqual(next.avatarId, avatarId);
  assert.equal((await getAvatar(b, a, avatarId)).status, 404);
  assert.equal((await request(b, "members?q=test_alpha")).members[0].avatarId, next.avatarId);
  assert.equal((await getAvatar(b, a, next.avatarId)).status, 200);
  await request(login, "/api/avatar", { image: null });
  assert.equal((await getAvatar(b, a, next.avatarId)).status, 404);
  assert.equal((await request(b, "feed")).posts[0].author.avatarId, undefined);
  assert.deepEqual(await fs.readdir(process.env.COMMUNITY_MEDIA_DIR), ["tmp"]);
});

test("Chỉ thiết bị của thành viên bị khóa nhận lý do, vẫn xem được sau khi máy chủ khởi động lại", async t => {
  const { a, b, request, listen, restart } = await setup(t);
  const devices = await Promise.all([listen(a), listen(a)]);
  const other = await listen(b);
  const signal = AbortSignal.timeout(5000);
  const notices = devices.map(ws => once(ws, "message", { signal }));
  const closed = devices.map(ws => once(ws, "close", { signal }));
  const changed = once(other, "message", { signal });
  const reason = "Vi phạm quy định cộng đồng. ".repeat(10).trim();
  const { blockedUntil } = await request({ token: "admin-test" }, "/admin/api/" + a.id + "/block",
    { blocked: true, reason, durationMinutes: 60 });
  assert.ok(Date.parse(blockedUntil) > Date.now() + 59 * 60000);
  for (const [notice] of await Promise.all(notices))
    assert.deepEqual(JSON.parse(notice), { type: "accountBlocked", reason, blockedUntil });
  for (const [code, reason] of await Promise.all(closed)) {
    assert.equal(code, 4003);
    assert.equal(reason.toString(), "ACCOUNT_BLOCKED");
  }
  assert.deepEqual(JSON.parse((await changed)[0]), { type: "changed" });
  assert.equal(other.readyState, WebSocket.OPEN);
  assert.equal((await request(a, "inbox", undefined, 401)).code, "ACCOUNT_BLOCKED");
  await request(b, "inbox");
  await restart();
  const denied = await request(a, "inbox", undefined, 401);
  assert.equal(denied.reason, reason);
  assert.equal(denied.blockedUntil, blockedUntil);
});

test("Báo cáo tài khoản, kiểm duyệt và tự mở khóa đúng hạn kể cả sau khi khởi động lại", async t => {
  const { a, b, c, request, restart } = await setup(t);
  const admin = { token: "admin-test" };
  const report = "members/" + b.id + "/report";
  const queue = "/admin/api/community/reports";
  const block = "/admin/api/" + b.id + "/block";
  const post = await request(b, "posts", { body: "Mời tham gia nhóm" }, 201);
  const unrelated = await request(c, "posts", { body: "Bài khác" }, 201);
  await request(b, report, { reason: "Tự báo cáo" }, 400);
  await request(a, report, { reason: "   " }, 400);
  await request(a, report, { reason: "Sai tác giả", postId: unrelated.id }, 400);
  await request(a, report, { reason: "Spam" });
  await request(a, report, { reason: "Quảng cáo", postId: post.id });
  await request(c, report, { reason: "Quấy rối" });
  await request(b, queue, undefined, 403);
  await restart();
  const { reports } = await request(admin, queue);
  assert.equal(reports.length, 1);
  assert.equal(reports[0].target.id, b.id);
  assert.equal(reports[0].items.length, 2);
  assert.equal(reports[0].items.find(x => x.post)?.post.body, "Mời tham gia nhóm");
  assert.ok(!JSON.stringify(reports).includes(a.id));
  await request(b, "inbox");
  const dismiss = queue + "/" + b.id + "/dismiss";
  await request(a, dismiss, { latest: reports[0].latest }, 403);
  await request(admin, dismiss, { latest: reports[0].latest });
  assert.equal((await request(admin, queue)).reports.length, 0);
  await request(b, "inbox");
  await request(a, report, { reason: "Báo cáo mới" });
  const start = Date.now();
  const time = t.mock.method(Date, "now", () => start);
  const reason = "Vi phạm tiêu chuẩn cộng đồng";
  const lock = () => request(admin, block, { blocked: true, reason, durationMinutes: 1 });
  const { blockedUntil } = await lock();
  assert.equal(Date.parse(blockedUntil), start + 60000);
  assert.equal((await request(admin, queue)).reports.length, 0);
  assert.ok(!(await request(a, "feed")).posts.some(p => p.author.id === b.id));
  const credentials = { username: b.username, password: "localTest123" };
  time.mock.mockImplementation(() => start + 59999);
  assert.equal((await request(null, "/api/login", credentials, 403)).blockedUntil, blockedUntil);
  time.mock.mockImplementation(() => start + 60000);
  const fresh = await request(null, "/api/login", credentials);
  await request(fresh, "inbox");
  await request(b, "inbox", undefined, 401);
  assert.ok((await request(a, "feed")).posts.some(p => p.author.id === b.id));
  await lock();
  time.mock.mockImplementation(() => start + 130000);
  await restart();
  const member = (await request(admin, "/admin/api")).users.find(x => x.id === b.id);
  assert.equal(member.blocked, false);
  assert.equal(member.blockedUntil, null);
  await request(null, "/api/login", credentials);
});

test("Push chỉ tới thiết bị người nhận, chuyển tài khoản và đăng xuất", async t => {
  const { a, b, c, request, restart } = await setup(t);
  const calls = [];
  t.mock.method(require("axios"), "post", async (url, payload) => {
    calls.push(payload);
    return { data: { data: [{ status: "ok" }] } };
  });
  const token = "ExponentPushToken[test-phone]";
  await request(null, "push", { token }, 401);
  await request(b, "push", { token: "wrong" }, 400);
  await request(c, "push", { token });
  await request(b, "push", { token });
  await restart();
  const send = who => request(a, "messages/" + who.id, { body: "private" }, 201);
  await send(c);
  await send(b);
  await request(b, "push", { token, remove: true });
  await send(b);
  await request(b, "inbox");
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].map(x => x.to), [token]);
  assert.ok(!JSON.stringify(calls).includes("private"));
});

test("Chat riêng: đúng người nhận, đã đọc, phân trang và lưu khi khởi động lại", async (t) => {
  const { a, b, c, request, listen, restart } = await setup(t);
  const toB = "messages/" + b.id, toA = "messages/" + a.id;
  await request(null, "messages", undefined, 401);
  await request(a, toA, { body: "self" }, 404);
  await request(a, toB, { body: "   " }, 400);
  await request(a, toB, { body: "x".repeat(2001) }, 400);
  const listener = await listen(b), unrelated = await listen(c);
  const otherEvents = [];
  unrelated.on("message", (event) => otherEvents.push(event));
  const delivery = once(listener, "message", { signal: AbortSignal.timeout(5000) });
  const first = await request(a, toB, { body: "  Hẹn ở phòng tập  ", senderId: c.id }, 201);
  assert.deepEqual(JSON.parse((await delivery)[0]), { type: "message" });
  assert.equal(first.body, "Hẹn ở phòng tập");
  assert.equal((await request(b, "inbox")).messages, 1);
  const inbox = await request(b, "messages");
  assert.equal(inbox.items[0].person.id, a.id);
  assert.equal(inbox.items[0].person.email, undefined);
  assert.equal(inbox.items[0].unread, 1);
  assert.equal((await request(c, toA)).items.length, 0);
  assert.equal((await request(c, toB)).items.length, 0);
  await request(c, toA + "/read", { through: first.id }, 404);
  assert.deepEqual(otherEvents, []);
  const next = await request(a, toB, { body: "Hẹn 5 giờ" }, 201);
  await request(b, toA + "/read", { through: first.id });
  assert.equal((await request(b, "inbox")).messages, 1);
  assert.equal((await request(a, toB)).items.find((x) => x.id === first.id).read, true);
  await request(b, toA + "/read", { through: next.id });
  assert.equal((await request(b, "inbox")).messages, 0);
  await request(b, toA, { body: "Được" }, 201);
  assert.equal((await request(a, "inbox")).messages, 1);
  for (let i=0; i<42; i++) await request(a, toB, { body: "test " + i }, 201);
  await restart();
  const history = await request(b, toA);
  assert.equal(history.items.length, 40);
  const older = await request(b, toA + "?before=" + encodeURIComponent(history.next));
  assert.equal(new Set([...history.items, ...older.items].map((x) => x.id)).size, 45);
  assert.equal(older.next, null);
  const outgoing = await request(a, toB);
  assert.ok(outgoing.items.every((x) => x.mine));
  assert.equal(outgoing.readThrough, outgoing.items[0].id);
  await request(a, toB + "/read", { through: outgoing.readThrough });
  assert.equal((await request(a, "inbox")).messages, 0);
  assert.equal((await request(a, toB)).readThrough, null);
  const admin = { token: "admin-test" };
  await request(admin, "/admin/api/" + b.id + "/block", { blocked: true, reason: "Spam tin nhắn" });
  await request(a, toB, { body: "blocked" }, 404);
  assert.equal((await request(a, "messages")).items.length, 0);
  assert.equal((await request(a, "inbox")).messages, 0);
});

test("Thông báo: không trùng, đúng tài khoản, ẩn bài, xóa bình luận và đánh dấu đã đọc", async (t) => {
  const { a, b, c, request } = await setup(t);
  const post = await request(a, "posts", { body: "Hôm nay" }, 201);
  const url = "posts/" + post.id;
  const counts = async (u) => (await request(u, "inbox")).notifications;
  await request(a, url + "/like", {like:true});
  assert.equal(await counts(a), 0);
  await request(b, url + "/like", {like:true});
  await request(b, url + "/like", {like:true});
  assert.equal(await counts(a), 1);
  await request(b, url + "/like", {like:false});
  assert.equal(await counts(a), 0);
  await request(b, "members/" + a.id + "/follow", {follow:true});
  await request(b, "members/" + a.id + "/follow", {follow:true});
  const comment = await request(b, url + "/comments", {body:"Xin chào"}, 201);
  const reply = await request(c, url + "/comments", {body:"Chào bạn",parentId:comment.id}, 201);
  assert.equal(await counts(a), 3);
  assert.equal(await counts(b), 1);
  assert.equal(await counts(c), 0);
  const notice = (await request(b, "notifications")).items[0];
  assert.equal(notice.kind, "reply");
  assert.equal(notice.preview, "Chào bạn");
  assert.equal(notice.actor.id, c.id);
  assert.equal(notice.rootId, comment.id);
  assert.equal((await request(b, "feed?postId=" + notice.postId)).posts[0].id, post.id);
  await request(c, "notifications/read", {id:notice.id});
  assert.equal(await counts(b), 1);
  await request(b, "notifications/read", {id:notice.id});
  assert.equal(await counts(b), 0);
  const admin = {token:"admin-test"};
  await request(admin, "/admin/api/community/posts/" + post.id, {action:"hide"});
  assert.equal(await counts(a), 1);
  assert.equal((await request(b, "notifications")).items.length, 0);
  await request(admin, "/admin/api/community/posts/" + post.id, {action:"restore"});
  await request(c, "comments/" + reply.id + "/delete", {});
  assert.equal(await counts(a), 2);
  assert.equal((await request(b, "notifications")).items.length, 0);
  await request(a, "notifications/read", {all:true});
  assert.equal(await counts(a), 0);
  await request(b, "members/" + a.id + "/follow", {follow:false});
  await request(a, url + "/delete", {});
  assert.equal((await request(a, "notifications")).items.length, 0);
});

test("Chạm thông báo mở trúng bình luận và phản hồi cũ, không lặp qua các trang", async (t) => {
  const { a, b, c, request, seed } = await setup(t);
  const post = await request(a, "posts", { body: "Buổi tập" }, 201);
  const url = "posts/" + post.id + "/comments";
  const parent = await request(b, url, { body: "Mấy giờ?" }, 201);
  const reply = await request(c, url, { body: "6 giờ", parentId: parent.id }, 201);
  const [notice] = (await request(b, "notifications")).items;
  // Fill two pages without generating real notifications or hitting the post rate limit.
  await seed(async (run) => {
    for (let i = 0; i < 104; i++) {
      const id = randomUUID();
      await run("INSERT INTO community_comments(id,post_id,user_id,body,created_at) VALUES(?,?,?,?,?)",
        [id, post.id, a.id, "Mới hơn " + i, new Date(Date.now() + 1000 + i).toISOString()]);
      if (i % 2 === 1)
        await run("INSERT INTO community_comment_replies(comment_id,root_id,parent_id) VALUES(?,?,?)",
          [id, parent.id, parent.id]);
    }
  });
  for (const [query, target] of [["threaded=1", notice.rootId], ["rootId=" + parent.id, notice.commentId]]) {
    const path = url + "?" + query + "&focus=" + target;
    const page = await request(b, path);
    assert.equal(page.comments[0].id, query === "threaded=1" ? parent.id : reply.id);
    assert.equal(page.comments.length, 50);
    const last = await request(b, path + "&before=" + encodeURIComponent(page.next));
    assert.equal(last.comments.length, 3);
    assert.equal(new Set([...page.comments, ...last.comments].map((m) => m.id)).size, 53);
  }
});
