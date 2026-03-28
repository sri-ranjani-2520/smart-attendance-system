import { Router } from "express";
import { exportAttendance, listAttendance } from "../controllers/attendanceController.js";

const router = Router();

router.get("/", listAttendance);
router.get("/export", exportAttendance);

export default router;

