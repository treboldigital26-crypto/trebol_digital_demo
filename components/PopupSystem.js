'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import lottie from 'lottie-web';
import {
  X, Zap, MessageSquare, ArrowRight, CheckCircle2, Clock
} from 'lucide-react';
import { loadLottieAnimationData } from './NavbarLottie';

function hexToRgba(hex, alpha = 0.5) {
  const clean = String(hex || '#0F172A').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (full.length !== 6) return `rgba(15, 23, 42, ${alpha})`;
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function PopupLottieBackground({ url = '', opacity = 1, speed = 1, loop = true, className = '' }) {
  const containerRef = useRef(null);
  const animRef = useRef(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !url?.trim()) return;
    let cancelled = false;

    loadLottieAnimationData(url, '')
      .then((data) => {
        if (cancelled || !data || !containerRef.current) return;
        if (animRef.current) {
          animRef.current.destroy();
          animRef.current = null;
        }
        const anim = lottie.loadAnimation({
          container: containerRef.current,
          renderer: 'svg',
          loop: loop !== false,
          autoplay: true,
          animationData: JSON.parse(JSON.stringify(data)),
          rendererSettings: {
            preserveAspectRatio: 'xMidYMid slice',
            progressiveLoad: true
          }
        });
        anim.setSpeed(Number(speed) || 1);
        animRef.current = anim;
      })
      .catch((err) => {
        console.warn('[Popup Lottie Error]:', err.message);
      });

    return () => {
      cancelled = true;
      if (animRef.current) {
        animRef.current.destroy();
        animRef.current = null;
      }
    };
  }, [url, loop]);

  useEffect(() => {
    if (animRef.current) {
      animRef.current.setSpeed(Number(speed) || 1);
    }
  }, [speed]);

  if (!url?.trim()) return null;

  return (
    <div
      ref={containerRef}
      style={{ opacity: Math.min(1, Math.max(0.05, Number(opacity) || 1)) }}
      className={`absolute inset-0 w-full h-full pointer-events-none overflow-hidden ${className}`}
    />
  );
}

export const COLOR_PRESETS = [
  {
    id: 'preset-trebol-hueso',
    name: '1. Editorial Blanco & Verde (Oficial)',
    bgColor: '#FFFFFF',
    textColor: '#1A1C1A',
    subtitleColor: '#4A5568',
    badgeBg: '#5C9E43',
    badgeTextColor: '#FFFFFF',
    buttonBg: '#5C9E43',
    buttonTextColor: '#FFFFFF',
    bulletIconColor: '#5C9E43',
    useGradient: false,
  },
  {
    id: 'preset-dark-glass',
    name: '2. Glassmorphism Dark Hero',
    bgColor: '#111311',
    textColor: '#FFFFFF',
    subtitleColor: '#D1D5DB',
    badgeBg: '#5C9E43',
    badgeTextColor: '#000000',
    buttonBg: '#5C9E43',
    buttonTextColor: '#000000',
    bulletIconColor: '#5C9E43',
    useGradient: true,
  },
  {
    id: 'preset-degradado-tech',
    name: '3. Esmeralda Tech Gradient',
    bgColor: '#0F1F17',
    textColor: '#FFFFFF',
    subtitleColor: '#A3E635',
    badgeBg: '#8DC63F',
    badgeTextColor: '#0F1F17',
    buttonBg: '#8DC63F',
    buttonTextColor: '#0F1F17',
    bulletIconColor: '#8DC63F',
    useGradient: true,
  },
  {
    id: 'preset-blanco-minimal',
    name: '4. Minimalista Elegante',
    bgColor: '#FFFFFF',
    textColor: '#1F2937',
    subtitleColor: '#64748B',
    badgeBg: '#EAF4E5',
    badgeTextColor: '#5C9E43',
    buttonBg: '#1F2937',
    buttonTextColor: '#FFFFFF',
    bulletIconColor: '#5C9E43',
    useGradient: false,
  }
];

export const DEFAULT_POPUPS_LIST = [];

