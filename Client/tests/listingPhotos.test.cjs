const test = require("node:test");
const assert = require("node:assert/strict");
const { compressPhotos } = require("../src/utils/listingPhotos");

function fakeManipulator(events) {
  return {
    manipulate(uri) {
      events.push(uri);
      return {
        resize: (size) => events.push(size),
        release: () => events.push("released"),
        async renderAsync() {
          return {
            release: () => events.push("freed"),
            async saveAsync(options) {
              assert.deepEqual(options, { format: "jpeg", compress: 0.8, base64: true });
              return { base64: uri === "broken" ? null : uri };
            },
          };
        },
      };
    },
  };
}

test("fits the longest side, never enlarges small photos and processes only free slots in order", async () => {
  const events = [];
  const result = await compressPhotos([
    { uri: "wide", width: 3600, height: 2000 },
    { uri: "tall", width: 1900, height: 2400 },
    { uri: "tiny", width: 320, height: 480 },
    { uri: "extra", width: 320, height: 320 },
  ], 3, fakeManipulator(events));
  assert.deepEqual(result, ["wide", "tall", "tiny"].map(data => "data:image/jpeg;base64," + data));
  assert.deepEqual(events, [
    "wide", { width: 1600 }, "freed", "released",
    "tall", { height: 1600 }, "freed", "released",
    "tiny", "freed", "released",
  ]);
});

test("an incomplete conversion rejects the full batch and releases resources", async () => {
  const events = [];
  await assert.rejects(compressPhotos([
    { uri: "ok", width: 400, height: 400 },
    { uri: "broken", width: 400, height: 400 },
  ], 2, fakeManipulator(events)), /encode/);
  assert.deepEqual(events, ["ok", "freed", "released", "broken", "freed", "released"]);
});
