import prisma from '../config/db.js';

async function seedCampaigns() {
  console.log('Seeding rich campaigns across Domestic, Foreign, Hotels, and General categories...');

  const company = await prisma.company.findFirst({ select: { id: true, name: true } });
  const companyId = company?.id || 'C-586288';

  const now = new Date();
  const startDate = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000); // 5 days ago
  const endDate = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);   // 60 days ahead

  const campaigns = [
    {
      id: 'CP-YAY15',
      companyId,
      type: 'DISCOUNT',
      promoCode: 'YAY15',
      discountType: 'PERCENTAGE',
      discountValue: 15.00,
      usageLimit: 100,
      usedCount: 14,
      startDate,
      endDate,
      description: 'Bütün turlara yay mövsümü üçün xüsusi 15% endirim kuponu',
      status: 'Active'
    },
    {
      id: 'CP-QARABAG15',
      companyId,
      type: 'DISCOUNT',
      promoCode: 'QARABAG15',
      discountType: 'PERCENTAGE',
      discountValue: 15.00,
      usageLimit: 80,
      usedCount: 22,
      startDate,
      endDate,
      description: 'Qarabağ Zəfər Baharı — Şuşa, Laçın və Füzuli turlarına 15% xüsusi endirim',
      status: 'Active'
    },
    {
      id: 'CP-SUMMER20',
      companyId,
      type: 'DISCOUNT',
      promoCode: 'SUMMER20',
      discountType: 'PERCENTAGE',
      discountValue: 20.00,
      usageLimit: 50,
      usedCount: 9,
      startDate,
      endDate,
      description: 'Erkən Rezervasiya 2026 — Antalya, Dubay və Tbilisi xarici turlarına 20% endirim',
      status: 'Active'
    },
    {
      id: 'CP-HOTEL25',
      companyId,
      type: 'DISCOUNT',
      promoCode: 'HOTEL25',
      discountType: 'FIXED',
      discountValue: 25.00,
      usageLimit: 60,
      usedCount: 11,
      startDate,
      endDate,
      description: 'Lüks Otellər və Dağ Kurortları — Qəbələ və Şahdağ otel rezervasiyalarında 25 AZN endirim',
      status: 'Active'
    },
    {
      id: 'CP-VIP20',
      companyId,
      type: 'LOYALTY',
      promoCode: 'VIP20',
      discountType: 'FIXED',
      discountValue: 20.00,
      usageLimit: 100,
      usedCount: 35,
      startDate,
      endDate,
      description: 'Daimi müştərilərə xüsusi 20 AZN birbaşa nağd endirim kuponu',
      status: 'Active'
    }
  ];

  for (const c of campaigns) {
    await prisma.campaign.upsert({
      where: { id: c.id },
      update: c,
      create: c
    });
  }

  console.log(`✓ ${campaigns.length} aktiv kampaniya uğurla bazaya daxil edildi.`);
  await prisma.$disconnect();
}

seedCampaigns().catch((err) => {
  console.error('Campaigns seed xətası:', err);
  process.exit(1);
});
