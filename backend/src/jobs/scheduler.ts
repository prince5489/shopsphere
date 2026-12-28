import { expireStaleReservations } from '../services/order.service';
import { processPendingEmails } from '../services/email.service';
import { logger } from '../config/logger';

let timers: NodeJS.Timeout[] = [];

export function startBackgroundJobs() {
  // Release expired inventory reservations every 2 minutes
  const reservationTimer = setInterval(async () => {
    try {
      const released = await expireStaleReservations();
      if (released > 0) logger.info({ released }, 'Expired inventory reservations released');
    } catch (err) {
      logger.warn({ err }, 'Reservation cleanup job error');
    }
  }, 2 * 60 * 1000);

  // Retry pending email jobs every 3 minutes
  const emailTimer = setInterval(async () => {
    try {
      const sent = await processPendingEmails(20);
      if (sent > 0) logger.info({ sent }, 'Processed queued transactional emails');
    } catch (err) {
      logger.warn({ err }, 'Email retry job error');
    }
  }, 3 * 60 * 1000);

  reservationTimer.unref();
  emailTimer.unref();
  timers = [reservationTimer, emailTimer];
}

export function stopBackgroundJobs() {
  for (const t of timers) clearInterval(t);
  timers = [];
}
