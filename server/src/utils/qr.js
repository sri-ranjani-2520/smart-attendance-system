export function buildQrToken(date, slot, intervalNumber) {
  const compactDate = String(date || "").replace(/[^0-9A-Za-z]/g, "");
  const compactSlot = String(slot || "").replace(/[^0-9A-Za-z]/g, "").toUpperCase();
  return `QR_${compactDate}_${compactSlot}_${intervalNumber}`;
}

export function parseScannedInterval(token) {
  const parts = String(token || "").split("_");
  if (parts.length < 2) {
    return null;
  }

  const parsed = Number(parts[parts.length - 1]);
  return Number.isFinite(parsed) ? parsed : null;
}
