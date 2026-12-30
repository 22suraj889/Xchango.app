const test = require("node:test");
const assert = require("node:assert/strict");
const axios = require("axios");

const env = {
  NODE_ENV: "production",
  RESEND_API_KEY: "fixture-email-key",
  OTP_EMAIL_FROM: "Xchango <test@example.test>",
  MSG91_AUTH_KEY: "fixture-sms-key",
  MSG91_TEMPLATE_ID: "fixture-template",
};
require.cache[require.resolve("../config/env")] = { exports: env };
const { configured, deliver } = require("../utils/otpDelivery");
const handleError = require("../middlewares/error.middleware");

test("provider calls require explicit production and complete configuration", async t => {
  const post = t.mock.method(axios, "post", async () => assert.fail("unexpected request"));
  assert.equal(configured(), true);
  for (const key of Object.keys(env)) {
    const saved = env[key];
    env[key] = key === "NODE_ENV" ? "development" : " ";
    assert.equal(configured(), false);
    await assert.rejects(deliver("email", "test@example.test", "123456"), { otpStatus: 503 });
    env[key] = saved;
  }
  assert.equal(post.mock.callCount(), 0);
});

test("Resend and MSG91 receive only the appropriate credentials and six-digit code", async t => {
  const post = t.mock.method(axios, "post", async url => ({
    status: 200, data: url.includes("resend") ? {id:"mail-id"} : {type:"success",request_id:"sms-id"},
  }));
  await deliver("email", "test@example.test", "123456");
  await deliver("sms", "+919876543210", "654321");
  const [mail, sms] = post.mock.calls.map(call => call.arguments);
  assert.equal(mail[0], "https://api.resend.com/emails");
  assert.equal(mail[1].from, env.OTP_EMAIL_FROM);
  assert.deepEqual(mail[1].to, ["test@example.test"]);
  assert.match(mail[1].text, /123456/);
  assert.equal(mail[2].headers.Authorization, "Bearer " + env.RESEND_API_KEY);
  assert.equal(sms[0], "https://control.msg91.com/api/v5/otp");
  assert.equal(sms[2].headers.authkey, env.MSG91_AUTH_KEY);
  assert.deepEqual(sms[2].params, { template_id: env.MSG91_TEMPLATE_ID,
    mobile: "919876543210", otp: "654321", otp_length: 6, otp_expiry: 5 });
  for (const [, , config] of [mail, sms]) {
    assert.equal(config.maxRedirects, 0);
    assert.ok(config.timeout > 0 && config.timeout <= 10000);
  }
});

test("provider rejections, missing receipts, throttling and timeouts yield safe errors", async t => {
  const log = t.mock.method(console, "error", () => {});
  let reply;
  t.mock.method(axios, "post", async () => {
    if (reply instanceof Error) throw reply;
    return {status:200, data:reply};
  });
  for (const [channel, response, expected] of [
    ["sms", {type:"error",message:"private"}, 502],
    ["sms", {type:"success"}, 502],
    ["email", {}, 502],
    ["email", new Error("private"), 502],
    ["sms", Object.assign(new Error("private"), {response:{status:429}}), 429],
  ]) {
    reply = response;
    await assert.rejects(deliver(channel, channel === "sms" ? "+919876543210" : "test@example.test", "123456"), err => {
      assert.equal(err.otpStatus, expected);
      assert.doesNotMatch(err.message, /private|123456/);
      const res = {status(code){this.code=code;return this},json(body){this.body=body}};
      handleError(err, {}, res, assert.fail);
      assert.equal(res.code, expected);
      assert.equal(res.body.success, false);
      assert.doesNotMatch(JSON.stringify(res.body), /private|123456|fixture|test@example/);
      return true;
    });
  }
  assert.equal(log.mock.callCount(), 0);
});
