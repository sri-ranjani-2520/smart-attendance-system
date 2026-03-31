import path from "path";
import { readFile } from "fs/promises";
import { env } from "../config/env.js";

const serviceRoot = process.cwd();
const RETRYABLE_FETCH_ERRORS = [
  "terminated",
  "fetch failed",
  "socket",
  "econnreset",
  "und_err",
  "timeout",
  "aborterror"
];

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

function isRetryableFetchError(error) {
  const message = String(error?.message || "").toLowerCase();
  return RETRYABLE_FETCH_ERRORS.some((pattern) => message.includes(pattern));
}

async function delay(ms) {
  await new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function postVerificationRequest(baseUrl, payload) {
  return fetch(`${baseUrl}/verify`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(env.visionRequestTimeoutMs)
  });
}

export async function verifyStudentImages({ regNo, images, student }) {
  const referenceImagePath = resolveReferencePath(student) || buildFallbackReferencePath(regNo);
  const referenceImageData = await loadReferenceImageData(referenceImagePath);
  const baseUrl = env.visionServiceUrl.startsWith("http")
    ? env.visionServiceUrl
    : `http://${env.visionServiceUrl}`;
  const payload = {
    regNo,
    referenceImageData,
    images
  };
  let response;

  try {
    response = await postVerificationRequest(baseUrl, payload);
  } catch (error) {
    if (isRetryableFetchError(error)) {
      await delay(1200);
      try {
        response = await postVerificationRequest(baseUrl, payload);
      } catch {
        throw Object.assign(new Error("Verification is taking too long right now. Please wait a few seconds and try again."), {
          statusCode: 504,
          details: { reason: "vision_service_timeout" }
        });
      }
    } else {
      throw Object.assign(new Error("Verification service is temporarily unavailable. Please try again in a few seconds."), {
        statusCode: 503,
        details: { reason: "vision_service_unavailable" }
      });
    }
  }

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
