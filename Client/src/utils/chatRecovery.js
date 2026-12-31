// A different device may have sent identical text. Never infer delivery
// from content, including for older messages without operation IDs.
function hasNewReply(messages, pending, userId) {
  return !!pending.operationId && messages.some(row =>
    (row.sender?._id ?? row.sender) === userId && row.operationId === pending.operationId
  );
}

module.exports = { hasNewReply };
