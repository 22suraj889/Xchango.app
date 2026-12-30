const { spawnSync } = require("node:child_process");
const { isIPv4 } = require("node:net");
const { networkInterfaces } = require("node:os");
const { parseArgs } = require("node:util");

function lanAddress(interfaces, requested) {
  const addresses = new Set();
  for (const { address, internal } of Object.values(interfaces).flat()) {
    if (internal || !isIPv4(address)) continue;
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address)) addresses.add(address);
  }
  if (!addresses.size) throw new Error("Join a trusted private network or use --usb with Android.");
  if (!requested && addresses.size === 1) return [...addresses][0];
  if (!addresses.has(requested)) {
    throw new Error("Select the address reachable by your phone with --host-ip. Options: " +
      [...addresses].join(", "));
  }
  return requested;
}

function deviceCommand(args, interfaces, parent) {
  const { values } = parseArgs({ args, options: {
    usb: { type: "boolean" },
    "host-ip": { type: "string" },
    "api-port": { type: "string", default: "5000" },
    "max-workers": { type: "string" },
  } });
  const { usb, "host-ip": ip, "api-port": port, "max-workers": workers } = values;
  if (usb && ip !== undefined) throw new Error("Choose either --usb or --host-ip.");
  if (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535) {
    throw new Error("--api-port must be between 1 and 65535.");
  }
  const host = usb ? "127.0.0.1" : lanAddress(interfaces, ip);
  // Override the configured endpoint only for this Expo development process.
  const env = { ...parent, EXPO_PUBLIC_API_URL: `http://${host}:${port}/api` };
  if (usb) delete env.REACT_NATIVE_PACKAGER_HOSTNAME;
  else env.REACT_NATIVE_PACKAGER_HOSTNAME = host;

  const expo = [require.resolve("expo/bin/cli"), "start", usb ? "--localhost" : "--lan"];
  if (workers !== undefined) {
    if (!/^[1-9]\d*$/.test(workers)) throw new Error("--max-workers must be a positive integer.");
    expo.push("--max-workers", workers);
  }
  return { args: expo, env };
}

if (require.main === module) {
  try {
    const { args, env } = deviceCommand(process.argv.slice(2), networkInterfaces(), process.env);
    console.log("Development API and chat host selected via", env.EXPO_PUBLIC_API_URL);
    const result = spawnSync(process.execPath, args, { env, stdio: "inherit" });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { deviceCommand };
