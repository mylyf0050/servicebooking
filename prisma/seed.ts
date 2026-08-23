import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../lib/auth";

const prisma = new PrismaClient();

const DEMO_PASSWORD = "demo1234";

async function main() {
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  const business = await prisma.business.upsert({
    where: { slug: "blessed-touch" },
    update: { passwordHash },
    create: {
      name: "Blessed Touch Salon",
      slug: "blessed-touch",
      phone: "0244000000",
      momoNumber: "0244000000",
      openHour: 9,
      closeHour: 19,
      passwordHash,
      services: {
        create: [
          {
            name: "Box Braids",
            durationMinutes: 180,
            price: 250,
            depositAmount: 50,
          },
          {
            name: "Wash & Set",
            durationMinutes: 60,
            price: 60,
            depositAmount: 15,
          },
          {
            name: "Men's Fade",
            durationMinutes: 30,
            price: 30,
            depositAmount: 10,
          },
        ],
      },
    },
  });

  console.log(`Seeded business: ${business.name} (/${business.slug})`);
  console.log(`Dashboard login: /dashboard/${business.slug}/login — password: ${DEMO_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
