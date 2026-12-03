// IPv4 subnetting maths. IPs are handled as unsigned 32-bit integers.
//
//   mask      = first `prefix` bits set to 1
//   network   = ip AND mask
//   broadcast = network OR (NOT mask)
//   hosts     = 2^(32 - prefix) - 2   (network and broadcast are not usable)

// ---------- conversion helpers ----------

export function ipToInt(ip) {
  const parts = String(ip).trim().split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const n = Number(p);
    if (n > 255) return null;
    value = value * 256 + n;
  }
  return value; // 0 .. 4294967295
}

export function intToIp(value) {
  return [24, 16, 8, 0].map((shift) => Math.floor(value / 2 ** shift) % 256).join(".");
}

export function prefixToMaskInt(prefix) {
  if (prefix === 0) return 0;
  // (2^32 - 2^(32-prefix)) is `prefix` ones followed by zeros, without 32-bit sign problems
  return 2 ** 32 - 2 ** (32 - prefix);
}

export function maskToPrefix(mask) {
  const m = ipToInt(mask);
  if (m === null) return null;
  const bits = m.toString(2).padStart(32, "0");
  // a valid mask is all 1s followed by all 0s
  if (!/^1*0*$/.test(bits)) return null;
  return bits.indexOf("0") === -1 ? 32 : bits.indexOf("0");
}

export function toBinaryOctets(value) {
  return value
    .toString(2)
    .padStart(32, "0")
    .match(/.{8}/g);
}

// AND / OR on values that may exceed 2^31, done on 16-bit halves to stay unsigned
function and32(a, b) {
  const hi = (Math.floor(a / 65536) & Math.floor(b / 65536)) >>> 0;
  const lo = ((a % 65536) & (b % 65536)) >>> 0;
  return hi * 65536 + lo;
}

// ---------- parsing the user's input ----------

