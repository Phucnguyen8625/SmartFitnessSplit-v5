const { randomUUID } = require("node:crypto");
const { rateLimit } = require("express-rate-limit");

const pageSize = 40;
function cursor(row) {
  return row.created_at + "|" + row.id;
}

function older(before, alias, args, check) {
  if (!before) return "";
  check(typeof before === "string" &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z\|[0-9a-f-]{36}$/.test(before));
  const [date, id] = before.split("|");
  args.push(date, date, id);
  return ` AND (${alias}.created_at < ? OR (${alias}.created_at = ? AND ${alias}.id < ?))`;
}

function page(rows, map) {
  return {
    items: rows.slice(0, pageSize).map(map),
    next: rows.length > pageSize ? cursor(rows[pageSize - 1]) : null,
  };
}

// Match feed visibility, including a reply whose original author is blocked.
const notices = ` FROM community_notifications n
  JOIN users actor ON actor.id=n.actor_id AND actor.blocked=0
  LEFT JOIN community_posts p ON p.id=n.post_id
  LEFT JOIN users owner_user ON owner_user.id=p.user_id
  LEFT JOIN community_comments c ON c.id=n.comment_id
  LEFT JOIN community_comment_replies cr ON cr.comment_id=n.comment_id
  LEFT JOIN community_comments rc ON rc.id=cr.root_id
  LEFT JOIN users root_user ON root_user.id=rc.user_id
  WHERE n.recipient_id=? AND (n.post_id IS NULL OR (p.hidden=0 AND owner_user.blocked=0))
  AND (cr.root_id IS NULL OR root_user.blocked=0)`;

async function addNotice(run, recipient, actor, kind, postId = null, commentId = null) {
  if (recipient === actor) return;
  await run(`INSERT INTO community_notifications
    (id,recipient_id,actor_id,kind,post_id,comment_id,created_at) VALUES(?,?,?,?,?,?,?)`,
    [randomUUID(), recipient, actor, kind, postId, commentId, new Date().toISOString()]);
}

// Repeating an existing like/follow must not create a new unread notification.
async function toggleNotice(run, recipient, actor, kind, enabled, postId = null) {
  if (recipient === actor) return;
  const where = " FROM community_notifications WHERE recipient_id=? AND actor_id=? AND kind=?" +
    (postId ? " AND post_id=?" : " AND post_id IS NULL");
  const args = [recipient, actor, kind];
  if (postId) args.push(postId);
  if (!enabled) await run("DELETE" + where, args);
  else if (!(await run("SELECT id" + where, args)).length)
    await addNotice(run, recipient, actor, kind, postId);
}

