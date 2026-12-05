import React, { useState, useEffect, useRef } from 'react';
import { Headset, X, MessageSquare, Sparkles, MessageCircle, ChevronUp } from 'lucide-react';
import { SUPPORT_CONTACTS } from '@/shared/constants/contacts';
import { AiTravelConciergeModal } from '@/modules/ai-concierge/components/AiTravelConciergeModal/AiTravelConciergeModal';
import './SupportDock.css';

export const SupportDock: React.FC = () => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isAiOpen, setIsAiOpen] = useState(false);
  const dockRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleGlobalAiOpen = () => {
      setIsExpanded(false);
      setIsAiOpen(true);
    };
    window.addEventListener('open-ai-concierge', handleGlobalAiOpen);
    return () => window.removeEventListener('open-ai-concierge', handleGlobalAiOpen);
  }, []);

  useEffect(() => {
    if (!isExpanded) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (dockRef.current && !dockRef.current.contains(event.target as Node)) {
        setIsExpanded(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isExpanded]);

  const handleOpenChat = () => {
    setIsExpanded(false);
    window.dispatchEvent(
      new CustomEvent('open-chat', {
        detail: { contextType: 'GENERAL' },
      })
    );
  };

  const handleOpenAi = () => {
    setIsExpanded(false);
    setIsAiOpen(true);
  };

  return (
    <>
      <div className="web-support-dock" ref={dockRef}>
        {isExpanded && (
          <div className="web-support-dock-menu" role="menu" aria-label="Dəstək seçimləri">
            <div className="web-support-dock-menu-header">
              <span className="web-support-dock-menu-title">Dəstək Mərkəzi</span>
              <span className="web-support-dock-menu-sub">09:00 - 21:00 aktiv</span>
            </div>

            <button
              type="button"
              className="web-support-dock-item"
              onClick={handleOpenChat}
              role="menuitem"
            >
              <span className="web-support-dock-item-icon chat">
                <MessageSquare size={17} strokeWidth={1.75} />
              </span>
              <span className="web-support-dock-item-body">
                <strong>Canlı Çat</strong>
                <small>Operatorla birbaşa yazışma</small>
              </span>
            </button>

            <button
              type="button"
              className="web-support-dock-item"
              onClick={handleOpenAi}
              role="menuitem"
            >
              <span className="web-support-dock-item-icon ai">
                <Sparkles size={17} strokeWidth={1.75} />
              </span>
              <span className="web-support-dock-item-body">
                <strong>AI Səyahət Köməkçisi</strong>
                <small>Büdcə və istiqamət üzrə təkliflər</small>
              </span>
            </button>

            <a
              href={SUPPORT_CONTACTS.whatsappUrlWithText(SUPPORT_CONTACTS.defaultSupportMessage)}
              target="_blank"
              rel="noopener noreferrer"
              className="web-support-dock-item"
              onClick={() => setIsExpanded(false)}
              role="menuitem"
            >
              <span className="web-support-dock-item-icon whatsapp">
                <MessageCircle size={17} strokeWidth={1.75} />
              </span>
              <span className="web-support-dock-item-body">
                <strong>WhatsApp Dəstək</strong>
                <small>{SUPPORT_CONTACTS.phoneDisplay}</small>
              </span>
            </a>
          </div>
        )}

        <button
          type="button"
          className={`web-support-dock-trigger ${isExpanded ? 'is-open' : ''}`}
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          aria-label="Dəstək Mərkəzi"
        >
          {isExpanded ? (
            <X size={20} strokeWidth={1.75} />
          ) : (
            <Headset size={20} strokeWidth={1.75} />
          )}
          <span className="web-support-dock-label">Dəstək</span>
          <ChevronUp
            size={15}
            strokeWidth={1.75}
            className={`web-support-dock-chevron ${isExpanded ? 'rotated' : ''}`}
          />
        </button>
      </div>

      <AiTravelConciergeModal isOpen={isAiOpen} onClose={() => setIsAiOpen(false)} />
    </>
  );
};
