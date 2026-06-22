import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import { getMe, login } from "./auth.controller";
import { loginSchema } from "./auth.validation";

const router = Router();

router.post("/login", validate({ body: loginSchema }), login);
router.get("/me", authenticate, getMe);

export default router;