export default function PopupSystem() {
  const [popupsList, setPopupsList] = useState(DEFAULT_POPUPS_LIST);
  const [activePopup, setActivePopup] = useState(null);
  const [countdown, setCountdown] = useState(900);

  useEffect(() => {
    let isMounted = true;
    try {
      // Limpiar versiones antiguas del localStorage
      localStorage.removeItem('trebol_popups_list_v1');
      localStorage.removeItem('trebol_popups_list_v2');
      localStorage.removeItem('trebol_popups_list_v3');

      const saved = localStorage.getItem('trebol_popups_list_v4');
      if (saved) {
        setPopupsList(JSON.parse(saved));
      }
    } catch (e) {
      console.warn('Error loading popups list', e);
    }

    // Cargar popups publicados desde servidor para todos los visitantes
    fetch('/api/popups')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (isMounted && Array.isArray(data) && data.length > 0) {
          setPopupsList(data);
          try { localStorage.setItem('trebol_popups_list_v4', JSON.stringify(data)); } catch (e) {}
        }
      })
      .catch(() => {});

    // Listener para disparo manual desde el panel de administración
    const handlePreview = (e) => {
      const popupData = e.detail;
      if (popupData) {
        setActivePopup({ ...popupData, isEnabled: true });
        setCountdown((popupData.countdownMinutes || 15) * 60);
      }
    };
    window.addEventListener('trebol:preview-popup', handlePreview);
    return () => {
      isMounted = false;
      window.removeEventListener('trebol:preview-popup', handlePreview);
    };
  }, []);

  // Lógica de Triggers: Buscar ÚNICAMENTE EL ÚNICO POPUP ACTIVO
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const currentPath = window.location.pathname;

    const enabledPopup = popupsList.find((p) => p.isEnabled);
    if (!enabledPopup) return;

    // Verificar filtro de página objetivo (Soporta coincidencia parcial o texto libre de ruta)
    const target = (enabledPopup.targetPages || 'all').trim();
    if (target !== 'all' && target !== '' && !currentPath.toLowerCase().includes(target.toLowerCase())) {
      return;
    }

    // Verificar persistencia de sesión
    if (enabledPopup.persistence === 'once-per-session') {
      const shown = sessionStorage.getItem(`trebol_popup_shown_${enabledPopup.id}`);
      if (shown) return;
    }

    const showPopupNow = () => {
      setActivePopup(enabledPopup);
      setCountdown((enabledPopup.countdownMinutes || 15) * 60);
      if (enabledPopup.persistence === 'once-per-session') {
        sessionStorage.setItem(`trebol_popup_shown_${enabledPopup.id}`, 'true');
      }
    };

    // Trigger 1: DELAY / INSTANT
    if (enabledPopup.displayTrigger === 'instant' || enabledPopup.displayTrigger === 'delay') {
      const delayMs = enabledPopup.displayTrigger === 'instant' ? 200 : (enabledPopup.delaySeconds || 4) * 1000;
      const timer = setTimeout(showPopupNow, delayMs);
      return () => clearTimeout(timer);
    }

    // Trigger 2: SCROLL
    if (enabledPopup.displayTrigger === 'scroll') {
      const handleScroll = () => {
        const totalHeight = document.documentElement.scrollHeight - window.innerHeight;
        const currentScroll = window.scrollY;
        const percent = totalHeight > 0 ? (currentScroll / totalHeight) * 100 : 0;

        if (percent >= (enabledPopup.scrollThreshold || 40)) {
          showPopupNow();
          window.removeEventListener('scroll', handleScroll);
        }
      };
      window.addEventListener('scroll', handleScroll);
      return () => window.removeEventListener('scroll', handleScroll);
    }

    // Trigger 3: EXIT INTENT
    if (enabledPopup.displayTrigger === 'exit-intent') {
      const handleMouseLeave = (e) => {
        if (e.clientY <= 5) {
          showPopupNow();
          document.removeEventListener('mouseleave', handleMouseLeave);
        }
      };
      document.addEventListener('mouseleave', handleMouseLeave);
      return () => document.removeEventListener('mouseleave', handleMouseLeave);
    }
  }, [popupsList]);

  // Temporizador regresivo único
  useEffect(() => {
    if (!activePopup) return;
    const interval = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : (activePopup.countdownMinutes || 15) * 60));
    }, 1000);
    return () => clearInterval(interval);
  }, [activePopup]);

  const handleClose = () => {
    setActivePopup(null);
  };

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  if (!activePopup || !activePopup.isEnabled) return null;

  const pos = activePopup.position || 'center';
  const shouldShowImage = activePopup.showImage !== false && Boolean(activePopup.imageUrl?.trim());
  const imgPos = activePopup.imagePosition || 'right-split';
  const isLeftSplit = shouldShowImage && imgPos === 'left-split';
  const isRightSplit = shouldShowImage && imgPos === 'right-split';
  const isFullBackground = shouldShowImage && (imgPos === 'full-bg' || imgPos === 'full-background');
  const isTopBanner = shouldShowImage && imgPos === 'top-banner';
  const currentBgColor = activePopup.bgColor || '#FFFFFF';

  // Efectos de imagen configurables y opcionales
  const useOverlay = activePopup.useImageGradientOverlay === true;
  const overlayColor = activePopup.imageOverlayColor || '#0F172A';
  const overlayOpacity = Math.min(1, Math.max(0, (Number(activePopup.imageOverlayOpacity ?? 55) || 0) / 100));
  const overlayStyle = activePopup.imageOverlayStyle || 'gradient';
  const imageBlurPx = Math.max(0, Math.min(20, Number(activePopup.imageBlur || 0)));

  const buildFullBgOverlayStyle = () => {
    if (!useOverlay || overlayOpacity <= 0) return null;
    if (overlayStyle === 'solid') {
      return { background: hexToRgba(overlayColor, overlayOpacity) };
    }
    if (overlayStyle === 'bottom') {
      return {
        background: `linear-gradient(to top, ${hexToRgba(overlayColor, overlayOpacity)} 0%, ${hexToRgba(overlayColor, overlayOpacity * 0.45)} 55%, ${hexToRgba(overlayColor, 0)} 100%)`
      };
    }
    return {
      background: `linear-gradient(to right, ${hexToRgba(overlayColor, overlayOpacity)} 0%, ${hexToRgba(overlayColor, overlayOpacity * 0.6)} 55%, ${hexToRgba(overlayColor, overlayOpacity * 0.12)} 100%)`
    };
  };
  const fullBgOverlayCss = buildFullBgOverlayStyle();

  // Fondo LottieFiles opcional
  const hasLottieBg = activePopup.lottieBgEnabled === true && Boolean(activePopup.lottieBgUrl?.trim());
  const lottieBgOpacity = Math.min(1, Math.max(0.05, (Number(activePopup.lottieBgOpacity ?? 100) || 100) / 100));
  const lottieBgSpeed = Number(activePopup.lottieBgSpeed || 1);
  const lottieBgLoop = activePopup.lottieBgLoop !== false;

  // Respetar siempre los colores configurados por el usuario
  const resolvedTextColor = activePopup.textColor || '#1A1C1A';
  const resolvedSubtitleColor = activePopup.subtitleColor || '#4A5568';

  // 1. RENDERIZADO SI ES MODAL CENTRO
  if (pos === 'center') {
    return (
      <AnimatePresence>
        <div className="fixed inset-0 z-[99990] flex items-center justify-center p-3 md:p-6 bg-slate-950/70 backdrop-blur-md font-sans">
          <motion.div
            initial={{ scale: 0.92, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.92, opacity: 0, y: 20 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            style={{ backgroundColor: isFullBackground ? 'transparent' : currentBgColor }}
            className={`rounded-[2rem] shadow-[0_30px_70px_rgba(0,0,0,0.3)] border border-white/20 relative overflow-hidden transition-all duration-300 w-full max-h-[90dvh] ${
              (isLeftSplit || isRightSplit) ? 'max-w-3xl flex flex-col md:flex-row' : 'max-w-lg'
            }`}
          >
            <button
              onClick={handleClose}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-black/40 hover:bg-black/70 text-white flex items-center justify-center cursor-pointer transition-colors z-40 backdrop-blur-sm"
            >
              <X size={16} />
            </button>

            {/* CASO: FULL BACKGROUND */}
            {isFullBackground && activePopup.imageUrl && (
              <>
                <img
                  src={activePopup.imageUrl.trim()}
                  alt="Fondo Popup"
                  referrerPolicy="no-referrer"
                  style={imageBlurPx > 0 ? { filter: `blur(${imageBlurPx}px)` } : undefined}
                  className={`absolute inset-0 w-full h-full object-cover z-0 pointer-events-none ${imageBlurPx > 0 ? 'scale-105' : ''}`}
                />
                {fullBgOverlayCss && (
                  <div
                    className="absolute inset-0 z-0 pointer-events-none"
                    style={fullBgOverlayCss}
                  />
                )}
              </>
            )}

            {/* FONDO ANIMADO LOTTIEFILES (OPCIONAL) */}
            {hasLottieBg && (
              <PopupLottieBackground
                url={activePopup.lottieBgUrl}
                opacity={lottieBgOpacity}
                speed={lottieBgSpeed}
                loop={lottieBgLoop}
                className="z-[1]"
              />
            )}

            {/* CASO: IZQUIERDA SPLIT */}
            {isLeftSplit && activePopup.imageUrl && (
              <div className="hidden md:block md:w-1/2 relative min-h-full overflow-hidden bg-neutral-100">
                <img
                  src={activePopup.imageUrl.trim()}
                  alt="Modal Visual"
                  referrerPolicy="no-referrer"
                  style={imageBlurPx > 0 ? { filter: `blur(${imageBlurPx}px)` } : undefined}
                  className="w-full h-full object-cover absolute inset-0"
                />
                {useOverlay && (
                  <div
                    className="absolute inset-y-0 right-0 w-24 hidden md:block pointer-events-none"
                    style={{ background: `linear-gradient(to left, ${hexToRgba(overlayColor, overlayOpacity)}, transparent)` }}
                  />
                )}
              </div>
            )}

            {/* CONTENIDO TEXTO */}
            <div
              className={`p-5 md:p-9 space-y-4 md:space-y-5 relative z-10 flex-1 flex flex-col justify-center overflow-y-auto ${
                (isLeftSplit || isRightSplit) ? 'w-full md:w-1/2' : 'w-full'
              }`}
            >
              {isTopBanner && activePopup.imageUrl && (
                <div className="w-full h-36 md:h-44 rounded-2xl overflow-hidden mb-2 shadow-sm border border-neutral-100 relative">
                  <img
                    src={activePopup.imageUrl.trim()}
                    alt="Banner Visual"
                    referrerPolicy="no-referrer"
                    style={imageBlurPx > 0 ? { filter: `blur(${imageBlurPx}px)` } : undefined}
                    className="w-full h-full object-cover"
                  />
                  {useOverlay && (
                    <div
                      className="absolute inset-x-0 bottom-0 h-16 pointer-events-none"
                      style={{ background: `linear-gradient(to top, ${hexToRgba(overlayColor, overlayOpacity)}, transparent)` }}
                    />
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {activePopup.badgeText && (
                  <span
                    style={{
                      backgroundColor: activePopup.badgeBg || '#5C9E43',
                      color: activePopup.badgeTextColor || '#FFFFFF',
                    }}
                    className="px-3.5 py-1 rounded-full font-mono font-black text-[10px] uppercase tracking-wider shadow-sm flex items-center gap-1"
                  >
                    <Zap size={12} />
                    {activePopup.badgeText}
                  </span>
                )}

                {activePopup.showCountdown && (
                  <span
                    style={{ color: activePopup.bulletIconColor || '#5C9E43' }}
                    className="text-[11px] font-mono font-bold flex items-center gap-1 bg-black/10 px-3 py-1 rounded-full"
                  >
                    <Clock size={12} /> Expira en {formatTime(countdown)}
                  </span>
                )}
              </div>

              <div className="space-y-2">
                <h3
                  style={{ color: resolvedTextColor }}
                  className="text-2xl md:text-3xl font-black leading-tight tracking-tight"
                >
                  {activePopup.title}
                </h3>
                <p
                  style={{ color: resolvedSubtitleColor }}
                  className="text-sm font-normal leading-relaxed"
                >
                  {activePopup.subtitle}
                </p>
              </div>

              {activePopup.showBullets && (
                <div className="p-4 rounded-2xl border space-y-2 bg-black/5 border-black/10">
                  {activePopup.bullet1 && (
                    <div className="flex items-center gap-2 text-xs font-medium" style={{ color: resolvedTextColor }}>
                      <CheckCircle2 size={15} style={{ color: activePopup.bulletIconColor || '#5C9E43' }} className="shrink-0" />
                      <span>{activePopup.bullet1}</span>
                    </div>
                  )}
                  {activePopup.bullet2 && (
                    <div className="flex items-center gap-2 text-xs font-medium" style={{ color: resolvedTextColor }}>
                      <CheckCircle2 size={15} style={{ color: activePopup.bulletIconColor || '#5C9E43' }} className="shrink-0" />
                      <span>{activePopup.bullet2}</span>
                    </div>
                  )}
                </div>
              )}

              {/* BOTÓN CTA OPCIONAL */}
              {activePopup.showCtaButton !== false && activePopup.ctaText && (
                <a
                  href={activePopup.ctaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleClose}
                  style={{
                    backgroundColor: activePopup.buttonBg || '#5C9E43',
                    color: activePopup.buttonTextColor || '#FFFFFF',
                  }}
                  className="w-full py-4 px-6 rounded-2xl font-black text-sm md:text-base transition-all flex items-center justify-center gap-2.5 shadow-lg cursor-pointer hover:opacity-90 active:scale-[0.98] group"
                >
                  <MessageSquare size={18} />
                  <span>{activePopup.ctaText}</span>
                  <ArrowRight size={17} className="group-hover:translate-x-1 transition-transform" />
                </a>
              )}
            </div>

            {/* CASO: DERECHA SPLIT */}
            {isRightSplit && activePopup.imageUrl && (
              <div className="hidden md:block md:w-1/2 relative min-h-full overflow-hidden bg-neutral-100">
                <img
                  src={activePopup.imageUrl.trim()}
                  alt="Modal Visual"
                  referrerPolicy="no-referrer"
                  style={imageBlurPx > 0 ? { filter: `blur(${imageBlurPx}px)` } : undefined}
                  className="w-full h-full object-cover absolute inset-0"
                />
                {useOverlay && (
                  <div
                    className="absolute inset-y-0 left-0 w-24 hidden md:block pointer-events-none"
                    style={{ background: `linear-gradient(to right, ${hexToRgba(overlayColor, overlayOpacity)}, transparent)` }}
                  />
                )}
              </div>
            )}
          </motion.div>
        </div>
      </AnimatePresence>
    );
  }

  // 2. RENDERIZADO SI ES POSICIÓN FLOTANTE (bottom-right / bottom-left / bottom-bar)
  const posClass = pos === 'bottom-right'
    ? 'bottom-4 right-4 left-4 sm:left-auto sm:right-6 sm:max-w-sm'
    : pos === 'bottom-left'
    ? 'bottom-4 left-4 right-4 sm:right-auto sm:left-6 sm:max-w-sm'
    : 'bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-6 max-w-4xl mx-auto';

  return (
    <AnimatePresence>
      <motion.div
        initial={{ y: 80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 80, opacity: 0 }}
        style={{ backgroundColor: isFullBackground ? 'transparent' : currentBgColor, borderColor: activePopup.borderColor || '#5C9E43' }}
        className={`fixed z-[99990] p-6 rounded-3xl border-2 shadow-2xl font-sans overflow-hidden ${posClass}`}
      >
        {isFullBackground && activePopup.imageUrl && (
          <>
            <img
              src={activePopup.imageUrl.trim()}
              alt="Fondo Popup"
              referrerPolicy="no-referrer"
              style={imageBlurPx > 0 ? { filter: `blur(${imageBlurPx}px)` } : undefined}
              className="absolute inset-0 w-full h-full object-cover z-0 pointer-events-none"
            />
            {fullBgOverlayCss && (
              <div
                className="absolute inset-0 z-0 pointer-events-none"
                style={fullBgOverlayCss}
              />
            )}
          </>
        )}

        {hasLottieBg && (
          <PopupLottieBackground
            url={activePopup.lottieBgUrl}
            opacity={lottieBgOpacity}
            speed={lottieBgSpeed}
            loop={lottieBgLoop}
            className="z-[1]"
          />
        )}

        <div className="relative z-10">
        {shouldShowImage && !isFullBackground && (
          <div className="w-full h-28 rounded-2xl overflow-hidden mb-3 border border-black/5">
            <img
              src={activePopup.imageUrl.trim()}
              alt="Imagen Popup"
              referrerPolicy="no-referrer"
              style={imageBlurPx > 0 ? { filter: `blur(${imageBlurPx}px)` } : undefined}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="flex items-center justify-between gap-3 mb-2">
          {activePopup.badgeText && (
            <span
              style={{ backgroundColor: activePopup.badgeBg || '#5C9E43', color: activePopup.badgeTextColor || '#FFFFFF' }}
              className="text-[9.5px] font-mono font-black px-2.5 py-0.5 rounded-full uppercase"
            >
              {activePopup.badgeText}
            </span>
          )}
          <button onClick={handleClose} className="text-neutral-400 hover:text-carbon cursor-pointer">
            <X size={16} />
          </button>
        </div>

        <h4 className="font-extrabold text-base text-carbon mb-1" style={{ color: resolvedTextColor }}>
          {activePopup.title}
        </h4>
        <p className="text-xs text-neutral-600 font-light mb-4" style={{ color: resolvedSubtitleColor }}>
          {activePopup.subtitle}
        </p>

        {activePopup.showCtaButton !== false && activePopup.ctaText && (
          <a
            href={activePopup.ctaUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleClose}
            style={{ backgroundColor: activePopup.buttonBg || '#5C9E43', color: activePopup.buttonTextColor || '#FFFFFF' }}
            className="w-full py-3 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-md"
          >
            <MessageSquare size={15} />
            <span>{activePopup.ctaText}</span>
          </a>
        )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
