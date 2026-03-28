import { Router } from "express";
import { registerStudent } from "../controllers/studentAdminController.js";

const router = Router();

router.post("/register", registerStudent);

export default router;

