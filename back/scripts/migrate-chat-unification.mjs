import 'dotenv/config';
import prisma from '../config/db.js';

/**
 * Idempotent migration script to enforce:
 * - "1 agency = 1 direct conversation" (conversationKey = DIRECT:{userId}:{companyId})
 * - "1 tender request + 1 agency = 1 tender conversation" (conversationKey = TENDER:{requestId}:{companyId})
 * - Map legacy RESOLVED/ARCHIVED statuses to ACTIVE
 * - Populate lastMessageSenderRole, lastUnansweredUserMessageAt, and initial Company avgChatResponseMinutes
 */
async function run() {
  const convs = await prisma.$queryRawUnsafe(`
    SELECT id, userId, companyId, contextType, contextCustomTourRequestId, status, lastMessageAt, createdAt
    FROM Conversation
    ORDER BY lastMessageAt DESC, createdAt DESC
  `);

  const groups = new Map();
  for (const c of convs) {
    const isTender = c.contextType === 'CUSTOM_TOUR' && Boolean(c.contextCustomTourRequestId);
    const key = isTender
      ? `TENDER:${c.contextCustomTourRequestId}:${c.companyId}`
      : `DIRECT:${c.userId}:${c.companyId}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ ...c, isTender, targetKey: key });
  }

  let mergedCount = 0;
  let updatedCount = 0;

  for (const [key, list] of groups.entries()) {
    // Prefer ACTIVE non-blocked canonical conversation with latest activity
    const sorted = [...list].sort((a, b) => {
      const aBlocked = a.status === 'BLOCKED' ? 1 : 0;
      const bBlocked = b.status === 'BLOCKED' ? 1 : 0;
      if (aBlocked !== bBlocked) return aBlocked - bBlocked;
      return new Date(b.lastMessageAt || b.createdAt).getTime() - new Date(a.lastMessageAt || a.createdAt).getTime();
    });

    const canonical = sorted[0];
    const duplicates = sorted.slice(1);

    for (const dup of duplicates) {
      await prisma.$executeRawUnsafe(
        `UPDATE ChatMessage SET conversationId = ? WHERE conversationId = ?`,
        canonical.id,
        dup.id
      );
      await prisma.$executeRawUnsafe(
        `UPDATE SupportTicket SET sourceConversationId = ? WHERE sourceConversationId = ?`,
        canonical.id,
        dup.id
      );
      await prisma.$executeRawUnsafe(`DELETE FROM Conversation WHERE id = ?`, dup.id);
      mergedCount++;
    }

    const latestMessages = await prisma.$queryRawUnsafe(
      `SELECT id, senderRole, createdAt FROM ChatMessage WHERE conversationId = ? AND isSystemEvent = 0 ORDER BY createdAt DESC`,
      canonical.id
    );

    const latestMsg = latestMessages[0] || null;
    const latestUserMsg = latestMessages.find((m) => m.senderRole === 'USER') || null;
    const latestVendorMsg = latestMessages.find((m) => m.senderRole === 'VENDOR') || null;

    let lastUnanswered = null;
    if (latestUserMsg) {
      if (!latestVendorMsg || new Date(latestUserMsg.createdAt) > new Date(latestVendorMsg.createdAt)) {
        // Earliest user message in current unanswered turn
        const chronological = [...latestMessages].reverse();
        const afterTime = latestVendorMsg ? new Date(latestVendorMsg.createdAt).getTime() : 0;
        const firstUnanswered = chronological.find(
          (m) => m.senderRole === 'USER' && new Date(m.createdAt).getTime() > afterTime
        );
        lastUnanswered = firstUnanswered ? new Date(firstUnanswered.createdAt) : new Date(latestUserMsg.createdAt);
      }
    }

    const normalizedStatus = canonical.status === 'BLOCKED' ? 'BLOCKED' : 'ACTIVE';
    const threadScope = canonical.isTender ? 'CUSTOM_TOUR' : 'DIRECT';

    await prisma.$executeRawUnsafe(
      `UPDATE Conversation
       SET threadScope = ?,
           conversationKey = ?,
           status = ?,
           lastMessageSenderRole = ?,
           lastCustomerMessageAt = ?,
           lastVendorReplyAt = ?,
           lastUnansweredUserMessageAt = ?
       WHERE id = ?`,
      threadScope,
      key,
      normalizedStatus,
      latestMsg?.senderRole || null,
      latestUserMsg ? new Date(latestUserMsg.createdAt) : null,
      latestVendorMsg ? new Date(latestVendorMsg.createdAt) : null,
      lastUnanswered,
      canonical.id
    );
    updatedCount++;
  }

  // Backfill Company avgChatResponseMinutes from historical conversations
  const companies = await prisma.$queryRawUnsafe(`SELECT id FROM Company WHERE deletedAt IS NULL`);
  for (const comp of companies) {
    const msgs = await prisma.$queryRawUnsafe(
      `SELECT m.conversationId, m.senderRole, m.createdAt
       FROM ChatMessage m
       INNER JOIN Conversation c ON c.id = m.conversationId
       WHERE c.companyId = ? AND m.isSystemEvent = 0 AND m.senderRole IN ('USER', 'VENDOR')
       ORDER BY m.conversationId ASC, m.createdAt ASC`,
      comp.id
    );

    let totalMinutes = 0;
    let count = 0;
    let curConv = null;
    let waitingUserTime = null;

    for (const m of msgs) {
      if (m.conversationId !== curConv) {
        curConv = m.conversationId;
        waitingUserTime = null;
      }
      if (m.senderRole === 'USER') {
        if (!waitingUserTime) waitingUserTime = new Date(m.createdAt).getTime();
      } else if (m.senderRole === 'VENDOR' && waitingUserTime) {
        const diffMin = Math.max(1, Math.round((new Date(m.createdAt).getTime() - waitingUserTime) / 60000));
        // Cap single outlier turn at 7 days (10080 min) so test dormancy doesn't skew completely
        totalMinutes += Math.min(diffMin, 10080);
        count++;
        waitingUserTime = null;
      }
    }

    if (count > 0) {
      const avgMin = Math.max(1, Math.round(totalMinutes / count));
      await prisma.$executeRawUnsafe(
        `UPDATE Company SET avgChatResponseMinutes = ?, avgChatResponseCount = ? WHERE id = ?`,
        avgMin,
        count,
        comp.id
      );
    }
  }

  console.log(JSON.stringify({ ok: true, mergedDuplicates: mergedCount, canonicalConversations: updatedCount }));
}

run()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
