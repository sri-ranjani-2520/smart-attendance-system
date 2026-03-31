import QRCode from "qrcode";
import { QrSession } from "../models/QrSession.js";
import { env } from "../config/env.js";
import { SLOTS } from "../utils/constants.js";
import { buildQrToken } from "../utils/qr.js";

export async function createQrSession(req, res, next) {
  try {
    const { date, slot } = req.body;

    if (!date || !slot) {
      return res.status(400).json({ error: "date and slot are required" });
    }

    if (!SLOTS.includes(slot)) {
      return res.status(400).json({ error: "Invalid slot selected" });
    }

    const currentIntervalNumber = Math.floor(Date.now() / 1000 / env.qrIntervalSeconds);
    const bundleSize = Math.max(Math.ceil(env.qrValiditySeconds / env.qrIntervalSeconds) + 2, 3);
    const intervals = Array.from({ length: bundleSize }, (_, index) => currentIntervalNumber + index);
    const sessions = intervals.map((intervalNumber) => {
      const token = buildQrToken(date, slot, intervalNumber);
      const intervalStartMs = intervalNumber * env.qrIntervalSeconds * 1000;
      const expiresAt = new Date(intervalStartMs + env.qrValiditySeconds * 1000);

      return {
        token,
        date,
        slot,
        intervalNumber,
        expiresAt,
        active: true
      };
    });

    await QrSession.bulkWrite(
      sessions.map((session) => ({
        updateOne: {
          filter: { token: session.token },
          update: session,
          upsert: true
        }
      }))
    );

    const payloadSessions = await Promise.all(
      sessions.map(async (session) => {
        const studentUrl = `${env.appBaseUrl}/student.html?token=${encodeURIComponent(session.token)}&date=${encodeURIComponent(date)}&slot=${encodeURIComponent(slot)}`;
        const qrDataUrl = await QRCode.toDataURL(studentUrl);

        return {
          token: session.token,
          intervalNumber: session.intervalNumber,
          expiresAt: session.expiresAt,
          studentUrl,
          qrDataUrl
        };
      })
    );

    return res.json({
      token: payloadSessions[0]?.token || null,
      studentUrl: payloadSessions[0]?.studentUrl || "",
      qrDataUrl: payloadSessions[0]?.qrDataUrl || "",
      expiresAt: payloadSessions[0]?.expiresAt || null,
      sessions: payloadSessions
    });
  } catch (error) {
    return next(error);
  }
}
