import QRCode from "qrcode";
import { QrSession } from "../models/QrSession.js";
import { env } from "../config/env.js";
import { SLOTS } from "../utils/constants.js";

export async function createQrSession(req, res, next) {
  try {
    const { date, slot } = req.body;

    if (!date || !slot) {
      return res.status(400).json({ error: "date and slot are required" });
    }

    if (!SLOTS.includes(slot)) {
      return res.status(400).json({ error: "Invalid slot selected" });
    }

    const intervalNumber = Math.floor(Date.now() / 1000 / env.qrIntervalSeconds);
    const token = `QR_${intervalNumber}`;
    const expiresAt = new Date((intervalNumber + env.maxIntervalDrift) * env.qrIntervalSeconds * 1000);

    await QrSession.findOneAndUpdate(
      { token },
      {
        token,
        date,
        slot,
        intervalNumber,
        expiresAt,
        active: true
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true
      }
    );

    const studentUrl = `${env.appBaseUrl}/student.html?token=${encodeURIComponent(token)}&date=${encodeURIComponent(date)}&slot=${encodeURIComponent(slot)}`;
    const qrDataUrl = await QRCode.toDataURL(studentUrl);

    return res.json({
      token,
      studentUrl,
      qrDataUrl,
      expiresAt
    });
  } catch (error) {
    return next(error);
  }
}

