import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import usersRouter from "./users";
import friendshipsRouter from "./friendships";
import questsRouter from "./quests";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(usersRouter);
router.use(friendshipsRouter);
router.use(questsRouter);

export default router;
