import 'dotenv/config';
import bcrypt from 'bcryptjs';
import prisma from '../config/db.js';

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || 'admin@toursales.az';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'admin123';

async function main() {
  const hash = await bcrypt.hash(ADMIN_PASSWORD, 10);

  const existingByEmail = await prisma.user.findUnique({
    where: { email: ADMIN_EMAIL },
  });

  let adminUser;
  if (existingByEmail) {
    adminUser = await prisma.user.update({
      where: { id: existingByEmail.id },
      data: {
        password: hash,
        hashAlgorithm: 'BCRYPT',
        role: 'SuperAdmin',
        status: 'Active',
        deletedAt: null,
        twoFactorEnabled: false,
      },
    });
  } else {
    const idExists = await prisma.user.findUnique({ where: { id: 'U-ADMIN-01' } });
    const id = idExists ? `U-ADMIN-${Date.now().toString().slice(-6)}` : 'U-ADMIN-01';
    adminUser = await prisma.user.create({
      data: {
        id,
        name: 'Super Administrator',
        email: ADMIN_EMAIL,
        password: hash,
        hashAlgorithm: 'BCRYPT',
        role: 'SuperAdmin',
        status: 'Active',
      },
    });
  }

  const ok = await bcrypt.compare(ADMIN_PASSWORD, adminUser.password);
  console.log('SuperAdmin hazirdir:', {
    id: adminUser.id,
    email: adminUser.email,
    role: adminUser.role,
    hashAlgorithm: adminUser.hashAlgorithm,
    passwordVerified: ok,
  });
}

main()
  .catch((err) => {
    console.error('Seed xetasi:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
