'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Clock, AlertTriangle } from 'lucide-react';
import './CheckoutTimer.css';

interface CheckoutTimerProps {
  initialSeconds?: number;
  onExpire: () => void;
}

export const CheckoutTimer: React.FC<CheckoutTimerProps> = ({
  initialSeconds = 300,
  onExpire,
}) => {
  const [secondsLeft, setSecondsLeft] = useState<number>(initialSeconds);
  const expiredRef = useRef(false);

  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (secondsLeft === 0 && !expiredRef.current) {
      expiredRef.current = true;
      onExpire();
    }
  }, [secondsLeft, onExpire]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const isCritical = secondsLeft <= 60;
  const percentLeft = Math.max(0, Math.min(100, (secondsLeft / initialSeconds) * 100));

  return (
    <div className={`web-checkout-timer-card ${isCritical ? 'critical' : ''}`}>
      <div className="web-timer-icon-box">
        {isCritical ? <AlertTriangle size={20} /> : <Clock size={20} />}
      </div>
      <div className="web-timer-text-content">
        <span className="web-timer-label">Oturacaqların Kilid Müddəti</span>
        <div className="web-timer-digits">
          {mins}:{secs < 10 ? '0' : ''}{secs}
        </div>
      </div>
      <div className="web-timer-progress-wrap">
        <div className="web-timer-progress-track">
          <div
            className={`web-timer-progress-bar ${isCritical ? 'critical' : ''}`}
            style={{ width: `${percentLeft}%` }}
          />
        </div>
      </div>
      <p className="web-timer-hint">
        Bu müddət ərzində ödəniş tamamlanmadıqda seçilmiş yerlər digər müştərilər üçün açılacaqdır.
      </p>
    </div>
  );
};
