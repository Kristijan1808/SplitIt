import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { getJwtSecret, passwordStamp, prisma, signToken } from "../core.js";

/** Nakon koliko sati korištenja se izdaje novi token (klizna prijava). */
const RENEW_AFTER_SECONDS = 24 * 60 * 60;

/**
 * Klizna prijava:
 * - token vrijedi kratko (AUTH_TOKEN_DAYS, zadano 7 dana), ali se dok se aplikacija koristi
 *   jednom dnevno zamijeni novim (zaglavlje X-SplitIt-Token) pa aktivni korisnik ne ispada;
 * - kod obnove provjerimo da račun još postoji i da lozinka nije promijenjena — nakon promjene
 *   lozinke ostali uređaji ispadnu najkasnije za jedan dan;
 * - istekao/neispravan/opozvan token: zahtjev nastavlja kao neprijavljen, a zaglavlje
 *   X-SplitIt-Auth: expired kaže aplikaciji da obriše spremljenu prijavu.
 * Stari tokeni (izdani prije ove verzije, bez "pv") odmah se zamijene novim — nitko ne ispada.
 */
export async function sessionRefresh(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return next();
  const expire = () => {
    res.setHeader("X-SplitIt-Auth", "expired");
    delete req.headers.authorization;
    next();
  };
  let payload: jwt.JwtPayload;
  try {
    const decoded = jwt.verify(header.slice(7), getJwtSecret(), { algorithms: ["HS256"] });
    if (typeof decoded === "string" || typeof decoded.userId !== "string") return expire();
    payload = decoded;
  } catch {
    return expire();
  }
  const age = Date.now() / 1000 - (payload.iat ?? 0);
  if (payload.pv && age < RENEW_AFTER_SECONDS) return next();
  try {
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, username: true, passwordHash: true },
    });
    if (!user || (payload.pv && payload.pv !== passwordStamp(user.passwordHash))) return expire();
    res.setHeader("X-SplitIt-Token", signToken(user, user.passwordHash));
  } catch {
    // Baza trenutačno nedostupna: pusti zahtjev s postojećim tokenom, obnova ide sljedeći put.
  }
  next();
}
