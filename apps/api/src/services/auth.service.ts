import type { Request, Response, NextFunction } from "express";
import { Prisma } from "@prisma/client";
import {
  createToken,
  signToken,
  getUserFromRequest,
  normalizeUsername,
  prisma
} from "../core.js";
import * as schemas from "../schemas/schemas.js";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import { z } from "zod";
import { imageDataUrl } from "./image-data-url.js";

const googleAuthClient = new OAuth2Client();

export class AuthService {
  register = async (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const body =
        schemas.registerSchema.parse(req.body);

      if (
        body.password !==
        body.repeatPassword
      ) {
        return res.status(400).json({
          error:
            "Passwords do not match"
        });
      }

      const username =
        normalizeUsername(
          body.username
        );

      const existingUser =
        await prisma.user.findUnique({
          where: { username }
        });

      if (existingUser) {
        return res.status(409).json({
          error:
            "Username already exists"
        });
      }

      // E-mail ne smije biti zauzet ni kao e-mail ni kao korisničko ime (Google računi koriste e-mail kao ime).
      const emailTaken = await prisma.user.findFirst({
        where: { OR: [{ email: body.email }, { username: body.email }] },
        select: { id: true }
      });
      if (emailTaken) {
        return res.status(409).json({ error: "Email already exists" });
      }

      const passwordHash =
        await bcrypt.hash(
          body.password,
          12
        );

      const user =
        await prisma.user.create({
          data: {
            username,
            email: body.email,
            passwordHash
          },

          select: {
            id: true,
            username: true
          }
        });

      res.status(201).json({
        token: await createToken(user),
        user
      });
    } catch (error) {
      next(error);
    }
  
  };

  login = async (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const body =
        schemas.authSchema.parse(req.body);

      const username =
        normalizeUsername(
          body.username
        );

      const user =
        (await prisma.user.findUnique({
          where: { username }
        })) ??
        (username.includes("@")
          ? await prisma.user.findUnique({ where: { email: username } })
          : null);

      if (!user) {
        return res.status(401).json({
          error:
            "Invalid username or password"
        });
      }

      const validPassword =
        await bcrypt.compare(
          body.password,
          user.passwordHash
        );

      if (!validPassword) {
        return res.status(401).json({
          error:
            "Invalid username or password"
        });
      }

      res.json({
        token: await createToken({
          id: user.id,
          username: user.username
        }),

        user: {
          id: user.id,
          username: user.username,
          avatarImage: user.avatarImage ?? null
        }
      });
    } catch (error) {
      next(error);
    }
  
  };

  google = async (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const { credential } = schemas.googleAuthSchema.parse(req.body);
      const clientId = process.env.GOOGLE_CLIENT_ID;

      if (!clientId) {
        return res.status(503).json({
          error: "Google sign-in is not configured"
        });
      }

      let payload;
      try {
        const ticket = await googleAuthClient.verifyIdToken({
          idToken: credential,
          audience: clientId
        });
        payload = ticket.getPayload();
      } catch {
        return res.status(401).json({
          error: "Invalid Google credential"
        });
      }

      if (!payload?.sub || !payload.email || payload.email_verified !== true) {
        return res.status(401).json({
          error: "A verified Google email is required"
        });
      }

      const user = await prisma.user.findUnique({
        where: { googleSubject: payload.sub },
        select: { id: true, username: true, avatarImage: true }
      });

      if (user) {
        return res.json({ token: await createToken(user), user });
      }

      const username = normalizeUsername(payload.email);
      const existingUser = await prisma.user.findFirst({
        where: { OR: [{ username }, { email: username }] },
        select: { id: true }
      });

      if (existingUser) {
        return res.status(409).json({
          error: "An account with this email already exists. Sign in with that account."
        });
      }

      const passwordHash = await bcrypt.hash(randomBytes(32).toString("hex"), 12);
      let newUser: { id: string; username: string };
      try {
        newUser = await prisma.user.create({
          data: {
            username,
            email: username,
            passwordHash,
            googleSubject: payload.sub
          },
          select: { id: true, username: true }
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) {
          const racedUser = await prisma.user.findUnique({
            where: { googleSubject: payload.sub },
            select: { id: true, username: true, avatarImage: true }
          });
          if (racedUser) {
            return res.json({
              token: await createToken(racedUser),
              user: racedUser
            });
          }
          return res.status(409).json({
            error: "An account with this email already exists. Sign in with that account."
          });
        }
        throw error;
      }

      return res.json({ token: await createToken(newUser), user: newUser });
    } catch (error) {
      next(error);
    }
  };

  me = async (
    req: Request,
    res: Response
  ) => {
    const user = getUserFromRequest(req);

    if (!user) {
      return res.status(401).json({
        error: "Not logged in"
      });
    }

    const stored = await prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, username: true, avatarImage: true, googleSubject: true, preferredCurrencies: true }
    });
    if (!stored) return res.json({ user });
    const { googleSubject, ...rest } = stored;
    // googleAccount: račun napravljen preko Googlea može postaviti lozinku bez stare.
    return res.json({ user: { ...rest, googleAccount: Boolean(googleSubject) } });
  };

  /** Moje valute: valute na vrhu odabira. Prazan popis = sve valute kao do sada. */
  setCurrencies = async (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const user = getUserFromRequest(req);
      if (!user) return res.status(401).json({ error: "Not logged in" });
      const parsed = z
        .object({ currencies: z.array(z.string().regex(/^[A-Z]{3}$/, "Neispravna oznaka valute.")).max(40, "Odaberi najviše 40 valuta.") })
        .strict()
        .safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Neispravne valute." });
      const currencies = [...new Set(parsed.data.currencies)];
      await prisma.user.update({ where: { id: user.id }, data: { preferredCurrencies: currencies } });
      return res.json({ currencies });
    } catch (error) {
      next(error);
    }
  };

  setAvatar = async (
    req: Request,
    res: Response
  ) => {
    const user = getUserFromRequest(req);

    if (!user) {
      return res.status(401).json({
        error: "Not logged in"
      });
    }

    const parsed = z
      .object({ image: imageDataUrl.nullable() })
      .strict()
      .safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message ?? "Neispravna slika."
      });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { avatarImage: parsed.data.image }
    });

    return res.json({ ok: true });
  };

  /** Promjena lozinke. Traži trenutačnu lozinku; račun napravljen preko Googlea je može postaviti i bez nje. */
  changePassword = async (
    req: Request,
    res: Response
  ) => {
    const auth = getUserFromRequest(req);
    if (!auth) return res.status(401).json({ error: "Not logged in" });
    const parsed = z.object({
      currentPassword: z.string().max(80).optional().default(""),
      newPassword: z.string().min(8, "Nova lozinka mora imati najmanje 8 znakova.").max(80),
      repeatPassword: z.string().max(80),
    }).strict().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Neispravni podaci." });
    const body = parsed.data;
    if (body.newPassword !== body.repeatPassword) return res.status(400).json({ error: "Passwords do not match" });
    const user = await prisma.user.findUnique({ where: { id: auth.id }, select: { id: true, passwordHash: true, googleSubject: true } });
    if (!user) return res.status(401).json({ error: "Račun više ne postoji." });
    const googleOnly = Boolean(user.googleSubject) && !body.currentPassword;
    if (!googleOnly && !(await bcrypt.compare(body.currentPassword, user.passwordHash)))
      return res.status(400).json({ error: "Trenutačna lozinka nije točna." });
    if (!googleOnly && body.currentPassword === body.newPassword)
      return res.status(400).json({ error: "Nova lozinka mora biti drukčija od trenutačne." });
    const passwordHash = await bcrypt.hash(body.newPassword, 12);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
    // Ovaj uređaj ostaje prijavljen s novim tokenom; ostali uređaji ispadnu pri sljedećoj obnovi prijave.
    res.setHeader("X-SplitIt-Token", signToken(auth, passwordHash));
    return res.json({ ok: true });
  };

  logout = async (
    _req: Request,
    res: Response
  ) => res.json({ ok: true });
}

export const authService = new AuthService();
