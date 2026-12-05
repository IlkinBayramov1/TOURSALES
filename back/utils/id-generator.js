import crypto from 'crypto';
import prisma from '../config/db.js';

const MAX_ATTEMPTS = 20;

export const generateUniqueId = async (prefix, modelName) => {
  const model = prisma[modelName];
  if (!model || typeof model.findUnique !== 'function') {
    throw new Error(`Invalid Prisma model name for ID generation: ${modelName}`);
  }

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const randomNum = crypto.randomInt(100000, 999999);
    const candidateId = `${prefix}-${randomNum}`;
    const exists = await model.findUnique({
      where: { id: candidateId },
      select: { id: true }
    });
    if (!exists) {
      return candidateId;
    }
  }

  // Fallback after bounded retry limit: 8-character cryptographic hex suffix
  const fallbackHex = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}-${fallbackHex}`;
};

export default {
  generateUniqueId
};
