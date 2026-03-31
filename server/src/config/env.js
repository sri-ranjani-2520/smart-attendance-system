import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({
  path: path.resolve(__dirname, "../../../.env")
});

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 5000),
  mongoUri: process.env.MONGODB_URI || "",
  clientUrl: process.env.CLIENT_URL || "http://localhost:5000",
  visionServiceUrl: process.env.VISION_SERVICE_URL || "http://127.0.0.1:8000",
  visionRequestTimeoutMs: Number(process.env.VISION_REQUEST_TIMEOUT_MS || 60000),
  qrIntervalSeconds: Number(process.env.QR_INTERVAL_SECONDS || 3),
  qrValiditySeconds: Number(process.env.QR_VALIDITY_SECONDS || 60),
  appBaseUrl: process.env.APP_BASE_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:5000",
  referenceImageDir: process.env.REFERENCE_IMAGE_DIR || "ref_imgs"
};
