const test = require("node:test");
const assert = require("node:assert/strict");
const { createInbox } = require("../src/utils/notifications");

const item = (_id) => ({ _id, read: false });
const page = (ids, current = 1, pages = 1) => ({
  data: { notifications: ids.map(item), pagination: { page: current, pages } },
});
const count = (unreadCount) => ({ data: { unreadCount } });

test("opening and paging preserve unread status, order and unique rows", async () => {
  const inbox = createInbox({
    get: (path, options) => {
      if (path === "/notifications/unread-count") return count(3);
      assert.equal(path, "/notifications");
      const { page: n, limit } = options.params;
      assert.equal(limit, 20);
      return n === 1 ? page(["a", "b"], 1, 2) : page(["b", "c"], 2, 2);
    },
  });
  await inbox.load();
  assert.equal(inbox.snapshot().next, 2);
  await inbox.load(2);
  assert.deepEqual(inbox.snapshot().rows, ["a", "b", "c"].map(item));
  assert.equal(inbox.snapshot().next, null);
  assert.equal(inbox.snapshot().unread, 3);
});

test("only successful reads update rows and count, including unloaded pages", async () => {
  let unread = 25;
  const inbox = createInbox({
    get: path => path.endsWith("unread-count") ? count(unread) : page(["a", "b"], 1, 2),
    put: path => {
      if (path === "/notifications/a/read") unread--;
      else if (path === "/notifications/read-all") unread = 0;
      else throw Error("offline");
    },
  });
  await inbox.load();
  await inbox.mark("b");
  assert.ok(inbox.snapshot().error);
  assert.equal(inbox.snapshot().unread, 25);
  assert.equal(inbox.snapshot().rows[1].read, false);
  await inbox.mark("a");
  assert.deepEqual(inbox.snapshot().rows.map(n => n.read), [true, false]);
  assert.equal(inbox.snapshot().unread, 24);
  await inbox.markAll();
  assert.ok(inbox.snapshot().rows.every(n => n.read));
  assert.equal(inbox.snapshot().unread, 0);
});

test("an older drawer response cannot overwrite a more recent count", async () => {
  let resolve;
  const pending = new Promise(done => { resolve = done; });
  let calls = 0;
  const inbox = createInbox({ get: () => ++calls === 1 ? pending : count(2) });
  const slow = inbox.refreshCount();
  await inbox.refreshCount();
  resolve(count(5));
  await slow;
  assert.equal(inbox.snapshot().unread, 2);
});

test("outages preserve pages, bound requests and never replay a timed-out mark", async () => {
  const timeouts = [];
  let offline = false;
  let writes = 0;
  const inbox = createInbox({
    get: (path, options) => {
      timeouts.push(options?.timeout);
      if (offline) throw { code: "ERR_NETWORK" };
      if (path.endsWith("unread-count")) return count(2);
      return options.params.page === 1 ? page(["a"], 1, 2) : page(["b"], 2, 2);
    },
    put: (path, body, options) => {
      writes++;
      timeouts.push(options?.timeout);
      throw { code: "ECONNABORTED" };
    },
  });
  await inbox.load();
  offline = true;
  await inbox.load(2);
  assert.match(inbox.snapshot().error, /Connection lost/);
  assert.equal(inbox.snapshot().next, 2);
  assert.deepEqual(inbox.snapshot().rows, [item("a")]);
  offline = false;
  await inbox.load(2);
  assert.equal(inbox.snapshot().error, null);
  assert.deepEqual(inbox.snapshot().rows, [item("a"), item("b")]);
  await inbox.markAll();
  assert.equal(inbox.snapshot().rows[0].read, false);
  assert.match(inbox.snapshot().error, /Refresh/);
  await inbox.load();
  assert.equal(writes, 1);
  assert.ok(timeouts.every(timeout => timeout > 0 && timeout <= 60000));
});
