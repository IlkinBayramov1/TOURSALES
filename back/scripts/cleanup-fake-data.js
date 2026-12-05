import prisma from '../config/db.js';

async function cleanupFakeData() {
  try {
    const deletedHotels = await prisma.hotel.deleteMany({
      where: {
        OR: [
          { name: { contains: 'E2E' } },
          { name: { contains: 'Test ' } },
          { name: { contains: 'wsrvnlkwrnv' } }
        ]
      }
    });

    const deletedTours = await prisma.tour.deleteMany({
      where: {
        OR: [
          { title: { contains: 'E2E' } },
          { title: { contains: 'Test ' } },
          { title: { contains: 'wsrvnlkwrnv' } }
        ]
      }
    });

    const deletedCompanies = await prisma.company.deleteMany({
      where: {
        OR: [
          { name: { contains: 'E2E' } },
          { name: { contains: 'wsrvnlkwrnv' } }
        ]
      }
    });

    const deletedUsers = await prisma.user.deleteMany({
      where: {
        OR: [
          { email: { contains: 'e2e' } },
          { email: { contains: '@example.com' } }
        ]
      }
    });

    console.log('[CLEANUP] Deleted fake/test records:', {
      hotels: deletedHotels.count,
      tours: deletedTours.count,
      companies: deletedCompanies.count,
      users: deletedUsers.count
    });
  } catch (error) {
    console.error('[CLEANUP] Failed to delete fake/test records:', error.message);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

cleanupFakeData();
