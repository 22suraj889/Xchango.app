const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createListingSubmission } = require("../src/utils/listingSubmission");

test("checking a lost save response never repeats a write or loses its original name", async () => {
  const calls = [];
  const offline = { code: "ERR_NETWORK" };
  const submit = createListingSubmission({
    async post(path, body) { calls.push([path, body.operationId]); throw offline; },
    async get(path) {
      calls.push(path);
      if (calls.length === 2) throw offline;
      return { data: { items: [{ name: "Wallet", operationId: "first" }] } };
    },
  }, null, () => "first");
  const save = submit({ name: "Wallet" });
  assert.equal(await submit({ name: "Wallet" }), undefined);
  assert.equal((await save).needsCheck, true);
  assert.equal((await submit()).needsCheck, true);
  assert.match((await submit({ name: "Changed" })).message, /already contains “Wallet”/);
  assert.deepEqual(calls, [["/items", "first"], "/items/mine", "/items/mine"]);
});

test("edits check by ID and validation failures allow corrections", async () => {
  let attempts = 0;
  const submit = createListingSubmission({
    async put(path) {
      assert.equal(path, "/items/one");
      if (!attempts++) throw { response: { status: 400, data: { error: "Invalid name" } } };
      throw { code: "ECONNABORTED" };
    },
    async get() { return { data: { items: [{ _id: "one", name: "Previous" }] } }; },
  }, "one");
  assert.equal((await submit({ name: "Old" })).message, "Invalid name");
  assert.equal((await submit({ name: "New" })).needsCheck, true);
  assert.match((await submit()).message, /Previous/);
  assert.equal(attempts, 2);
});

test("same-name and legacy listings cannot confirm a lost save, new submits get separate IDs", async () => {
  const ids = [];
  const submit = createListingSubmission({
    async post(path, body) { ids.push(body.operationId); throw { code: "ERR_NETWORK" }; },
    async get() {
      return { data: { items: [{ name: "Wallet" }, { name: "Wallet", operationId: "other" }] } };
    },
  }, null, () => "attempt-" + ids.length);
  await submit({ name: "Wallet" });
  assert.match((await submit()).message, /Check before submitting/);
  await submit({ name: "Wallet" });
  assert.deepEqual(ids, ["attempt-0", "attempt-1"]);
});
