import { PrismaClient, RoleStatus, RoleType } from "@prisma/client";

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const customer = await prisma.user.upsert({
    where: { phone: "+919999999001" },
    update: {},
    create: {
      phone: "+919999999001",
      phoneVerified: true,
      displayName: "Fake Customer",
      roles: {
        create: { role: RoleType.CUSTOMER, status: RoleStatus.ACTIVE },
      },
    },
  });
  await prisma.userRole.upsert({
    where: { userId_role: { userId: customer.id, role: RoleType.KITCHEN } },
    update: { status: RoleStatus.ACTIVE, verifiedAt: new Date() },
    create: {
      userId: customer.id,
      role: RoleType.KITCHEN,
      status: RoleStatus.ACTIVE,
      verifiedAt: new Date(),
    },
  });

  await prisma.user.upsert({
    where: { phone: "+919999999002" },
    update: {},
    create: {
      phone: "+919999999002",
      phoneVerified: true,
      displayName: "Sample Customer",
      roles: {
        create: { role: RoleType.CUSTOMER, status: RoleStatus.ACTIVE },
      },
    },
  });

  await prisma.user.upsert({
    where: { phone: "+919999999000" },
    update: {},
    create: {
      phone: "+919999999000",
      phoneVerified: true,
      displayName: "Fake SEVORA Admin",
      activeRole: RoleType.ADMIN,
      roles: {
        create: { role: RoleType.ADMIN, status: RoleStatus.ACTIVE },
      },
    },
  });

  await prisma.kitchen.create({
    data: {
      ownerId: customer.id,
      name: "Fake Garhwali Rasoi",
      address: "Srinagar Garhwal, Uttarakhand",
      fssaiNumber: "FAKE-FSSAI-0001",
      online: true,
      dishes: {
        create: [
          {
            name: "Aloo Puri",
            basePricePaise: 6500,
            portionsLeft: 20,
            preparationMode: "READY_NOW",
            prepTimeMinutes: 30,
            spiceOptions: ["MILD", "MEDIUM", "HOT"],
          },
          {
            name: "Dal Chawal",
            basePricePaise: 6500,
            portionsLeft: 10,
            preparationMode: "MADE_TO_ORDER",
            prepTimeMinutes: 50,
            spiceOptions: ["MILD", "MEDIUM", "HOT"],
          },
          {
            name: "Kheer",
            dishType: "SWEET",
            basePricePaise: 5500,
            portionsLeft: 8,
            preparationMode: "MADE_TO_ORDER",
            prepTimeMinutes: 35,
            spiceOptions: [],
          },
        ],
      },
    },
  });

  console.log("Seeded fake SEVORA sample data.");
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
