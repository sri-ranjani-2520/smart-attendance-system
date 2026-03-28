import { Attendance } from "../models/Attendance.js";

function buildFilters(query) {
  const filters = {};

  if (query.date) {
    filters.date = query.date;
  }

  if (query.slot) {
    filters.slot = query.slot;
  }

  if (query.regNo) {
    filters.regNo = query.regNo.trim().toUpperCase();
  }

  return filters;
}

function toCsv(rows) {
  const headers = ["regNo", "date", "slot", "timestamp", "verificationScore", "qrToken"];
  const lines = [
    headers.join(","),
    ...rows.map((row) =>
      headers
        .map((header) => `"${String(row[header] ?? "").replaceAll('"', '""')}"`)
        .join(",")
    )
  ];

  return lines.join("\n");
}

export async function listAttendance(req, res, next) {
  try {
    const filters = buildFilters(req.query);
    const records = await Attendance.find(filters)
      .sort({ timestamp: -1 })
      .limit(500)
      .lean();

    return res.json({
      count: records.length,
      records
    });
  } catch (error) {
    return next(error);
  }
}

export async function exportAttendance(req, res, next) {
  try {
    const filters = buildFilters(req.query);
    const records = await Attendance.find(filters)
      .sort({ timestamp: -1 })
      .lean();

    const csv = toCsv(records);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", "attachment; filename=attendance.csv");
    return res.status(200).send(csv);
  } catch (error) {
    return next(error);
  }
}

