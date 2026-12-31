const { isUnconfirmed, readError, writeError, READ_TIMEOUT, WRITE_TIMEOUT } = require("./network");

// A form owns this guard until unmount. Switching to a read after a lost
// acknowledgement also protects against double taps before React rerenders.
function createListingSubmission(client, itemId, randomUUID) {
  let busy = false;
  let pendingId = null;

  return async function submit(payload) {
    if (busy) return;
    busy = true;
    let operationId;
    try {
      if (pendingId !== null) {
        const { data } = await client.get("/items/mine", { timeout: READ_TIMEOUT });
        const match = data.items.find(item =>
          itemId ? item._id === itemId : item.operationId === pendingId
        );
        pendingId = null;
        if (!match) return { message: "Couldn’t verify this save in My Items. Check before submitting again." };
        return {
          message: itemId
            ? `My Items shows “${match.name}” (₹${match.worth}). Review your changes before saving again.`
            : `My Items already contains “${match.name}”. Review it before submitting again.`,
        };
      }
      if (!payload) return;
      const options = { timeout: WRITE_TIMEOUT };
      if (!itemId) operationId = randomUUID();
      const { data } = itemId
        ? await client.put(`/items/${itemId}`, payload, options)
        : await client.post("/items", { ...payload, operationId }, options);
      return data.success ? { success: true } : { message: "Couldn’t save this listing." };
    } catch (error) {
      if (pendingId !== null) {
        return { needsCheck: true, message: readError(error, "Couldn’t check My Items.") };
      }
      if (isUnconfirmed(error)) pendingId = itemId || operationId || null;
      return {
        needsCheck: pendingId !== null,
        message: writeError(error, "My Items", "Couldn’t save this listing."),
      };
    } finally {
      busy = false;
    }
  };
}

module.exports = { createListingSubmission };
