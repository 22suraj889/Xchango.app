const test = require("node:test");
const assert = require("node:assert/strict");
const { retrySeconds, secondsLeft } = require("../src/utils/otpRetry");

test("signup uses the server retry interval and defaults to a one-minute cooldown", () => {
  assert.equal(retrySeconds(), 60);
  assert.equal(retrySeconds({ headers: { "retry-after": "17" } }), 17);
  assert.equal(retrySeconds({ data: { retryAfter: 9 } }), 9);
  for (const retryAfter of [null, -4, 0, "bad", Infinity]) {
    assert.equal(retrySeconds({ data: { retryAfter } }), 60);
  }
});

test("countdown rounds up and recovers after the app was backgrounded", () => {
  const deadline = 100000;
  assert.equal(secondsLeft(deadline, 40000), 60);
  assert.equal(secondsLeft(deadline, 99999), 1);
  assert.equal(secondsLeft(deadline, 100000), 0);
  assert.equal(secondsLeft(deadline, 140000), 0);
});
