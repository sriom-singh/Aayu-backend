const prisma = require("../config/prisma");

const SETTING_KEYS = [
  "upi",
  "payeeName",
  "payee_name",
  "whatsapp",
  "freeShipAbove",
  "free_ship_above",
  "shipFee",
  "ship_fee",
  "payMode",
  "pay_mode",
  "notifyEmail",
  "notify_email",
  "prefix",
];

function pick(map, ...keys) {
  for (const k of keys) {
    if (map.has(k) && map.get(k) !== null && map.get(k) !== undefined) {
      return map.get(k);
    }
  }
  return "";
}

function pickNumber(map, fallback, ...keys) {
  for (const k of keys) {
    if (map.has(k)) {
      const n = Number(map.get(k));
      if (Number.isFinite(n) && n >= 0) return n;
    }
  }
  return fallback;
}

function normalizePrefix(value) {
  const clean = String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);
  return clean || "AYV";
}

async function getNextOrderNumber(prefix) {
  const rows = await prisma.$queryRaw`
    SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM order_groups
  `;
  const nextId = Number(rows?.[0]?.next_id || 1);
  return `${normalizePrefix(prefix)}-${String(nextId).padStart(6, "0")}`;
}

async function getSettings() {
  const rows = await prisma.settings.findMany({
    where: { key: { in: SETTING_KEYS } },
    select: { key: true, value: true },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const upi = String(pick(map, "upi")).trim();
  const requestedPayMode = String(pick(map, "payMode", "pay_mode")).trim();
  const prefix = normalizePrefix(pick(map, "prefix"));

  const settings = {
    upi,
    payeeName: String(pick(map, "payeeName", "payee_name")).trim(),
    whatsapp: String(pick(map, "whatsapp")).replace(/\D/g, ""),
    freeShipAbove: pickNumber(map, 0, "freeShipAbove", "free_ship_above"),
    shipFee: pickNumber(map, 0, "shipFee", "ship_fee"),
    payMode: requestedPayMode === "now" && upi ? "now" : "confirm",
    notifyEmail: String(pick(map, "notifyEmail", "notify_email")).trim(),
    prefix,
  };

  const nextId = await getNextOrderNumber(prefix);
  return { settings, nextId };
}

async function saveSettings(input) {
  const upi = String(input.upi || "").trim();
  const payeeName = String(input.payeeName || "").trim();
  const whatsapp = String(input.whatsapp || "").replace(/\D/g, "");
  const freeShipAbove = Math.max(0, Number(input.freeShipAbove) || 0);
  const shipFee = Math.max(0, Number(input.shipFee) || 0);
  const payMode = input.payMode === "now" && upi ? "now" : "confirm";
  const notifyEmail = String(input.notifyEmail || "").trim();
  const prefix = normalizePrefix(input.prefix);

  const pairs = [
    ["upi", upi],
    ["payeeName", payeeName],
    ["whatsapp", whatsapp],
    ["freeShipAbove", String(freeShipAbove)],
    ["shipFee", String(shipFee)],
    ["payMode", payMode],
    ["notifyEmail", notifyEmail],
    ["prefix", prefix],
  ];

  await prisma.$transaction(
    pairs.map(([key, value]) =>
      prisma.settings.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      })
    )
  );

  return getSettings();
}

module.exports = {
  getSettings,
  saveSettings,
  normalizePrefix,
};
