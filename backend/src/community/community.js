// Posts are shared with signed-in members. Media lives on disk, outside the web root.
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const sharp = require("sharp");
const { rateLimit } = require("express-rate-limit");
const { registerInbox, addNotice, toggleNotice } = require("./inbox");
const MINUTE = 60000,
  MB = 1024 * 1024,
  MAX_VIDEO = 40 * MB,
  MAX_IMAGE = 8 * MB;
const check = (ok, msg = "Yêu cầu không hợp lệ", status = 400) => {
  if (!ok) throw Object.assign(Error(msg), { status });
};
const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();
const validId = (s) => typeof s === "string" && /^[a-f0-9-]{36}$/.test(s);
const types = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "video/mp4",
  "video/quicktime",
];
function clean(s, max, required = true) {
  check(
    typeof s === "string" && s.trim().length <= max && (!required || s.trim()),
    "Nội dung không hợp lệ (tối đa " + max + " ký tự)",
  );
  return s.trim();
}
function sniff(b) {
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return "image/png";
  if (
    b.toString("ascii", 0, 4) === "RIFF" &&
    b.toString("ascii", 8, 12) === "WEBP"
  )
    return "image/webp";
  if (b.toString("ascii", 4, 8) === "ftyp") {
    const brand = b.toString("ascii", 8, 12);
    if (["heic", "heix", "mif1", "msf1", "avif", "avis"].includes(brand))
      return null;
    return brand === "qt  " ? "video/quicktime" : "video/mp4";
  }
  return null;
}
module.exports = async function community(db, key) {
  const live = require("./community-live")(db, key);
  const mediaKey = crypto
    .createHmac("sha256", key)
    .update("fitness-community-media-v1")
    .digest();
  const dir = path.resolve(
    process.env.COMMUNITY_MEDIA_DIR || path.join(__dirname, "../../community-media"),
  );
  const temp = path.join(dir, "tmp");
  await fs.mkdir(temp, { recursive: true });
  const postFile = (x) => x + ".bin";
  const avatarFile = (key) => "avatar-" + key + ".jpg";
  const finalPath = (x) => path.join(dir, postFile(x));
  const avatarPath = (key) => path.join(dir, avatarFile(key));
  const rm = (f) => fs.unlink(f).catch(() => {});
  const fetchOne = async (run, sql, args) => (await run(sql, args))[0];
  const read = (fn) => db.communityRead(fn),
    write = (fn) => db.communityWrite(fn);
  // Remove only media for known deleted posts. Avoid deleting a shared volume
  // if a new or incorrect database is configured. Backups can be restored safely.
  async function removeFiles(ids) {
    for (const pid of ids) if (validId(pid)) await rm(finalPath(pid));
  }
  if (!process.env.NODE_TEST_CONTEXT) {
    for (const f of await fs.readdir(temp))
      if (/^[a-f0-9-]{36}\.tmp$/.test(f)) await rm(path.join(temp, f));
  }
  const upload = multer({
    storage: multer.diskStorage({
      destination: temp,
      filename: (q, f, cb) => cb(null, id() + ".tmp"),
    }),
    limits: {
      fileSize: MAX_VIDEO,
      files: 1,
      fields: 1,
      fieldSize: 8000,
      parts: 3,
    },
    fileFilter: (q, f, cb) =>
      types.includes(f.mimetype)
        ? cb(null, true)
        : cb(
            Object.assign(Error("Hỗ trợ JPEG, PNG, WebP, MP4 và MOV"), {
              status: 400,
            }),
          ),
  }).single("media");
  function receive(q, r, next) {
    upload(q, r, (e) =>
      next(
        e
          ? Object.assign(e, {
              status: e.code === "LIMIT_FILE_SIZE" ? 413 : 400,
              message:
                e.code === "LIMIT_FILE_SIZE" ? "Video tối đa 40 MB" : e.message,
            })
          : undefined,
      ),
    );
  }
  const active = (q) => {
    const u = db.users.get(q.user.id);
    check(
      u && !u.blocked && u.version === q.user.version,
      "Hãy đăng nhập lại",
      401,
    );
    return u;
  };
  const member = (user) => ({
    id: user.id,
    name: user.name,
    username: user.username,
    avatarId: user.avatarId,
  });
  async function saveAvatar(q, r) {
    const image = q.body?.image;
    let avatarId = null, previous;
    if (image !== null) {
      check(typeof image === "string" && image.length, "Vui lòng chọn ảnh đại diện.");
      check(image.length <= 8 * MB, "Ảnh đại diện tối đa 6 MB.", 413);
      const bytes = Buffer.from(image, "base64");
      check(sniff(bytes)?.startsWith("image/"), "Vui lòng chọn ảnh JPEG, PNG hoặc WebP.");
      const jpeg = await sharp(bytes, { limitInputPixels: 50000000 })
        .rotate().resize(320, 320, { fit: "cover" }).flatten({ background: "#fff" })
        .jpeg({ quality: 84 }).toBuffer()
        .catch(() => null);
      check(jpeg, "Không thể đọc ảnh. Vui lòng chọn ảnh khác.");
      avatarId = id();
      await fs.writeFile(avatarPath(avatarId), jpeg, { flag: "wx" });
    }
    try {
      await db.update(q.user.id, u => {
        active(q);
        previous = u.avatarId;
        if (avatarId) u.avatarId = avatarId;
        else delete u.avatarId;
      });
    } catch (error) {
      if (avatarId) await rm(avatarPath(avatarId));
      throw error;
    }
    if (validId(previous)) await rm(avatarPath(previous));
    live.broadcast();
    r.json({ avatarId });
  }
  function signed(p, viewer) {
    return (
      "/community-media/" +
      p.id +
      "?ticket=" +
      encodeURIComponent(
        jwt.sign(
          {
            pid: p.id,
            sub: viewer.id,
            version: viewer.version,
            scope: "community-media",
          },
          mediaKey,
          { expiresIn: "2h" },
        ),
      )
    );
  }
  const ensurePost = async (run, pid, admin = false) => {
    check(validId(pid), "Không tìm thấy bài viết", 404);
    const p = await fetchOne(run, "SELECT * FROM community_posts WHERE id=?", [
      pid,
    ]);
    check(
      p &&
        (admin ||
          (!p.hidden &&
            !db.users.get(p.user_id)?.blocked &&
            db.users.has(p.user_id))),
      "Không tìm thấy bài viết",
      404,
    );
    return p;
  };
  const publicPost = (p, viewer) => ({
    id: p.id,
    author: member(
      db.users.get(p.user_id) || {
        id: p.user_id,
        name: "Thành viên",
        username: "deleted",
      },
    ),
    body: p.body,
    createdAt: p.created_at,
    mediaType: p.media_type,
    mediaUrl: p.media_type ? signed(p, viewer) : null,
    likes: Number(p.likes || 0),
    comments: Number(p.comments || 0),
    liked: !!p.liked,
    mine: p.user_id === viewer.id,
    following: !!p.is_following,
  });
  // Counts use correlated subqueries; keys on the relation tables prevent duplicate likes/follows.
  const selectPosts = `SELECT p.*, 
 (SELECT COUNT(*) FROM community_likes l JOIN users ul ON ul.id=l.user_id AND ul.blocked=0 WHERE l.post_id=p.id) likes,
 (SELECT COUNT(*) FROM community_comments c JOIN users uc ON uc.id=c.user_id AND uc.blocked=0
 LEFT JOIN community_comment_replies cr ON cr.comment_id=c.id
 LEFT JOIN community_comments rc ON rc.id=cr.root_id LEFT JOIN users ru ON ru.id=rc.user_id
 WHERE c.post_id=p.id AND (cr.comment_id IS NULL OR ru.blocked=0)) comments,
 (SELECT COUNT(*) FROM community_likes l WHERE l.post_id=p.id AND l.user_id=?) liked,
 (SELECT COUNT(*) FROM community_follows f WHERE f.follower_id=? AND f.following_id=p.user_id) is_following
 FROM community_posts p JOIN users u ON u.id=p.user_id WHERE p.hidden=0 AND u.blocked=0`;
  const limited = rateLimit({
    windowMs: MINUTE,
    limit: 20,
    keyGenerator: (q) => q.user.id,
    message: { error: "Thao tác quá nhanh, hãy thử lại sau." },
  });
  function bool(v) {
    check(typeof v === "boolean");
    return v;
  }
  async function create(q, r) {
    const file = q.file;
    let saved = false,
      postId = id();
    try {
      const caption = clean(q.body?.body ?? "", 1800, false);
      check(caption || file, "Hãy nhập nội dung hoặc chọn ảnh/video");
      let type = null,
        size = 0;
      if (file) {
        const f = await fs.open(file.path, "r");
        try {
          const header = Buffer.alloc(32);
          await f.read(header, 0, 32, 0);
          type = sniff(header);
        } finally {
          await f.close();
        }
        check(
          type &&
            types.includes(type) &&
            type.split("/")[0] === file.mimetype.split("/")[0],
          "Định dạng tệp không được hỗ trợ. Chọn JPEG, PNG, WebP, MP4 hoặc MOV.",
        );
        size = file.size;
        check(
          size > 0 &&
            size <= (type.startsWith("image/") ? MAX_IMAGE : MAX_VIDEO),
          "Ảnh tối đa 8 MB, video tối đa 40 MB",
          413,
        );
      }
      await write(async (run) => {
        active(q);
        const count = await fetchOne(
          run,
          "SELECT COUNT(*) n,COALESCE(SUM(media_bytes),0) bytes FROM community_posts WHERE user_id=?",
          [q.user.id],
        );
        check(
          +count.n < 300 && +count.bytes + size <= 500 * MB,
          "Đã đạt giới hạn 300 bài hoặc 500 MB mỗi tài khoản",
          413,
        );
        if (file) {
          const total = await fetchOne(
            run,
            "SELECT COALESCE(SUM(media_bytes),0) bytes FROM community_posts",
          );
          check(
            +total.bytes + size <=
              Number(process.env.COMMUNITY_MAX_BYTES || 5 * 1024 * MB),
            "Kho ảnh/video đã đầy",
            413,
          );
          await fs.rename(file.path, finalPath(postId));
        }
        await run(
          "INSERT INTO community_posts(id,user_id,body,media_type,media_bytes,created_at,hidden) VALUES(?,?,?,?,?,?,0)",
          [postId, q.user.id, caption, type, size, now()],
        );
      });
      saved = true;
      live.broadcast();
      r.status(201).json({ ok: true, id: postId });
    } finally {
      if (file) await rm(file.path);
      if (!saved) await rm(finalPath(postId));
    }
  }
  function publicRoutes(app) {
    app.get("/community-media/:id", async (q, r) => {
      let claims;
      try {
        claims = jwt.verify(q.query.ticket, mediaKey);
      } catch {
        check(false, "Liên kết đã hết hạn", 401);
      }
      check(
        claims.scope === "community-media" && claims.pid === q.params.id,
        "Không có quyền",
        403,
      );
      const viewer = db.users.get(claims.sub);
      check(
        viewer && !viewer.blocked && viewer.version === claims.version,
        "Đăng nhập lại",
        401,
      );
      const p = await read((run) => ensurePost(run, q.params.id));
      check(p.media_type, "Không tìm thấy tệp", 404);
      r.set({
        "Content-Type": p.media_type,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
      });
      r.sendFile(postFile(p.id), { root: dir, acceptRanges: true }, (e) => {
        if (e && !r.headersSent) r.sendStatus(e.statusCode || 404);
      });
    });
  }
  function userRoutes(app) {
    const root = "/api/community";
    app.post("/api/avatar", limited, saveAvatar);
    app.get("/api/avatars/:userId/:avatarId", (q, r) => {
      const owner = db.users.get(q.params.userId);
      check(owner && !owner.blocked && validId(owner.avatarId) && owner.avatarId === q.params.avatarId,
        "Không tìm thấy ảnh đại diện", 404);
      r.set({
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      }).sendFile(avatarFile(owner.avatarId), { root: dir });
    });
    registerInbox(app, root, { db, active, check, clean, member, read, write, live, validId });
    app.get(root + "/feed", async (q, r) => {
      const scope = q.query.scope === "following" ? "following" : "all";
      const cursor = q.query.cursor;
      if (cursor)
        check(
          typeof cursor === "string" &&
            /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z\|[a-f0-9-]{36}$/.test(
              cursor,
            ),
        );
      const args = [q.user.id, q.user.id],
        where = [];
      if (q.query.postId !== undefined) {
        check(validId(q.query.postId));
        where.push("p.id=?");
        args.push(q.query.postId);
      }
      if (scope === "following") {
        where.push(
          "(p.user_id=? OR EXISTS(SELECT 1 FROM community_follows f WHERE f.follower_id=? AND f.following_id=p.user_id))",
        );
        args.push(q.user.id, q.user.id);
      }
      if (q.query.author) {
        check(
          typeof q.query.author === "string" && q.query.author.length <= 64,
        );
        where.push("p.user_id=?");
        args.push(q.query.author);
      }
      if (cursor) {
        const [date, pid] = cursor.split("|");
        where.push("(p.created_at<? OR (p.created_at=? AND p.id<?))");
        args.push(date, date, pid);
      }
      const rows = await read((run) =>
        run(
          selectPosts +
            (where.length ? " AND " + where.join(" AND ") : "") +
            " ORDER BY p.created_at DESC,p.id DESC LIMIT 16",
          args,
        ),
      );
      const posts = rows.slice(0, 15),
        last = posts.at(-1);
      r.json({
        posts: posts.map((p) => publicPost(p, q.user)),
        next: rows.length > 15 ? last.created_at + "|" + last.id : null,
      });
    });
    app.post(root + "/posts", limited, receive, create);
    app.post(root + "/posts/:id/delete", limited, async (q, r) => {
      await write(async (run) => {
        active(q);
        const p = await ensurePost(run, q.params.id, true);
        check(p.user_id === q.user.id, "Chỉ tác giả được xóa", 403);
        await run("DELETE FROM community_posts WHERE id=?", [p.id]);
      });
      await removeFiles([q.params.id]);
      live.broadcast();
      r.json({ ok: true });
    });
    app.post(root + "/posts/:id/like", limited, async (q, r) => {
      const owner = await write(async (run) => {
        active(q);
        const post = await ensurePost(run, q.params.id);
        await run("DELETE FROM community_likes WHERE post_id=? AND user_id=?", [
          q.params.id,
          q.user.id,
        ]);
        if (bool(q.body.like))
          await run(
            "INSERT INTO community_likes(post_id,user_id) VALUES(?,?)",
            [q.params.id, q.user.id],
          );
        await toggleNotice(run, post.user_id, q.user.id, "like", q.body.like, post.id);
        return post.user_id;
      });
      if (owner !== q.user.id) live.notify(owner);
      live.broadcast();
      r.json({ ok: true });
    });
    app.get(root + "/posts/:id/comments", async (q, r) => {
      const { before, rootId, focus } = q.query;
      if (focus !== undefined) check(validId(focus));
      if (before)
        check(
          typeof before === "string" &&
            /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z(?:\|[a-f0-9-]{36})?$/.test(before) &&
            Number.isFinite(Date.parse(before.split("|")[0])),
        );
      if (rootId !== undefined)
        check(validId(rootId), "Không tìm thấy bình luận", 404);
      const rows = await read(async (run) => {
        await ensurePost(run, q.params.id);
        const args = [q.params.id];
        let where = "";
        if (rootId) {
          const rootComment = await fetchOne(run,
            `SELECT c.id FROM community_comments c JOIN users u ON u.id=c.user_id AND u.blocked=0
             LEFT JOIN community_comment_replies cr ON cr.comment_id=c.id
             WHERE c.id=? AND c.post_id=? AND cr.comment_id IS NULL`, [rootId, q.params.id]);
          check(rootComment, "Không tìm thấy bình luận", 404);
          where += " AND cr.root_id=?";
          args.push(rootId);
        } else if (q.query.threaded === "1") where += " AND cr.comment_id IS NULL";
        if (before) {
          const [at, cid] = before.split("|");
          if (cid) {
            where += " AND (c.created_at<? OR (c.created_at=? AND c.id<?))";
            args.push(at, at, cid);
          } else {
            where += " AND c.created_at<?";
            args.push(at);
          }
        }
        // Keep the selected notification visible even if its comment is on an older page.
        let order = " ORDER BY ";
        if (focus) {
          if (before) {
            where += " AND c.id<>?";
          } else {
            order += "(c.id=?) DESC,";
          }
          args.push(focus);
        }
        return run(`SELECT c.*, cr.root_id, cr.parent_id, pu.id reply_user_id,
          (SELECT COUNT(*) FROM community_comment_replies rr
           JOIN community_comments cc ON cc.id=rr.comment_id
           JOIN users cu ON cu.id=cc.user_id AND cu.blocked=0
           WHERE rr.root_id=c.id) reply_count
          FROM community_comments c JOIN users u ON u.id=c.user_id AND u.blocked=0
          LEFT JOIN community_comment_replies cr ON cr.comment_id=c.id
          LEFT JOIN community_comments rc ON rc.id=cr.root_id LEFT JOIN users ru ON ru.id=rc.user_id
          LEFT JOIN community_comments pc ON pc.id=cr.parent_id
          LEFT JOIN users pu ON pu.id=pc.user_id AND pu.blocked=0
          WHERE c.post_id=? AND (cr.comment_id IS NULL OR ru.blocked=0)` + where +
          order + "c.created_at DESC,c.id DESC LIMIT 51", args);
      });
      r.json({
        comments: rows.slice(0, 50).map((c) => ({
          id: c.id,
          body: c.body,
          createdAt: c.created_at,
          author: member(db.users.get(c.user_id)),
          mine: c.user_id === q.user.id,
          rootId: c.root_id || c.id,
          parentId: c.parent_id || null,
          replyTo: c.reply_user_id && db.users.has(c.reply_user_id)
            ? member(db.users.get(c.reply_user_id)) : null,
          replyCount: Number(c.reply_count || 0),
        })),
        next: rows.length > 50 ? rows[49].created_at + "|" + rows[49].id : null,
      });
    });
    app.post(root + "/posts/:id/comments", limited, async (q, r) => {
      const body = clean(q.body.body, 500), parentId = q.body.parentId ?? null;
      const commentId = id(), recipients = new Map();
      let rootId = commentId;
      if (parentId !== null)
        check(validId(parentId), "Không tìm thấy bình luận", 404);
      await write(async (run) => {
        active(q);
        const post = await ensurePost(run, q.params.id);
        recipients.set(post.user_id, "comment");
        if (parentId !== null) {
          const parent = await fetchOne(run,
            `SELECT c.id, c.user_id, cr.root_id FROM community_comments c JOIN users u ON u.id=c.user_id AND u.blocked=0
             LEFT JOIN community_comment_replies cr ON cr.comment_id=c.id
             LEFT JOIN community_comments rc ON rc.id=cr.root_id LEFT JOIN users ru ON ru.id=rc.user_id
             WHERE c.id=? AND c.post_id=? AND (cr.comment_id IS NULL OR ru.blocked=0)`,
            [parentId, q.params.id]);
          check(parent, "Không tìm thấy bình luận để trả lời", 404);
          rootId = parent.root_id || parent.id;
          recipients.set(parent.user_id, "reply");
        }
        await run("INSERT INTO community_comments(id,post_id,user_id,body,created_at) VALUES(?,?,?,?,?)", [
          commentId,
          q.params.id,
          q.user.id,
          body,
          now(),
        ]);
        if (parentId !== null)
          await run("INSERT INTO community_comment_replies(comment_id,root_id,parent_id) VALUES(?,?,?)",
            [commentId, rootId, parentId]);
        recipients.delete(q.user.id);
        for (const [recipient, kind] of recipients)
          await addNotice(run, recipient, q.user.id, kind, post.id, commentId);
      });
      for (const recipient of recipients.keys()) live.notify(recipient);
      live.broadcast();
      r.status(201).json({ ok: true, id: commentId, rootId });
    });
    app.post(root + "/comments/:id/delete", limited, async (q, r) => {
      await write(async (run) => {
        active(q);
        const c = await fetchOne(
          run,
          "SELECT * FROM community_comments WHERE id=?",
          [q.params.id],
        );
        check(c, "Không tìm thấy bình luận", 404);
        check(c.user_id === q.user.id, "Chỉ tác giả được xóa", 403);
        await run("DELETE FROM community_comments WHERE id=?", [c.id]);
      });
      live.broadcast();
      r.json({ ok: true });
    });
    app.get(root + "/members", async (q, r) => {
      const search = String(q.query.q || "")
        .trim()
        .toLowerCase()
        .slice(0, 80);
      const rows = await read((run) =>
        run("SELECT following_id FROM community_follows WHERE follower_id=?", [
          q.user.id,
        ]),
      );
      const following = new Set(rows.map((x) => x.following_id));
      r.json({
        members: [...db.users.values()]
          .filter(
            (u) =>
              !u.blocked &&
              u.id !== q.user.id &&
              (!search ||
                (u.name + " " + u.username).toLowerCase().includes(search)),
          )
          .slice(0, 50)
          .map((u) => ({ ...member(u), following: following.has(u.id) })),
      });
    });
    app.post(root + "/members/:id/follow", limited, async (q, r) => {
      await write(async (run) => {
        active(q);
        const target = db.users.get(q.params.id);
        check(
          target && !target.blocked && target.id !== q.user.id,
          "Thành viên không khả dụng",
          404,
        );
        await run(
          "DELETE FROM community_follows WHERE follower_id=? AND following_id=?",
          [q.user.id, target.id],
        );
        if (bool(q.body.follow))
          await run("INSERT INTO community_follows VALUES(?,?)", [
            q.user.id,
            target.id,
          ]);
        await toggleNotice(run, target.id, q.user.id, "follow", q.body.follow);
      });
      live.notify(q.params.id);
      live.broadcast();
      r.json({ ok: true });
    });
    app.post(root + "/members/:id/report", limited, async (q, r) => {
      const reason = clean(q.body?.reason, 240);
      const postId = q.body.postId ?? null;
      await write(async run => {
        const reporter = active(q);
        const target = db.users.get(q.params.id);
        check(target && !target.blocked, "Thành viên không khả dụng", 404);
        check(target.id !== reporter.id, "Không thể báo cáo chính mình");
        if (postId !== null) {
          const post = await ensurePost(run, postId);
          check(post.user_id === target.id, "Bài viết không thuộc thành viên này");
        }
        // A repeated report updates the same member's evidence, not the vote count.
        await run("DELETE FROM community_member_reports WHERE target_id=? AND reporter_id=?",
          [target.id, reporter.id]);
        await run(`INSERT INTO community_member_reports
          (target_id, reporter_id, post_id, reason, created_at) VALUES(?,?,?,?,?)`,
          [target.id, reporter.id, postId, reason, now()]);
      });
      r.json({ ok: true });
    });
    app.post(root + "/posts/:id/report", limited, async (q, r) => {
      const reason = clean(q.body.reason, 240);
      await write(async (run) => {
        active(q);
        const p = await ensurePost(run, q.params.id);
        check(p.user_id !== q.user.id, "Không thể báo cáo bài của mình");
        await run(
          "DELETE FROM community_reports WHERE post_id=? AND reporter_id=?",
          [p.id, q.user.id],
        );
        await run("INSERT INTO community_reports VALUES(?,?,?,?)", [
          p.id,
          q.user.id,
          reason,
          now(),
        ]);
      });
      live.broadcast();
      r.json({ ok: true });
    });
  }
  function adminRoutes(app) {
    app.get("/admin/api/community/reports", async (q, r) => {
      const page = Math.max(0, Math.min(10000, Math.floor(Number(q.query.page) || 0)));
      const result = await read(async run => {
        const groups = await run(`SELECT target_id, MAX(created_at) latest
          FROM community_member_reports WHERE reviewed_at IS NULL
          GROUP BY target_id ORDER BY latest DESC, target_id LIMIT 6 OFFSET ${page * 5}`);
        const ids = groups.slice(0, 5).map(g => g.target_id);
        const rows = ids.length ? await run(`SELECT r.target_id,r.reason,r.created_at,
            p.id post_id,p.body,p.media_type
          FROM community_member_reports r LEFT JOIN community_posts p ON p.id=r.post_id
          WHERE r.reviewed_at IS NULL AND r.target_id IN (${ids.map(() => "?").join(",")})
          ORDER BY r.created_at DESC`, ids) : [];
        return {
          next: groups.length > 5,
          reports: groups.slice(0, 5).map(group => ({
            target: member(db.users.get(group.target_id)),
            latest: group.latest,
            items: rows.filter(row => row.target_id === group.target_id).map(row => ({
              reason: row.reason, createdAt: row.created_at,
              post: row.post_id ? { id: row.post_id, body: row.body, mediaType: row.media_type } : null,
            })),
          })),
        };
      });
      r.json(result);
    });
    app.post("/admin/api/community/reports/:id/dismiss", async (q, r) => {
      const latest = q.body?.latest;
      check(typeof latest === "string" && Number.isFinite(Date.parse(latest)) &&
        new Date(latest).toISOString() === latest, "Vui lòng tải lại báo cáo");
      await write(run => run(`UPDATE community_member_reports SET reviewed_at=?
        WHERE target_id=? AND reviewed_at IS NULL AND created_at<=?`, [now(), q.params.id, latest]));
      r.json({ ok: true });
    });
    app.get("/admin/api/community/posts", async (q, r) => {
      const page = Math.max(
        0,
        Math.min(1000, Math.floor(Number(q.query.page) || 0)),
      );
      const rows = await read((run) =>
        run(
          "SELECT p.*,(SELECT COUNT(*) FROM community_reports r WHERE r.post_id=p.id) reports FROM community_posts p ORDER BY reports DESC,p.created_at DESC,p.id DESC LIMIT 21 OFFSET " +
            page * 20,
        ),
      );
      const reports = await read((run) =>
        run(
          "SELECT post_id,reason,created_at FROM community_reports ORDER BY created_at DESC LIMIT 1000",
        ),
      );
      r.json({
        posts: rows.slice(0, 20).map((p) => ({
          id: p.id,
          author: { ...member(db.users.get(p.user_id) || {}), blocked: !!db.users.get(p.user_id)?.blocked },
          body: p.body,
          mediaType: p.media_type,
          hidden: !!p.hidden,
          createdAt: p.created_at,
          reports: +p.reports,
          reasons: reports
            .filter((x) => x.post_id === p.id)
            .map((x) => x.reason),
        })),
        next: rows.length > 20,
      });
    });
    // Admin playback uses a separately authenticated fetch plus range support via sendFile.
    app.get("/admin/api/community/media/:id", async (q, r) => {
      const p = await read((run) => ensurePost(run, q.params.id, true));
      check(p.media_type, "Tệp không tồn tại", 404);
      r.set({
        "Content-Type": p.media_type,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      }).sendFile(postFile(p.id), { root: dir });
    });
    app.post("/admin/api/community/posts/:id", async (q, r) => {
      await write(async (run) => {
        const p = await ensurePost(run, q.params.id, true);
        if (q.body.action === "delete")
          await run("DELETE FROM community_posts WHERE id=?", [p.id]);
        else if (["hide", "restore"].includes(q.body.action))
          await run("UPDATE community_posts SET hidden=? WHERE id=?", [
            q.body.action === "hide" ? 1 : 0,
            p.id,
          ]);
        else check(false);
      });
      if (q.body.action === "delete") await removeFiles([q.params.id]);
      live.broadcast();
      r.json({ ok: true });
    });
  }
  return { publicRoutes, userRoutes, adminRoutes, removeFiles, ...live };
};
