'use client';

import { useState, useEffect } from 'react';
import {
  Sparkles,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  AlertCircle,
  Calendar,
  Clock,
  Link2,
  Eye,
  X,
  ToggleLeft,
  ToggleRight,
  Code2,
} from 'lucide-react';
import {
  LottiePlayer,
  NavbarBackgroundLottie,
  getTodayDateStr,
  addDaysToDateStr,
  getEffectiveEndDate,
  getAnimationScheduleStatus,
} from './NavbarLottie';

const WEEKDAYS = [
  { day: 1, label: 'L', full: 'Lunes' },
  { day: 2, label: 'M', full: 'Martes' },
  { day: 3, label: 'X', full: 'Miércoles' },
  { day: 4, label: 'J', full: 'Jueves' },
  { day: 5, label: 'V', full: 'Viernes' },
  { day: 6, label: 'S', full: 'Sábado' },
  { day: 0, label: 'D', full: 'Domingo' },
];

const QUICK_DAYS = [1, 3, 7, 15, 30];

const POSITIONS = [
  { id: 'logo', label: 'Junto al Logo', desc: 'A la derecha del isotipo de Trébol Digital' },
  { id: 'right', label: 'Junto al CTA', desc: 'Al lado de redes sociales y botón de acción' },
  { id: 'background', label: 'Fondo Navbar', desc: 'Decoración sutil en el fondo de la barra' },
];

function createEmptyAnimation() {
  const today = getTodayDateStr();
  return {
    id: `lottie-${Date.now()}`,
    nombre: 'Nueva Animación Navbar',
    lottieUrl: '',
    lottieJson: '',
    position: 'logo',
    size: 40,
    loop: true,
    speed: 1,
    active: true,
    scheduleMode: 'duration',
    startDate: today,
    durationDays: 7,
    endDate: addDaysToDateStr(today, 6),
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    linkUrl: '',
    tooltip: '',
  };
}

