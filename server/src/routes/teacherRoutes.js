import { Router } from "express";
import { createQrSession } from "../controllers/teacherController.js";

const router = Router();

router.post("/session", createQrSession);

export default router;

