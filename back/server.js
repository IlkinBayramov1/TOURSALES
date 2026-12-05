import http from 'http';
import app from './app.js';
import env from './config/env.js';
import prisma from './config/db.js';
import { notificationsService } from './modules/notifications/notifications.service.js';
import * as cronJobs from './utils/cron-jobs.js';

const PORT = env.PORT || 5000;
const server = http.createServer(app);

let isShuttingDown = false;

// Graceful Shutdown Handler
const gracefulShutdown = async (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`[SHUTDOWN] ${signal} siqnalı alındı. Graceful shutdown başladılır...`);

  // Maximum 10 saniyə ərzində məcburi dayandırma
  const forceExitTimer = setTimeout(() => {
    console.error('[SHUTDOWN] Məcburi dayandırma (Timeout: 10s).');
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  try {
    cronJobs.stopCronJobs?.();
    console.log('[SHUTDOWN] Cron işləri dayandırıldı.');
  } catch (err) {
    console.error('[SHUTDOWN ERROR] Cron işlərini dayandırarkən xəta:', err);
  }

  try {
    if (notificationsService.io) {
      await new Promise((resolve) => {
        notificationsService.io.close(() => resolve());
      });
      console.log('[SHUTDOWN] Socket.IO serveri bağlandı.');
    }
  } catch (err) {
    console.error('[SHUTDOWN ERROR] Socket.IO serverini bağlayarkən xəta:', err);
  }

  try {
    if (server.listening) {
      await new Promise((resolve) => {
        server.close(() => resolve());
      });
      console.log('[SHUTDOWN] HTTP serveri bağlandı.');
    }
  } catch (err) {
    console.error('[SHUTDOWN ERROR] HTTP serverini bağlayarkən xəta:', err);
  }

  try {
    await prisma.$disconnect();
    console.log('[SHUTDOWN] Database bağlantısı təhlükəsiz bağlandı.');
    clearTimeout(forceExitTimer);
    process.exit(0);
  } catch (err) {
    console.error('[SHUTDOWN ERROR] Database bağlantısını bağlayarkən xəta:', err);
    clearTimeout(forceExitTimer);
    process.exit(1);
  }
};

// Catch Uncaught Exceptions
process.on('uncaughtException', (err) => {
  console.error('[CRITICAL] Uncaught Exception thrown:', err);
  process.exit(1);
});

// Catch Unhandled Rejections safely without crashing on transient errors in development
process.on('unhandledRejection', (reason, promise) => {
  const details = reason instanceof Error
    ? { message: reason.message, stack: reason.stack }
    : { reason };
  console.error('[CRITICAL] Unhandled Promise Rejection detected:', details, { promise });
});

// WebSocket (Socket.io) serverini başladırıq
notificationsService.initialize(server);

// Gündəlik Cron Job-ları işə salırıq
cronJobs.startCronJobs();

// Verilənlər bazasını əvvəlcədən qoşuruq və serveri dinləməyə başlayırıq (Cold-start gecikməsini aradan qaldırır)
const startServer = async () => {
  const dbStartTime = Date.now();
  try {
    await prisma.$connect();
    const dbDuration = Date.now() - dbStartTime;
    console.log(`[Database] Prisma verilənlər bazasına uğurla qoşuldu (${dbDuration}ms).`);
  } catch (err) {
    console.error('[CRITICAL] Verilənlər bazasına qoşularkən xəta:', err);
    process.exit(1);
  }

  server.listen(PORT, () => {
    console.log(`Server ${env.NODE_ENV} rejimində, ${PORT} portunda fəaliyyət göstərir (WebSocket və Cron Jobs aktivdir).`);
  });
};

startServer();

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

