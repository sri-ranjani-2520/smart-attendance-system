import { Router } from "express";
import { submitAttendance, validateQr } from "../controllers/studentController.js";

const router = Router();

router.get("/validate", validateQr);
router.post("/attendance", submitAttendance);

export default router;

