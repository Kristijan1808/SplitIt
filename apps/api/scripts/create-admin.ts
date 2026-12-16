import "dotenv/config";
import bcrypt from "bcryptjs";
import { registerSchema } from "../src/schemas/schemas.js";
import { normalizeUsername, prisma } from "../src/core.js";

async function createOrPromoteAdmin() {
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

  const existingUser = await prisma.user.findUnique({ where: { username: input.username } });
  if (existingUser) {
    if (!existingUser.isAdmin) {
      await prisma.user.update({
        where: { id: existingUser.id },
        data: { isAdmin: true },
      });
      console.info(`Promoted existing account "${existingUser.username}" to admin. Its password and email were not changed.`);
    } else {
      console.info(`Account "${existingUser.username}" is already an admin. No changes were made.`);
    }
    return;
  }

  const existingEmail = await prisma.user.findFirst({
    where: { OR: [{ email: input.email }, { username: input.email }] },
    select: { id: true },
  });
  if (existingEmail) {
    throw new Error("The configured admin email is already in use; set SPLITIT_ADMIN_BOOTSTRAP_EMAIL to a different address.");
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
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

createOrPromoteAdmin()
  .catch((error: unknown) => {
    console.error("Admin bootstrap failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
