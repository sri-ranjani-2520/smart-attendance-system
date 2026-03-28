import path from "path";
import { fileURLToPath } from "url";
import cors from "cors";
import express from "express";
import morgan from "morgan";
import attendanceRoutes from "./routes/attendanceRoutes.js";
import healthRoutes from "./routes/healthRoutes.js";
import studentAdminRoutes from "./routes/studentAdminRoutes.js";
import studentRoutes from "./routes/studentRoutes.js";
import teacherRoutes from "./routes/teacherRoutes.js";
import { errorHandler } from "./middleware/errorHandler.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(morgan("dev"));
  app.use(express.json({ limit: "15mb" }));
  app.use(express.urlencoded({ extended: true }));

  app.use("/api/health", healthRoutes);
  app.use("/api/attendance", attendanceRoutes);
  app.use("/api/admin/students", studentAdminRoutes);
  app.use("/api/teacher", teacherRoutes);
  app.use("/api/student", studentRoutes);

  const clientPath = path.resolve(__dirname, "../../client/public");
  app.use(express.static(clientPath));

  app.use(errorHandler);

  return app;
}
