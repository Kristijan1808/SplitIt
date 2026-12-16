import type { RequestHandler } from "express";
import { getUserFromRequest, prisma } from "../core.js";

export const requireGlobalAdmin: RequestHandler = async (req, res, next) => {
  try {
    const auth = getUserFromRequest(req);
    if (!auth) return res.status(401).json({ error: "Not logged in" });

    const user = await prisma.user.findUnique({
      where: { id: auth.id },
      select: { id: true, isAdmin: true },
    });
    if (!user?.isAdmin)
      return res.status(403).json({ error: "Global administrator access required" });

    res.locals.adminUserId = user.id;
    next();
  } catch (error) {
    next(error);
  }
};