export default function AdminNavbarLottieManager() {
  const [config, setConfig] = useState({ enabled: true, animations: [] });
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showJsonInput, setShowJsonInput] = useState(false);
  const [previewStatus, setPreviewStatus] = useState({ loading: false, error: '', loaded: false, meta: null });
  const [previewDarkBg, setPreviewDarkBg] = useState(false);

  useEffect(() => {
    let mounted = true;
    fetch('/api/navbar-lottie')
      .then((r) => r.json())
      .then((data) => {
        if (!mounted) return;
        const normalized = {
          enabled: data?.enabled !== false,
          animations: Array.isArray(data?.animations) ? data.animations : [],
        };
        setConfig(normalized);
        if (normalized.animations.length > 0) {
          setSelectedId(normalized.animations[0].id);
        }
      })
      .catch((e) => {
        if (mounted) setErrorMsg('No se pudo cargar la configuración de animaciones: ' + e.message);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const currentAnim = config.animations.find((a) => a.id === selectedId) || config.animations[0] || null;

  const updateCurrentAnim = (fields) => {
    if (!currentAnim) return;
    setConfig((prev) => ({
      ...prev,
      animations: prev.animations.map((a) => {
        if (a.id !== currentAnim.id) return a;
        const next = { ...a, ...fields };
        if (next.scheduleMode === 'duration') {
          const start = next.startDate || getTodayDateStr();
          const days = Math.max(1, Number(next.durationDays) || 1);
          next.endDate = addDaysToDateStr(start, days - 1);
        }
        return next;
      }),
    }));
    setErrorMsg('');
  };

  const toggleWeekday = (dayNum) => {
    if (!currentAnim) return;
    const current = Array.isArray(currentAnim.daysOfWeek) ? currentAnim.daysOfWeek : [0, 1, 2, 3, 4, 5, 6];
    const next = current.includes(dayNum)
      ? current.filter((d) => d !== dayNum)
      : [...current, dayNum];
    updateCurrentAnim({ daysOfWeek: next.length > 0 ? next : [dayNum] });
  };

  const handleCreate = () => {
    const item = createEmptyAnimation();
    setConfig((prev) => ({
      ...prev,
      animations: [item, ...prev.animations],
    }));
    setSelectedId(item.id);
    setShowJsonInput(false);
  };

  const handleDelete = (idToDelete) => {
    setConfig((prev) => {
      const nextList = prev.animations.filter((a) => a.id !== idToDelete);
      if (selectedId === idToDelete) {
        setSelectedId(nextList[0]?.id || '');
      }
      return { ...prev, animations: nextList };
    });
  };

  const saveToServer = async (overrideConfig) => {
    const payload = overrideConfig || config;
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/navbar-lottie', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `Error del servidor (${res.status})`);
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (e) {
      setErrorMsg(e.message || 'No se pudo guardar en el servidor.');
    } finally {
      setSaving(false);
    }
  };

  const renderStatusBadge = (anim) => {
    const st = getAnimationScheduleStatus(anim);
    if (!config.enabled) {
      return <span className="text-[9px] font-mono font-bold text-neutral-400">○ Módulo apagado</span>;
    }
    if (st.status === 'active') {
      return (
        <span className="text-[9px] font-mono font-bold text-emerald-600">
          ● Activa{st.daysRemaining ? ` · quedan ${st.daysRemaining}d` : ' · siempre'}
        </span>
      );
    }
    if (st.status === 'scheduled') {
      return (
        <span className="text-[9px] font-mono font-bold text-blue-600">
          ⏳ Inicia en {st.daysRemaining}d
        </span>
      );
    }
    if (st.status === 'weekday_off') {
      return <span className="text-[9px] font-mono font-bold text-amber-600">◷ Inactiva hoy (día)</span>;
    }
    if (st.status === 'expired') {
      return <span className="text-[9px] font-mono font-bold text-neutral-400">✓ Finalizada</span>;
    }
    return <span className="text-[9px] font-mono font-bold text-neutral-400">○ Pausada</span>;
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-12">
        <div className="space-y-4 text-center">
          <div className="w-10 h-10 rounded-full border-4 border-trebol border-t-transparent animate-spin mx-auto" />
          <p className="text-carbon/40 font-mono text-xs">Cargando animaciones LottieFiles del Navbar…</p>
        </div>
      </div>
    );
  }

  const effectiveEnd = currentAnim ? getEffectiveEndDate(currentAnim) : null;
  const currentSchedule = currentAnim ? getAnimationScheduleStatus(currentAnim) : null;

  return (
    <div className="flex-1 flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-72 bg-white border-r border-neutral-200/80 p-5 space-y-4 shadow-sm shrink-0">
        <div className="p-3 rounded-2xl bg-hueso border border-neutral-200 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold text-carbon block">Animaciones Navbar</span>
            <span className="text-[10px] font-mono text-neutral-400">
              {config.enabled ? 'Habilitadas en el sitio' : 'Desactivadas globalmente'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setConfig((prev) => ({ ...prev, enabled: !prev.enabled }))}
            className="text-trebol cursor-pointer"
            title="Activar o desactivar globalmente"
          >
            {config.enabled ? <ToggleRight size={28} /> : <ToggleLeft size={28} className="text-neutral-400" />}
          </button>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-mono font-bold text-neutral-400 uppercase tracking-wider">
            Lotties ({config.animations.length})
          </span>
          <button
            type="button"
            onClick={handleCreate}
            className="p-1.5 rounded-xl bg-trebol/10 text-trebol hover:bg-trebol hover:text-white transition-all cursor-pointer"
            title="Crear Nueva Animación"
          >
            <Plus size={16} />
          </button>
        </div>

        <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
          {config.animations.length === 0 ? (
            <div className="p-4 rounded-2xl bg-hueso border border-dashed border-neutral-300 text-center space-y-2">
              <p className="text-[11px] text-neutral-400 font-mono">Sin animaciones configuradas</p>
              <button
                type="button"
                onClick={handleCreate}
                className="px-3 py-1.5 rounded-xl bg-trebol text-white font-mono text-[10px] font-bold cursor-pointer hover:bg-carbon transition-all"
              >
                + Agregar Lottie
              </button>
            </div>
          ) : (
            config.animations.map((anim) => (
              <div
                key={anim.id}
                onClick={() => setSelectedId(anim.id)}
                className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start justify-between gap-2 ${
                  currentAnim?.id === anim.id
                    ? 'bg-trebol/10 border-trebol text-trebol shadow-sm'
                    : 'bg-hueso/60 border-neutral-200 text-carbon hover:bg-white'
                }`}
              >
                <div className="min-w-0">
                  <span className="text-xs block truncate font-bold leading-snug">{anim.nombre || 'Sin nombre'}</span>
                  <span className="text-[10px] font-mono text-neutral-400 block mt-0.5 truncate">
                    {POSITIONS.find((p) => p.id === (anim.position || 'logo'))?.label} · {anim.size || 40}px
                  </span>
                  <div className="mt-1">{renderStatusBadge(anim)}</div>
                </div>
                {currentAnim?.id === anim.id && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(anim.id);
                    }}
                    className="text-rose-400 hover:text-rose-600 p-1 cursor-pointer shrink-0 mt-0.5"
                    title="Eliminar Animación"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <button
          type="button"
          onClick={() => saveToServer()}
          disabled={saving}
          className="w-full py-2.5 rounded-xl bg-trebol text-white font-mono font-bold text-xs flex items-center justify-center gap-2 hover:bg-lime-600 transition-all cursor-pointer shadow-md disabled:opacity-60"
        >
          <Save size={14} />
          <span>{saving ? 'Guardando…' : 'Guardar en Servidor'}</span>
        </button>
      </aside>

      {/* Main Editor */}
      {!currentAnim ? (
        <main className="flex-1 p-8 flex items-center justify-center">
          <div className="max-w-md w-full bg-white rounded-[2.5rem] border border-neutral-200 p-8 text-center space-y-4 shadow-sm">
            <div className="w-16 h-16 rounded-2xl bg-trebol/10 border border-trebol/20 flex items-center justify-center text-trebol mx-auto">
              <Sparkles size={30} />
            </div>
            <h3 className="text-lg font-black text-carbon">Animaciones LottieFiles en Navbar</h3>
            <p className="text-xs text-carbon/70 font-light leading-relaxed">
              Agrega animaciones de LottieFiles al navbar para fechas especiales, campañas o eventos y prográmalas automáticamente por días.
            </p>
            <button
              type="button"
              onClick={handleCreate}
              className="px-6 py-3 rounded-2xl bg-trebol text-white font-black text-xs hover:bg-lime-600 transition-all cursor-pointer shadow-md inline-flex items-center gap-2"
            >
              <Plus size={16} /> Crear mi primera Animación
            </button>
          </div>
        </main>
      ) : (
        <main className="flex-1 p-6 md:p-8 overflow-y-auto space-y-6">
          {saved && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-mono font-bold flex items-center justify-between shadow-sm">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-trebol" />
                <span>Animaciones del Navbar guardadas y activas en el sitio.</span>
              </div>
              <span className="text-trebol">✓ Guardado</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-mono font-bold flex items-center justify-between shadow-sm">
              <div className="flex items-center gap-2">
                <AlertCircle size={16} className="text-rose-600 shrink-0" />
                <span>{errorMsg}</span>
              </div>
              <button type="button" onClick={() => setErrorMsg('')} className="text-rose-500 hover:text-rose-700 cursor-pointer">
                <X size={14} />
              </button>
            </div>
          )}

          {/* Header */}
          <div className="bg-white p-6 rounded-3xl border border-neutral-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Sparkles size={20} className="text-trebol" />
                <h2 className="text-xl font-black text-carbon tracking-tight truncate max-w-sm">
                  {currentAnim.nombre || 'Animación Lottie'}
                </h2>
              </div>
              <div className="flex items-center gap-2">{renderStatusBadge(currentAnim)}</div>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => updateCurrentAnim({ active: !currentAnim.active })}
                className={`px-4 py-2 rounded-xl font-mono text-xs font-bold cursor-pointer transition-all border ${
                  currentAnim.active
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    : 'bg-hueso text-neutral-500 border-neutral-200'
                }`}
              >
                {currentAnim.active ? '● Activa' : '○ Pausada'}
              </button>
              <button
                type="button"
                onClick={() => saveToServer()}
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-trebol text-white font-mono text-xs font-bold flex items-center gap-1.5 hover:bg-lime-600 transition-colors shadow-md cursor-pointer disabled:opacity-60"
              >
                <Save size={14} />
                <span>{saving ? 'Guardando…' : 'Guardar Cambios'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div className="xl:col-span-7 space-y-5">
              {/* 1. Configuración LottieFiles */}
              <div className="bg-white p-6 rounded-3xl border border-neutral-200/80 shadow-sm space-y-4 text-xs">
                <div className="flex items-center gap-2 text-trebol border-b border-neutral-100 pb-3">
                  <Sparkles size={16} />
                  <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-carbon">
                    1. Animación de LottieFiles
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="font-bold text-carbon/80 block mb-1 font-mono">Nombre de la Campaña / Animación</label>
                    <input
                      type="text"
                      value={currentAnim.nombre || ''}
                      onChange={(e) => updateCurrentAnim({ nombre: e.target.value })}
                      placeholder="Ej. Navidad 2026, Buen Fin, Aniversario..."
                      className="w-full bg-hueso border border-neutral-200 text-carbon rounded-xl p-2.5 font-sans text-xs focus:border-trebol focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-carbon/80 font-mono">URL de LottieFiles (.lottie o .json)</label>
                      <button
                        type="button"
                        onClick={() => setShowJsonInput((v) => !v)}
                        className="text-[10px] font-mono text-trebol hover:underline cursor-pointer inline-flex items-center gap-1"
                      >
                        <Code2 size={11} />
                        {showJsonInput ? 'Ocultar JSON directo' : 'O pegar JSON directo'}
                      </button>
                    </div>
                    <input
                      type="url"
                      value={currentAnim.lottieUrl || ''}
                      onChange={(e) => updateCurrentAnim({ lottieUrl: e.target.value })}
                      placeholder="https://lottie.host/.../animacion.lottie o .json"
                      className="w-full bg-hueso border border-neutral-200 text-carbon rounded-xl p-2.5 font-mono text-xs focus:border-trebol focus:outline-none"
                    />
                    <p className="text-[10px] text-neutral-400 mt-1">
                      Acepta enlaces <strong>.lottie</strong> y <strong>.json</strong> directos de LottieFiles (Asset Link), o puedes pegar el JSON directamente.
                    </p>
                  </div>

                  {showJsonInput && (
                    <div className="sm:col-span-2">
                      <label className="font-bold text-carbon/80 block mb-1 font-mono">JSON de Lottie (opcional, tiene prioridad sobre la URL)</label>
                      <textarea
                        rows={4}
                        value={currentAnim.lottieJson || ''}
                        onChange={(e) => updateCurrentAnim({ lottieJson: e.target.value })}
                        placeholder='{"v":"5.7.4","fr":30,...}'
                        className="w-full bg-hueso border border-neutral-200 text-carbon rounded-xl p-2.5 font-mono text-[11px] focus:border-trebol focus:outline-none resize-y"
                      />
                    </div>
                  )}

                  <div className="sm:col-span-2">
                    <label className="font-bold text-carbon/80 block mb-1.5 font-mono">Posición en el Navbar</label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {POSITIONS.map((pos) => (
                        <button
                          key={pos.id}
                          type="button"
                          onClick={() => updateCurrentAnim({ position: pos.id })}
                          className={`p-3 rounded-2xl border text-left cursor-pointer transition-all ${
                            (currentAnim.position || 'logo') === pos.id
                              ? 'bg-trebol/10 border-trebol text-trebol'
                              : 'bg-hueso border-neutral-200 text-carbon hover:bg-white'
                          }`}
                        >
                          <span className="font-bold text-xs block">{pos.label}</span>
                          <span className="text-[10px] text-neutral-500 leading-tight block mt-0.5">{pos.desc}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="font-bold text-carbon/80 block mb-1 font-mono">
                      Tamaño ({currentAnim.size || 40}px)
                    </label>
                    <input
                      type="range"
                      min={20}
                      max={currentAnim.position === 'background' ? 220 : 80}
                      value={currentAnim.size || 40}
                      onChange={(e) => updateCurrentAnim({ size: Number(e.target.value) })}
                      className="w-full accent-trebol cursor-pointer"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-carbon/80 block mb-1 font-mono">
                      Velocidad ({currentAnim.speed || 1}x)
                    </label>
                    <div className="flex gap-1.5">
                      {[0.5, 1, 1.5, 2].map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => updateCurrentAnim({ speed: spd })}
                          className={`flex-1 py-1.5 rounded-xl font-mono text-[11px] font-bold border cursor-pointer transition-all ${
                            (Number(currentAnim.speed) || 1) === spd
                              ? 'bg-carbon text-white border-carbon'
                              : 'bg-hueso text-carbon border-neutral-200 hover:border-trebol'
                          }`}
                        >
                          {spd}x
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="font-bold text-carbon/80 block mb-1 font-mono flex items-center gap-1">
                      <Link2 size={11} /> Enlace al hacer clic (opcional)
                    </label>
                    <input
                      type="text"
                      value={currentAnim.linkUrl || ''}
                      onChange={(e) => updateCurrentAnim({ linkUrl: e.target.value })}
                      placeholder="/agenda o https://..."
                      className="w-full bg-hueso border border-neutral-200 text-carbon rounded-xl p-2.5 font-mono text-xs focus:border-trebol focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-carbon/80 block mb-1 font-mono">Tooltip / Texto al pasar mouse</label>
                    <input
                      type="text"
                      value={currentAnim.tooltip || ''}
                      onChange={(e) => updateCurrentAnim({ tooltip: e.target.value })}
                      placeholder="Ej. ¡Felices fiestas!"
                      className="w-full bg-hueso border border-neutral-200 text-carbon rounded-xl p-2.5 font-sans text-xs focus:border-trebol focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2 flex items-center justify-between pt-1">
                    <span className="font-bold text-carbon/80 font-mono">Reproducir en bucle infinito (Loop)</span>
                    <button
                      type="button"
                      onClick={() => updateCurrentAnim({ loop: currentAnim.loop === false })}
                      className={`px-3 py-1 rounded-xl font-mono text-[11px] font-bold border cursor-pointer ${
                        currentAnim.loop !== false
                          ? 'bg-trebol/10 text-trebol border-trebol/30'
                          : 'bg-hueso text-neutral-500 border-neutral-200'
                      }`}
                    >
                      {currentAnim.loop !== false ? 'Sí (Loop)' : 'Solo 1 vez'}
                    </button>
                  </div>
                </div>
              </div>

              {/* 2. Programación por Tiempo (Días) */}
              <div className="bg-white p-6 rounded-3xl border border-neutral-200/80 shadow-sm space-y-4 text-xs">
                <div className="flex items-center gap-2 text-trebol border-b border-neutral-100 pb-3">
                  <Calendar size={16} />
                  <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-carbon">
                    2. Programación por Tiempo (Días)
                  </h3>
                </div>

                {/* Modo de programación */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'duration', label: 'Por días', desc: 'Inicio + N días' },
                    { id: 'dates', label: 'Rango fechas', desc: 'Inicio y fin' },
                    { id: 'always', label: 'Siempre', desc: 'Sin caducidad' },
                  ].map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => updateCurrentAnim({ scheduleMode: mode.id })}
                      className={`p-3 rounded-2xl border text-left cursor-pointer transition-all ${
                        (currentAnim.scheduleMode || 'duration') === mode.id
                          ? 'bg-carbon text-white border-carbon shadow-sm'
                          : 'bg-hueso border-neutral-200 text-carbon hover:border-trebol'
                      }`}
                    >
                      <span className="font-bold text-xs block">{mode.label}</span>
                      <span className={`text-[10px] block mt-0.5 ${(currentAnim.scheduleMode || 'duration') === mode.id ? 'text-white/70' : 'text-neutral-400'}`}>
                        {mode.desc}
                      </span>
                    </button>
                  ))}
                </div>

                {(currentAnim.scheduleMode || 'duration') !== 'always' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="font-bold text-carbon/80 block mb-1 font-mono">Fecha de Inicio</label>
                      <input
                        type="date"
                        value={currentAnim.startDate || getTodayDateStr()}
                        onChange={(e) => updateCurrentAnim({ startDate: e.target.value })}
                        className="w-full bg-hueso border border-neutral-200 text-carbon rounded-xl p-2.5 font-mono text-xs focus:border-trebol focus:outline-none"
                      />
                    </div>

                    {(currentAnim.scheduleMode || 'duration') === 'duration' ? (
                      <div>
                        <label className="font-bold text-carbon/80 block mb-1 font-mono">Duración (en días)</label>
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={currentAnim.durationDays || 7}
                          onChange={(e) => updateCurrentAnim({ durationDays: Math.max(1, Number(e.target.value) || 1) })}
                          className="w-full bg-hueso border border-neutral-200 text-carbon rounded-xl p-2.5 font-mono text-xs focus:border-trebol focus:outline-none"
                        />
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {QUICK_DAYS.map((d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => updateCurrentAnim({ durationDays: d })}
                              className={`px-2 py-1 rounded-lg font-mono text-[10px] font-bold border cursor-pointer transition-all ${
                                Number(currentAnim.durationDays) === d
                                  ? 'bg-trebol text-white border-trebol'
                                  : 'bg-white text-carbon/70 border-neutral-200 hover:border-trebol'
                              }`}
                            >
                              {d} {d === 1 ? 'día' : 'días'}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label className="font-bold text-carbon/80 block mb-1 font-mono">Fecha de Finalización</label>
                        <input
                          type="date"
                          value={currentAnim.endDate || getTodayDateStr()}
                          min={currentAnim.startDate || ''}
                          onChange={(e) => updateCurrentAnim({ endDate: e.target.value })}
                          className="w-full bg-hueso border border-neutral-200 text-carbon rounded-xl p-2.5 font-mono text-xs focus:border-trebol focus:outline-none"
                        />
                      </div>
                    )}

                    {effectiveEnd && (
                      <div className="sm:col-span-2 p-3 rounded-2xl bg-trebol/5 border border-trebol/20 flex items-center justify-between text-[11px] font-mono">
                        <span className="text-carbon/70 flex items-center gap-1.5">
                          <Clock size={13} className="text-trebol" />
                          Vigencia: <strong>{currentAnim.startDate || getTodayDateStr()}</strong> al <strong>{effectiveEnd}</strong>
                        </span>
                        {currentSchedule?.status === 'active' && currentSchedule.daysRemaining && (
                          <span className="text-trebol font-bold">
                            Quedan {currentSchedule.daysRemaining} {currentSchedule.daysRemaining === 1 ? 'día' : 'días'}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Días de la semana */}
                <div className="pt-2 border-t border-neutral-100 space-y-2">
                  <label className="font-bold text-carbon/80 block font-mono">Días de la semana activos</label>
                  <div className="flex flex-wrap gap-1.5">
                    {WEEKDAYS.map((wd) => {
                      const activeDays = Array.isArray(currentAnim.daysOfWeek) ? currentAnim.daysOfWeek : [0, 1, 2, 3, 4, 5, 6];
                      const isOn = activeDays.includes(wd.day);
                      return (
                        <button
                          key={wd.day}
                          type="button"
                          title={wd.full}
                          onClick={() => toggleWeekday(wd.day)}
                          className={`w-9 h-9 rounded-xl font-mono text-xs font-bold border cursor-pointer transition-all ${
                            isOn
                              ? 'bg-trebol text-white border-trebol shadow-sm'
                              : 'bg-hueso text-neutral-400 border-neutral-200 hover:border-trebol'
                          }`}
                        >
                          {wd.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Vista Previa en Vivo */}
            <div className="xl:col-span-5 sticky top-24 space-y-4">
              <div className="bg-white border border-neutral-200/90 rounded-[2.2rem] p-5 shadow-xl space-y-4 overflow-hidden">
                <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                  <div className="flex items-center gap-2">
                    <Eye size={15} className="text-trebol" />
                    <h3 className="font-extrabold text-carbon text-sm tracking-tight">Vista Previa del Navbar</h3>
                  </div>
                  {renderStatusBadge(currentAnim)}
                </div>

                {/* Simulación del Navbar */}
                <div className={`relative rounded-full border px-4 py-2.5 shadow-md flex items-center justify-between overflow-hidden min-h-[58px] transition-colors ${previewDarkBg ? 'bg-carbon border-neutral-700 text-white' : 'bg-white/95 border-neutral-200 text-carbon'}`}>
                  {(currentAnim.position || 'logo') === 'background' && (currentAnim.lottieUrl || currentAnim.lottieJson) && (
                    <NavbarBackgroundLottie
                      lottieUrl={currentAnim.lottieUrl}
                      lottieJson={currentAnim.lottieJson}
                      size={Math.min(220, Math.max(24, Number(currentAnim.size) || 64))}
                      loop={currentAnim.loop !== false}
                      speed={Number(currentAnim.speed) || 1}
                      onStatusChange={setPreviewStatus}
                    />
                  )}

                  <div className="relative z-10 flex items-center gap-2">
                    <img src={previewDarkBg ? '/images/TREBOL_BLANCO.png' : '/images/TREBOL_01.png'} alt="Trébol" className="w-7 h-7 object-contain" />
                    <span className={`text-xs font-black ${previewDarkBg ? 'text-white' : 'text-carbon'}`}>Trébol Digital</span>
                    {(currentAnim.position || 'logo') === 'logo' && (currentAnim.lottieUrl || currentAnim.lottieJson) && (
                      <LottiePlayer
                        lottieUrl={currentAnim.lottieUrl}
                        lottieJson={currentAnim.lottieJson}
                        size={Math.min(80, Math.max(20, Number(currentAnim.size) || 36))}
                        loop={currentAnim.loop !== false}
                        speed={Number(currentAnim.speed) || 1}
                        onStatusChange={setPreviewStatus}
                      />
                    )}
                  </div>

                  <div className={`relative z-10 hidden sm:flex items-center gap-2 text-[10px] font-bold ${previewDarkBg ? 'text-white/70' : 'text-carbon/60'}`}>
                    <span>Inicio</span>
                    <span>Soluciones</span>
                    <span>Insights</span>
                  </div>

                  <div className="relative z-10 flex items-center gap-2">
                    {(currentAnim.position || 'logo') === 'right' && (currentAnim.lottieUrl || currentAnim.lottieJson) && (
                      <LottiePlayer
                        lottieUrl={currentAnim.lottieUrl}
                        lottieJson={currentAnim.lottieJson}
                        size={Math.min(80, Math.max(20, Number(currentAnim.size) || 36))}
                        loop={currentAnim.loop !== false}
                        speed={Number(currentAnim.speed) || 1}
                        onStatusChange={setPreviewStatus}
                      />
                    )}
                    <span className="px-3 py-1 rounded-full bg-trebol text-white text-[10px] font-bold">
                      Diagnóstico
                    </span>
                  </div>
                </div>

                {/* Info y selector de fondo de la vista previa (sin duplicar instancia Lottie) */}
                {(currentAnim.lottieUrl || currentAnim.lottieJson) && !previewStatus.error && (
                  <div className="flex items-center justify-between text-[10px] font-mono text-neutral-400 pt-1">
                    <span>
                      {previewStatus.loaded
                        ? `✓ Cargada (${previewStatus.meta?.w || 0}×${previewStatus.meta?.h || 0} · ${previewStatus.meta?.layers || 0} capas · ${currentAnim.speed || 1}x · ${currentAnim.size || 40}px)`
                        : 'Cargando…'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewDarkBg((v) => !v)}
                      className="px-2.5 py-1 rounded-lg border border-neutral-200 hover:border-trebol text-carbon cursor-pointer"
                    >
                      {previewDarkBg ? '☀ Fondo claro' : '☾ Fondo oscuro'}
                    </button>
                  </div>
                )}

                {previewStatus.loading && (
                  <p className="text-[11px] font-mono text-neutral-400 text-center">Cargando animación LottieFiles…</p>
                )}

                {previewStatus.error && (
                  <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-mono flex items-start gap-2">
                    <AlertCircle size={14} className="shrink-0 mt-0.5" />
                    <span>{previewStatus.error}. Verifica que la URL apunte a un archivo .lottie o .json público de LottieFiles o pega el JSON directamente.</span>
                  </div>
                )}

                {!currentAnim.lottieUrl && !currentAnim.lottieJson && (
                  <div className="p-4 rounded-2xl bg-hueso border border-dashed border-neutral-300 text-center text-[11px] text-neutral-500">
                    Pega una URL <strong>.lottie</strong> o <strong>.json</strong> de LottieFiles (ej. <code className="text-[10px]">https://lottie.host/.../anim.lottie</code>) o pega el JSON directo para ver la vista previa en vivo.
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
