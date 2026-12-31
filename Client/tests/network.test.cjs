const test = require("node:test");
const assert = require("node:assert/strict");
const { readError, writeError, READ_TIMEOUT, WRITE_TIMEOUT } = require("../src/utils/network");

test("reads distinguish a lost connection, timeouts, rate limits and server errors", () => {
  assert.equal(READ_TIMEOUT, 15000);
  assert.equal(WRITE_TIMEOUT, 60000);
  const fallback = "Failed to fetch.";
  assert.equal(readError({ code: "ERR_NETWORK" }, fallback), "Connection lost. Check your network and retry.");
  for (const code of ["ECONNABORTED", "ETIMEDOUT"]) {
    assert.match(readError({ code }, fallback), /timed out/);
  }
  assert.match(readError({ response: { status: 429 } }, fallback), /wait/i);
  assert.match(readError({ response: { status: 503, data: { error: "stack" } } }, fallback), /unavailable/);
  assert.equal(readError({ response: { status: 404 } }, fallback), fallback);
  assert.equal(readError(new Error("Session changed"), fallback), fallback);
});

test("an uncertain write asks users to check first, without leaking transport details", () => {
  for (const failure of [{ code: "ERR_NETWORK" }, { code: "ECONNABORTED" },
    { request: {} }, { response: { status: 504, data: { error: "stack" } } }]) {
    const message = writeError(failure, "My Items", "Try again.");
    assert.match(message, /Check My Items before/);
    assert.doesNotMatch(message, /stack|Try again/);
  }
  const rejected = { response: { status: 400, data: { error: "Invalid photo" } } };
  assert.equal(writeError(rejected, "My Items", "Failed"), "Invalid photo");
  assert.equal(writeError(new Error("Session changed"), "My Items", "Failed"), "Failed");
});
