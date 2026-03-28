import path from "path";
import { readFile } from "fs/promises";
import { env } from "../config/env.js";

const serviceRoot = process.cwd();

function resolveReferencePath(student) {
  if (student?.referenceImagePath) {
    return path.resolve(serviceRoot, student.referenceImagePath);
  }

  return null;
}

function buildFallbackReferencePath(regNo) {
  return path.resolve(serviceRoot, env.referenceImageDir, `${regNo}.jpg`);
}

async function loadReferenceImageData(referenceImagePath) {
  const fileBuffer = await readFile(referenceImagePath);
  return `data:image/jpeg;base64,${fileBuffer.toString("base64")}`;
}

export async function verifyStudentImages({ regNo, images, student }) {
  const referenceImagePath = resolveReferencePath(student) || buildFallbackReferencePath(regNo);
  const referenceImageData = await loadReferenceImageData(referenceImagePath);
  const baseUrl = env.visionServiceUrl.startsWith("http")
    ? env.visionServiceUrl
    : `http://${env.visionServiceUrl}`;

  const response = await fetch(`${baseUrl}/verify`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      regNo,
      referenceImageData,
      images
    })
  });

  if (!response.ok) {
    const rawText = await response.text();
    let data = null;

    try {
      data = rawText ? JSON.parse(rawText) : null;
    } catch {
      data = null;
    }

    throw Object.assign(new Error(data?.reason || rawText || "Vision service request failed"), {
      statusCode: response.status,
      details: data || { raw: rawText || null }
    });
  }

  return response.json();
}
