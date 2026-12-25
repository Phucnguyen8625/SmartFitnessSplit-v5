function unblock(user) {
  user.blocked = false;
  delete user.blockReason;
  delete user.blockedUntil;
  user.version++;
}

// The deadline is persisted with the user. One timer covers all temporary blocks.
function blockExpiry(db, broadcast) {
  let timer, pending, next;
  const deadline = u => u?.blocked && u.blockedUntil ? Date.parse(u.blockedUntil) : Infinity;
  function schedule() {
    clearTimeout(timer);
    next = Infinity;
    for (const user of db.users.values()) {
      const time = deadline(user);
      if (time < next) next = time;
    }
    if (next !== Infinity && !db.signal.aborted)
      timer = setTimeout(wake, Math.min(2147483647, Math.max(0, next - Date.now()))).unref();
  }
  async function release() {
    let changed = false;
    for (const user of db.users.values()) {
      if (deadline(user) > Date.now()) continue;
      await db.update(user.id, (current, exists) => {
        // Recheck inside the write queue in case an administrator changed the block.
        if (exists && deadline(current) <= Date.now()) {
          unblock(current);
          changed = true;
        }
      });
    }
    if (changed) broadcast();
  }
  function flush() {
    if (pending) return pending;
    if (Date.now() < next) return;
    pending = release().then(schedule).finally(() => { pending = null; });
    return pending;
  }
  async function wake() {
    try {
      if (Date.now() < next) return schedule();
      await flush();
    } catch (error) {
      console.error("Không thể tự mở khóa:", error.message);
      if (!db.signal.aborted) timer = setTimeout(wake, 5000).unref();
    }
  }
  db.signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  schedule();
  return { schedule, flush };
}

module.exports = { unblock, blockExpiry };
