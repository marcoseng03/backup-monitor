import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.ADMIN_EMAIL || "admin@backup.local";
  const password = process.env.ADMIN_PASSWORD || "TroqueEstaSenha!2026";

  const hash = await bcrypt.hash(password, 12);
  await prisma.adminUser.upsert({
    where: { email },
    update: { passwordHash: hash },
    create: { email, passwordHash: hash, name: "Administrador" },
  });

  console.log("Admin criado/atualizado:");
  console.log("  Email:", email);
  console.log("  Senha:", password);
  console.log("ALTERE a senha apos o primeiro login.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
