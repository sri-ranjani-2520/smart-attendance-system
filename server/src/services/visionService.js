import path from "path";
import { fileURLToPath } from "url";
import { readFile } from "fs/promises";
import { env } from "../config/env.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "../../../");

function resolveReferencePath(student) {
  if (student?.referenceImagePath) {
    return path.resolve(projectRoot, student.referenceImagePath);
  }

  return null;
}

function buildFallbackReferencePath(regNo) {
  return path.resolve(projectRoot, env.referenceImageDir, `${regNo}.jpg`);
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
    const data = await response.json().catch(() => null);
    throw Object.assign(new Error(data?.reason || "Vision service request failed"), {
      statusCode: response.status,
      details: data
    });
  }

  return response.json();
}
