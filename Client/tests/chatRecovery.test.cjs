const { test } = require("node:test");
const assert = require("node:assert/strict");
const { hasNewReply } = require("../src/utils/chatRecovery");

const pending = { operationId: "sent", draft: "Hi" };
const row = (sender, operationId) => ({ sender, operationId, text: "Hi" });

test("only the author's exact send can clear the pending draft", () => {
  assert.equal(hasNewReply([row("me", "other"), row("peer", "sent")], pending, "me"), false);
  assert.equal(hasNewReply([row({ _id: "me" }, "sent")], pending, "me"), true);
  assert.equal(hasNewReply([row("me", "sent")], pending, "me"), true);
});

test("missing operation IDs never prove a pending reply was delivered", () => {
  assert.equal(hasNewReply([row("me")], pending, "me"), false);
  assert.equal(hasNewReply([row("me")], {}, "me"), false);
});
