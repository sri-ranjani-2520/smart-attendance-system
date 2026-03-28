import path from "path";
import { fileURLToPath } from "url";
import { env } from "../config/env.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveReferencePath(student) {
  if (student?.referenceImagePath) {
    return path.resolve(__dirname, "../../", student.referenceImagePath);
  }

  return null;
}

function buildFallbackReferencePath(regNo) {
  return path.resolve(__dirname, "../../", env.referenceImageDir, `${regNo}.jpg`);
}

export async function verifyStudentImages({ regNo, images, student }) {
  const referenceImagePath = resolveReferencePath(student) || buildFallbackReferencePath(regNo);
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
      referenceImagePath,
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
