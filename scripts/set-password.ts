/**
 * Sets (or changes) a business's dashboard login password.
 *
 * Usage:
 *   npx tsx scripts/set-password.ts <business-slug> <new-password>
 *
 * There's no in-app "forgot password" or self-serve signup flow in this
 * MVP pass — this script is how you (the developer) set a password for a
 * business owner until one exists.
 */
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../lib/auth";

const prisma = new PrismaClient();

async function main() {
  const [, , slug, password] = process.argv;

  if (!slug || !password) {
    console.error("Usage: npx tsx scripts/set-password.ts <business-slug> <new-password>");
    process.exit(1);
  }

  if (password.length < 8) {
    console.error("Use a password of at least 8 characters.");
    process.exit(1);
  }

  const passwordHash = await hashPassword(password);

  const business = await prisma.business.update({
    where: { slug },
    data: { passwordHash },
  });

  console.log(`Password set for ${business.name} (/${business.slug}).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
