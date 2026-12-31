const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

function operationId(value) {
  if (value === undefined) return undefined; // Older clients send no identifier.
  if (typeof value !== "string" || !uuid.test(value)) {
    throw Object.assign(new Error("Invalid operation ID"), { status: 400 });
  }
  return value.toLowerCase();
}

function indexOperations(schema, actor) {
  schema.add({ operationId: { type: String, immutable: true, select: false } });
  schema.index({ [actor]: 1, operationId: 1 }, {
    unique: true,
    partialFilterExpression: { operationId: { $type: "string" } },
  });
}

// The unique index arbitrates simultaneous requests across processes. Only the
// winning insert may publish events. Rethrow unrelated collisions and key reuse
// with different content so the normal duplicate-key handler returns 409.
async function saveOperation(document, actor, matches) {
  const Model = document.constructor;
  if (document.operationId) await Model.init();
  try {
    await document.save();
    return { saved: document, created: true };
  } catch (error) {
    if (error.code !== 11000 || !error.keyPattern?.operationId || !document.operationId) throw error;
    const existing = await Model.findOne({
      [actor]: document[actor], operationId: document.operationId,
    }).select("+operationHash");
    if (!existing || !matches(existing)) throw error;
    return { saved: existing, created: false };
  }
}

module.exports = { operationId, indexOperations, saveOperation };
