const { readError, READ_TIMEOUT, WRITE_TIMEOUT } = require("./network");

// One inbox per signed-in drawer. Count includes notifications beyond the loaded pages.
function createInbox(client) {
  let state = { rows: [], unread: null, next: null, busy: null, error: null };
  let countRequest = 0;
  const listeners = new Set();
  function update(patch) {
    state = { ...state, ...patch };
    listeners.forEach(listener => listener());
  }

  async function refreshCount() {
    const request = ++countRequest;
    try {
      const { data } = await client.get("/notifications/unread-count", { timeout: READ_TIMEOUT });
      if (request === countRequest) update({ unread: data.unreadCount });
    } catch {
      if (request === countRequest) update({ unread: null });
    }
  }

  async function load(page = 1) {
    if (state.busy) return;
    update({ busy: page === 1 ? "refresh" : "more", error: null });
    try {
      const [{ data }] = await Promise.all([
        client.get("/notifications", { params: { page, limit: 20 }, timeout: READ_TIMEOUT }),
        refreshCount(),
      ]);
      // A new arrival can shift a row across a page boundary while scrolling.
      const rows = new Map();
      if (page > 1) state.rows.forEach(row => rows.set(row._id, row));
      data.notifications.forEach(row => rows.set(row._id, row));
      update({
        rows: Array.from(rows.values()),
        next: page < data.pagination.pages ? page + 1 : null,
      });
    } catch (error) {
      update({ error: readError(error, "Couldn’t load notifications. Please try again.") });
    } finally {
      update({ busy: null });
    }
  }

  async function save(path, matches) {
    if (state.busy) return;
    update({ busy: "save", error: null });
    try {
      await client.put(path, undefined, { timeout: WRITE_TIMEOUT });
      update({ rows: state.rows.map(row => matches(row) ? { ...row, read: true } : row) });
      await refreshCount();
    } catch {
      update({ error: "Couldn’t confirm read status. Refresh to check before trying again." });
    } finally {
      update({ busy: null });
    }
  }

  return {
    snapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    refreshCount,
    load,
    mark: id => save(`/notifications/${id}/read`, row => row._id === id),
    markAll: () => save("/notifications/read-all", () => true),
  };
}

module.exports = { createInbox };