function registerInbox(app, root, { db, active, check, clean, member, read, write, live, validId }) {
  const push = require("./push")({ db, active, check, read, write });
  const throttle = rateLimit({
    windowMs: 60000, limit: 60, keyGenerator: (q) => q.user.id,
    message: { error: "Bạn gửi quá nhanh. Hãy đợi một chút rồi thử lại." },
  });
  app.post(root + "/push", throttle, push.register);
  function peer(q) {
    active(q);
    const user = db.users.get(q.params.id);
    check(user && !user.blocked && user.id !== q.user.id, "Thành viên không khả dụng", 404);
    return user;
  }
  const message = (row, me) => ({
    id: row.id, body: row.body, createdAt: row.created_at,
    mine: row.sender_id === me, read: !!row.is_read,
  });

  app.use([root + "/inbox", root + "/messages", root + "/notifications"], (q, r, next) => {
    r.set("Cache-Control", "private, no-store");
    next();
  });
  app.get(root + "/inbox", async (q, r) => {
    const counts = await read(async (run) => {
      const { id } = active(q);
      const [row] = await run(`SELECT
        (SELECT COUNT(*) FROM community_messages m JOIN users u ON u.id=m.sender_id
         WHERE m.recipient_id=? AND m.is_read=0 AND u.blocked=0) unread_messages,
        (SELECT COUNT(*) ${notices} AND n.is_read=0) unread_notices`, [id, id]);
      return { messages: Number(row.unread_messages), notifications: Number(row.unread_notices) };
    });
    r.json(counts);
  });

  app.get(root + "/messages", async (q, r) => {
    const result = await read(async (run) => {
      const { id } = active(q);
      const args = [id, id, id, id];
      const rows = await run(`WITH mine AS (
        SELECT m.*, CASE WHEN sender_id=? THEN recipient_id ELSE sender_id END peer_id,
        CASE WHEN recipient_id=? AND is_read=0 THEN 1 ELSE 0 END unread_item
        FROM community_messages m WHERE sender_id=? OR recipient_id=?
      ), ranked AS (
        SELECT mine.*, ROW_NUMBER() OVER (PARTITION BY peer_id ORDER BY created_at DESC,id DESC) rn,
        SUM(unread_item) OVER (PARTITION BY peer_id) unread_count FROM mine
      )
      SELECT t.* FROM ranked t JOIN users u ON u.id=t.peer_id AND u.blocked=0
      WHERE t.rn=1` + older(q.query.before, "t", args, check) +
        " ORDER BY t.created_at DESC,t.id DESC LIMIT 41", args);
      return page(rows, (row) => ({
        id: row.peer_id, person: member(db.users.get(row.peer_id)),
        last: message(row, id), unread: Number(row.unread_count),
      }));
    });
    r.json(result);
  });

  app.get(root + "/messages/:id", async (q, r) => {
    const result = await read(async (run) => {
      const user = peer(q), me = q.user.id;
      const args = [me, user.id, user.id, me];
      const rows = await run(`SELECT m.* FROM community_messages m
        WHERE ((m.sender_id=? AND m.recipient_id=?) OR (m.sender_id=? AND m.recipient_id=?))` +
        older(q.query.before, "m", args, check) +
        " ORDER BY m.created_at DESC,m.id DESC LIMIT 41", args);
      const result = { ...page(rows, (row) => message(row, me)), person: member(user) };
      if (!q.query.before) {
        // A burst of outgoing messages may push every unread one off page one.
        const unread = rows.some((row) => row.recipient_id === me && !row.is_read) ||
          (result.next && (await run(`SELECT id FROM community_messages
            WHERE sender_id=? AND recipient_id=? AND is_read=0 LIMIT 1`, [user.id, me])).length);
        result.readThrough = unread ? rows[0].id : null;
      }
      return result;
    });
    r.json(result);
  });

  app.post(root + "/messages/:id", throttle, async (q, r) => {
    const body = clean(q.body?.body, 2000);
    const item = await write(async (run) => {
      const user = peer(q);
      const id = randomUUID(), createdAt = new Date().toISOString();
      await run(`INSERT INTO community_messages
        (id,sender_id,recipient_id,body,created_at) VALUES(?,?,?,?,?)`,
        [id, q.user.id, user.id, body, createdAt]);
      return { id, createdAt, body, mine: true, read: false };
    });
    live.notify(q.params.id, "message");
    push.send(q.params.id).catch(() => console.warn("Không gửi được thông báo tin nhắn"));
    live.notify(q.user.id, "inbox");
    r.status(201).json(item);
  });

  app.post(root + "/messages/:id/read", async (q, r) => {
    // Only acknowledge through the last displayed message. A concurrent send stays unread.
    const through = q.body?.through;
    check(validId(through));
    await write(async (run) => {
      const user = peer(q), me = q.user.id;
      const [last] = await run(`SELECT id,created_at FROM community_messages WHERE id=?
        AND ((sender_id=? AND recipient_id=?) OR (sender_id=? AND recipient_id=?))`,
        [through, me, user.id, user.id, me]);
      check(last, "Không tìm thấy tin nhắn", 404);
      await run(`UPDATE community_messages SET is_read=1
        WHERE sender_id=? AND recipient_id=? AND is_read=0
        AND (created_at<? OR (created_at=? AND id<=?))`,
        [user.id, me, last.created_at, last.created_at, last.id]);
    });
    live.notify(q.user.id);
    live.notify(q.params.id);
    r.json({ ok: true });
  });

  app.get(root + "/notifications", async (q, r) => {
    const result = await read(async (run) => {
      const args = [active(q).id];
      const rows = await run("SELECT n.*,p.body post_body,c.body comment_body,cr.root_id" + notices +
        older(q.query.before, "n", args, check) +
        " ORDER BY n.created_at DESC,n.id DESC LIMIT 41", args);
      return page(rows, (row) => ({
        id: row.id, kind: row.kind, actor: member(db.users.get(row.actor_id)),
        createdAt: row.created_at, read: !!row.is_read, postId: row.post_id,
        commentId: row.comment_id, rootId: row.root_id || row.comment_id,
        preview: (row.comment_body || row.post_body || "").slice(0, 130),
      }));
    });
    r.json(result);
  });

  app.post(root + "/notifications/read", async (q, r) => {
    const all = q.body?.all === true;
    check(all || validId(q.body?.id));
    await write(async (run) => {
      const { id } = active(q);
      await run("UPDATE community_notifications SET is_read=1 WHERE recipient_id=? AND is_read=0" +
        (all ? "" : " AND id=?"), all ? [id] : [id, q.body.id]);
    });
    live.notify(q.user.id);
    r.json({ ok: true });
  });
}

module.exports = { addNotice, toggleNotice, registerInbox };