// Accepts "192.168.1.10/27", or ip + prefix ("27" or "/27"), or ip + dotted mask.
export function parseInput(ipText, maskText) {
  let ip = String(ipText).trim();
  let mask = String(maskText ?? "").trim();

  if (ip.includes("/")) {
    const [a, b] = ip.split("/");
    ip = a.trim();
    mask = b.trim();
  }

  const ipInt = ipToInt(ip);
  if (ipInt === null) return { error: "Enter a valid IPv4 address like 192.168.1.10" };

  mask = mask.replace(/^\//, "");
  if (mask === "") return { error: "Enter a prefix length (like 27) or a subnet mask" };

  let prefix;
  if (mask.includes(".")) {
    prefix = maskToPrefix(mask);
    if (prefix === null) return { error: "That is not a valid subnet mask (ones must come before zeros)" };
  } else {
    if (!/^\d{1,2}$/.test(mask)) return { error: "Prefix must be a number from 0 to 32" };
    prefix = Number(mask);
    if (prefix > 32) return { error: "Prefix must be a number from 0 to 32" };
  }
  return { ipInt, prefix };
}

// ---------- analysis ----------

function ipClass(firstOctet) {
  if (firstOctet < 128) return "A";
  if (firstOctet < 192) return "B";
  if (firstOctet < 224) return "C";
  if (firstOctet < 240) return "D (multicast)";
  return "E (reserved)";
}

function isPrivate(ipInt) {
  const [a, b] = intToIp(ipInt).split(".").map(Number);
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

export function analyzeSubnet(ipInt, prefix) {
  const maskInt = prefixToMaskInt(prefix);
  const networkInt = and32(ipInt, maskInt);
  const size = 2 ** (32 - prefix);
  const broadcastInt = networkInt + size - 1;

  let firstHost;
  let lastHost;
  let usableHosts;
  if (prefix === 32) {
    firstHost = lastHost = networkInt;
    usableHosts = 1;
  } else if (prefix === 31) {
    // point-to-point link (RFC 3021): both addresses are usable
    firstHost = networkInt;
    lastHost = broadcastInt;
    usableHosts = 2;
  } else {
    firstHost = networkInt + 1;
    lastHost = broadcastInt - 1;
    usableHosts = size - 2;
  }

  return {
    prefix,
    ip: intToIp(ipInt),
    mask: intToIp(maskInt),
    wildcard: intToIp(2 ** 32 - 1 - maskInt),
    network: intToIp(networkInt),
    broadcast: intToIp(broadcastInt),
    firstHost: intToIp(firstHost),
    lastHost: intToIp(lastHost),
    totalAddresses: size,
    usableHosts,
    ipClass: ipClass(Number(intToIp(ipInt).split(".")[0])),
    isPrivate: isPrivate(ipInt),
    networkInt,
    maskInt,
    ipBinary: toBinaryOctets(ipInt),
    maskBinary: toBinaryOctets(maskInt),
  };
}

// Divide a network into equal smaller subnets with a longer prefix.
export function splitSubnet(networkInt, prefix, newPrefix, limit = 16) {
  if (newPrefix <= prefix || newPrefix > 32) return { subnets: [], total: 0 };
  const total = 2 ** (newPrefix - prefix);
  const size = 2 ** (32 - newPrefix);
  const subnets = [];
  for (let i = 0; i < Math.min(total, limit); i++) {
    const info = analyzeSubnet(networkInt + i * size, newPrefix);
    subnets.push(info);
  }
  return { subnets, total };
}

// ---------- practice questions ----------

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function randomHostIp() {
  const base = pick([
    () => `192.168.${randInt(0, 255)}`,
    () => `10.${randInt(0, 255)}.${randInt(0, 255)}`,
    () => `172.${randInt(16, 31)}.${randInt(0, 255)}`,
  ])();
  return `${base}.${randInt(1, 254)}`;
}

// Each question: { type, text, answer (string), hint, explanation }
export function makeQuestion() {
  const type = pick(["hosts", "network", "broadcast", "mask", "prefixFor"]);

  if (type === "hosts") {
    const prefix = randInt(20, 30);
    const answer = 2 ** (32 - prefix) - 2;
    return {
      type,
      text: `How many usable host addresses are in a /${prefix} network?`,
      answer: String(answer),
      hint: "Usable hosts = 2^(32 − prefix) − 2",
      explanation: `32 − ${prefix} = ${32 - prefix} host bits. 2^${32 - prefix} = ${2 ** (32 - prefix)} addresses, minus the network and broadcast addresses = ${answer}.`,
    };
  }

  if (type === "network" || type === "broadcast") {
    const prefix = randInt(20, 29);
    const ip = randomHostIp();
    const info = analyzeSubnet(ipToInt(ip), prefix);
    const isNet = type === "network";
    return {
      type,
      text: `What is the ${isNet ? "network" : "broadcast"} address of ${ip}/${prefix}?`,
      answer: isNet ? info.network : info.broadcast,
      hint: isNet
        ? "Network address = IP AND subnet mask"
        : "Broadcast = network address with every host bit set to 1",
      explanation: `Mask for /${prefix} is ${info.mask}. The block size is ${info.totalAddresses}, so ${ip} falls in the block starting at ${info.network} and ending at ${info.broadcast}.`,
    };
  }

  if (type === "mask") {
    const prefix = randInt(17, 30);
    const info = analyzeSubnet(ipToInt("10.0.0.0"), prefix);
    return {
      type,
      text: `What is the dotted-decimal subnet mask for /${prefix}?`,
      answer: info.mask,
      hint: `Write ${prefix} ones followed by ${32 - prefix} zeros, then convert each group of 8 bits.`,
      explanation: `${info.maskBinary.join(".")} converts to ${info.mask}.`,
    };
  }

  // prefixFor: smallest network (largest prefix) that fits N hosts
  const hostsNeeded = pick([10, 20, 30, 50, 60, 100, 120, 200, 250, 500, 1000]);
  let prefix = 30;
  while (prefix > 0 && 2 ** (32 - prefix) - 2 < hostsNeeded) prefix--;
  return {
    type,
    text: `A department needs ${hostsNeeded} hosts. What is the longest prefix length (smallest subnet) that fits them? Answer as a number, e.g. 27.`,
    answer: String(prefix),
    hint: "Find the smallest power of 2 that is at least hosts + 2.",
    explanation: `/${prefix} gives ${2 ** (32 - prefix) - 2} usable hosts, enough for ${hostsNeeded}. /${prefix + 1} would give only ${2 ** (32 - prefix - 1) - 2}.`,
  };
}

export function checkQuestion(question, response) {
  const given = String(response).trim().replace(/^\//, "");
  return given === question.answer;
}
