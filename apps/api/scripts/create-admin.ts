import "dotenv/config";
import bcrypt from "bcryptjs";
import { registerSchema } from "../src/schemas/schemas.js";
import { normalizeUsername, prisma } from "../src/core.js";

async function createOrResetAdmin() {
  const rawPassword = process.env.SPLITIT_ADMIN_BOOTSTRAP_PASSWORD;
  if (!rawPassword) {
    throw new Error("Set SPLITIT_ADMIN_BOOTSTRAP_PASSWORD before running this script.");
  }

  const username = normalizeUsername(process.env.SPLITIT_ADMIN_BOOTSTRAP_USERNAME ?? "splitItAdmin_super");
  const email = (process.env.SPLITIT_ADMIN_BOOTSTRAP_EMAIL ?? "splititadmin_super@splitit.local").trim().toLowerCase();
  const input = registerSchema.parse({
    username,
    email,
    password: rawPassword,
    repeatPassword: rawPassword,
  });
  const passwordHash = await bcrypt.hash(input.password, 12);

  const existingUser = await prisma.user.findUnique({ where: { username: input.username } });
  if (existingUser) {
    await prisma.user.update({
      where: { id: existingUser.id },
      data: { passwordHash, isAdmin: true },
    });
    console.info(`Updated password and admin access for "${existingUser.username}". Its email was not changed.`);
    return;
  }

  const existingEmail = await prisma.user.findFirst({
    where: { OR: [{ email: input.email }, { username: input.email }] },
    select: { id: true },
  });
  if (existingEmail) {
    throw new Error("The configured admin email is already in use; set SPLITIT_ADMIN_BOOTSTRAP_EMAIL to a different address.");
  }

  const user = await prisma.user.create({
    data: {
      username: input.username,
      email: input.email,
      passwordHash,
      isAdmin: true,
    },
    select: { username: true, email: true },
  });
  console.info(`Created admin account "${user.username}" (${user.email}).`);
}

createOrResetAdmin()
  .catch((error: unknown) => {
    console.error("Admin bootstrap failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
