import { Attendance } from "../models/Attendance.js";
import { QrSession } from "../models/QrSession.js";
import { Student } from "../models/Student.js";
import path from "path";
import { access } from "fs/promises";
import { SLOTS } from "../utils/constants.js";
import { env } from "../config/env.js";
import { verifyStudentImages } from "../services/visionService.js";
import { parseScannedInterval } from "../utils/qr.js";

const serviceRoot = process.cwd();

function buildReferenceImagePath(regNo) {
  return path.resolve(serviceRoot, env.referenceImageDir, `${regNo}.jpg`);
}

async function hasRegisteredReferenceImage(regNo) {
  try {
    await access(buildReferenceImagePath(regNo));
    return true;
  } catch {
    return false;
  }
}

export async function validateQr(req, res, next) {
  try {
    const { token, date, slot } = req.query;

    if (!token || !date || !slot) {
      return res.status(400).json({ error: "token, date and slot are required" });
    }

    const session = await QrSession.findOne({ token, date, slot, active: true }).lean();
    if (!session) {
      return res.status(404).json({ error: "QR session not found or expired" });
    }

    const scannedInterval = parseScannedInterval(token);
    const tokenAgeSeconds = scannedInterval === null
      ? Number.POSITIVE_INFINITY
      : Math.floor(Date.now() / 1000) - (scannedInterval * env.qrIntervalSeconds);

    if (scannedInterval === null || tokenAgeSeconds > env.qrValiditySeconds) {
      return res.status(400).json({ error: "QR expired" });
    }

    return res.json({
      valid: true,
      token,
      date,
      slot,
      expiresAt: session.expiresAt
    });
  } catch (error) {
    return next(error);
  }
}

export async function submitAttendance(req, res, next) {
  try {
    const { regNo, token, date, slot, images } = req.body;

    if (!regNo || !token || !date || !slot || !Array.isArray(images)) {
      return res.status(400).json({ error: "regNo, token, date, slot and images are required" });
    }

    if (images.length !== 3) {
      return res.status(400).json({ error: "Exactly 3 images are required" });
    }

    if (!SLOTS.includes(slot)) {
      return res.status(400).json({ error: "Invalid slot" });
    }

    const session = await QrSession.findOne({ token, date, slot, active: true });
    if (!session) {
      return res.status(400).json({ error: "QR session not found or expired" });
    }

    const scannedInterval = parseScannedInterval(token);
    const tokenAgeSeconds = scannedInterval === null
      ? Number.POSITIVE_INFINITY
      : Math.floor(Date.now() / 1000) - (scannedInterval * env.qrIntervalSeconds);
    if (scannedInterval === null || tokenAgeSeconds > env.qrValiditySeconds) {
      return res.status(400).json({ error: "QR expired" });
    }

    const normalizedRegNo = regNo.trim().toUpperCase();
    const existingAttendance = await Attendance.findOne({
      regNo: normalizedRegNo,
      date,
      slot
    }).lean();

    if (existingAttendance) {
      return res.status(409).json({ error: "Attendance already marked for this student, date and slot" });
    }

    const student = await Student.findOne({ regNo: normalizedRegNo }).lean();
    const isActiveStudent = Boolean(student?.active) || await hasRegisteredReferenceImage(normalizedRegNo);
    if (!isActiveStudent) {
      return res.status(403).json({ error: "Only registered active members can mark attendance" });
    }

    let verification;
    try {
      verification = await verifyStudentImages({
        regNo: normalizedRegNo,
        images,
        student
      });
    } catch (error) {
      return res.status(error.statusCode || 500).json({
        error: error.message,
        verification: error.details || null
      });
    }

    if (!verification.verified) {
      return res.status(400).json({
        error: verification.reason || "Face mismatch / liveness failed",
        verification
      });
    }

    const attendance = await Attendance.create({
      regNo: normalizedRegNo,
      date,
      slot,
      qrToken: token,
      verificationScore: verification.score || 0,
      verificationDetails: verification
    });

    return res.status(201).json({
      message: `Attendance marked for ${normalizedRegNo}`,
      attendance
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: "Attendance already exists" });
    }

    return next(error);
  }
}
