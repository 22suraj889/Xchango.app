const test = require("node:test");
const assert = require("node:assert/strict");
const { deviceCommand } = require("../scripts/startDevice.cjs");

const adapters = {
  wifi: [{ address: "192.168.1.4" }, { address: "fe80::1" }],
  ignored: [{ address: "127.0.0.1" }, { address: "172.32.1.1" },
    { address: "169.254.0.1" }, { address: "10.2.0.1", internal: true }],
};
const multiple = { ...adapters, vpn: [{ address: "172.16.1.1" }] };

test("LAN uses one assigned private IPv4 for Expo and API without mutating the parent", () => {
  const parent = Object.freeze({ CI: "1", EXPO_PUBLIC_API_URL: "https://example.test/api" });
  const { args, env } = deviceCommand([], adapters, parent);
  assert.deepEqual(args, [require.resolve("expo/bin/cli"), "start", "--lan"]);
  assert.deepEqual(env, { CI: "1", EXPO_PUBLIC_API_URL: "http://192.168.1.4:5000/api",
    REACT_NATIVE_PACKAGER_HOSTNAME: "192.168.1.4" });
});

test("ambiguous or unavailable LAN addresses require an explicit choice", () => {
  assert.throws(() => deviceCommand([], multiple, {}), /--host-ip/);
  assert.throws(() => deviceCommand([], {}, {}), /--usb/);
  for (const ip of ["8.8.8.8", "10.0.0.1", "192.168.1.4:5000", "127.0.0.1"]) {
    assert.throws(() => deviceCommand(["--host-ip", ip], adapters, {}));
  }
  const { env } = deviceCommand(["--host-ip", "172.16.1.1", "--api-port", "5014"], multiple, {});
  assert.equal(env.EXPO_PUBLIC_API_URL, "http://172.16.1.1:5014/api");
  assert.equal(env.REACT_NATIVE_PACKAGER_HOSTNAME, "172.16.1.1");
});

test("USB uses loopback only and forwards the Metro worker limit", () => {
  const { args, env } = deviceCommand(["--usb", "--api-port", "5014", "--max-workers", "1"],
    {}, { REACT_NATIVE_PACKAGER_HOSTNAME: "192.168.1.4", EXPO_OFFLINE: "1" });
  assert.deepEqual(args.slice(1), ["start", "--localhost", "--max-workers", "1"]);
  assert.deepEqual(env, { EXPO_OFFLINE: "1", EXPO_PUBLIC_API_URL: "http://127.0.0.1:5014/api" });
});

test("invalid arguments cannot launch Expo", () => {
  for (const args of [["--usb", "--host-ip", "192.168.1.4"], ["--host-ip"], ["--foo"],
    ["--max-workers", "-1"], ["--api-port", "0"], ["--api-port", "65536"], ["--api-port", "50/api"]]) {
    assert.throws(() => deviceCommand(args, adapters, {}));
  }
});
