import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { AlertTriangle, Bell, Check, Info, Loader2, Search, X } from 'lucide-react';
import { GlassModal } from './GlassModal';

/**
 * Generates an optical bevel displacement map (Red = dX, Green = dY)
 * for rounded-rectangle glass refraction via SVG <feDisplacementMap>.
 */
function buildBevelDisplacementMapUrl(
  width: number,
  height: number,
  radius: number,
  bevelDepth: number
): string {
  if (typeof document === 'undefined') return '';
  const w = Math.max(40, Math.round(width));
  const h = Math.max(40, Math.round(height));
  const r = Math.min(radius, Math.min(w, h) / 2);
  const bevel = Math.max(4, Math.min(bevelDepth, Math.min(w, h) / 2));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(w, h);
  const data = img.data;
  const hw = w / 2;
  const hh = h / 2;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - hw;
      const py = y + 0.5 - hh;

      const qx = Math.abs(px) - (hw - r);
      const qy = Math.abs(py) - (hh - r);
      const outX = Math.max(qx, 0);
      const outY = Math.max(qy, 0);
      const sd = Math.hypot(outX, outY) + Math.min(Math.max(qx, qy), 0) - r;

      let nx = 0;
      let ny = 0;

      if (sd <= 0 && sd > -bevel) {
        // Distance inward from edge: 0 at rim, bevel at inner plateau
        const dIn = -sd;
        // Curved meniscus normal profile
        const t = 1 - dIn / bevel;
        const mag = Math.sin(t * (Math.PI / 2)) * t;

        if (outX > 0 || outY > 0) {
          const len = Math.hypot(outX, outY) || 1;
          nx = ((px >= 0 ? 1 : -1) * outX) / len;
          ny = ((py >= 0 ? 1 : -1) * outY) / len;
        } else if (qx > qy) {
          nx = px >= 0 ? 1 : -1;
        } else {
          ny = py >= 0 ? 1 : -1;
        }
        nx *= mag;
        ny *= mag;
      }

      const idx = (y * w + x) * 4;
      data[idx] = Math.round(128 + nx * 127);
      data[idx + 1] = Math.round(128 + ny * 127);
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

export interface LiquidGlassProps {
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  radius?: number;
  scale?: number;
  aberration?: number;
  bevelDepth?: number;
  frost?: number;
  tint?: number;
}

/**
 * True optical Liquid Glass surface inspired by liquidglass.dev:
 * uses procedural bevel displacement + optional chromatic aberration + specular rim highlights.
 */
export const LiquidGlass: React.FC<LiquidGlassProps> = ({
  children,
  className = '',
  style,
  radius = 24,
  scale = 36,
  aberration = 10,
  bevelDepth = 28,
  frost = 0.4,
  tint = 0.1,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const rawId = useId().replace(/:/g, '');
  const filterId = `lg-filter-${rawId}`;
  const [size, setSize] = useState({ w: 220, h: 140 });

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 16 && rect.height > 16) {
        setSize((prev) =>
          Math.abs(prev.w - rect.width) > 4 || Math.abs(prev.h - rect.height) > 4
            ? { w: Math.round(rect.width), h: Math.round(rect.height) }
            : prev
        );
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isMobile =
    typeof window !== 'undefined' &&
    (window.innerWidth <= 768 || 'ontouchstart' in window);

  const mapUrl = useMemo(
    () => (isMobile ? '' : buildBevelDisplacementMapUrl(size.w, size.h, radius, bevelDepth)),
    [isMobile, size.w, size.h, radius, bevelDepth]
  );

  const blurPx = isMobile ? 8 : Math.max(0, Math.round(frost * 18));

  return (
    <div
      ref={hostRef}
      className={`lg-panel relative overflow-hidden isolate ${className}`}
      style={{
        borderRadius: `${radius}px`,
        backdropFilter: mapUrl
          ? `url(#${filterId}) blur(${blurPx}px) saturate(175%)`
          : `blur(${Math.max(10, blurPx)}px) saturate(175%)`,
        WebkitBackdropFilter: `blur(${Math.max(10, blurPx)}px) saturate(175%)`,
        backgroundColor: `rgba(255, 255, 255, ${tint})`,
        boxShadow:
          '0 14px 42px rgba(0, 0, 0, 0.24), inset 0 1.5px 0 rgba(255, 255, 255, 0.56), inset 0 -1px 0 rgba(255, 255, 255, 0.16)',
        border: '1px solid rgba(255, 255, 255, 0.34)',
        ...style,
      }}
    >
      {mapUrl && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute w-0 h-0 overflow-hidden"
        >
          <defs>
            <filter
              id={filterId}
              x="0%"
              y="0%"
              width="100%"
              height="100%"
              colorInterpolationFilters="sRGB"
            >
              <feImage
                href={mapUrl}
                x="0"
                y="0"
                width={size.w}
                height={size.h}
                result="dispMap"
                preserveAspectRatio="none"
              />
              {aberration > 0 ? (
                <>
                  <feDisplacementMap
                    in="SourceGraphic"
                    in2="dispMap"
                    scale={scale + aberration}
                    xChannelSelector="R"
                    yChannelSelector="G"
                    result="dispR"
                  />
                  <feColorMatrix
                    in="dispR"
                    type="matrix"
                    values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
                    result="redCh"
                  />
                  <feDisplacementMap
                    in="SourceGraphic"
                    in2="dispMap"
                    scale={scale}
                    xChannelSelector="R"
                    yChannelSelector="G"
                    result="dispG"
                  />
                  <feColorMatrix
                    in="dispG"
                    type="matrix"
                    values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
                    result="greenCh"
                  />
                  <feDisplacementMap
                    in="SourceGraphic"
                    in2="dispMap"
                    scale={Math.max(0, scale - aberration)}
                    xChannelSelector="R"
                    yChannelSelector="G"
                    result="dispB"
                  />
                  <feColorMatrix
                    in="dispB"
                    type="matrix"
                    values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
                    result="blueCh"
                  />
                  <feBlend in="redCh" in2="greenCh" mode="screen" result="rg" />
                  <feBlend in="rg" in2="blueCh" mode="screen" />
                </>
              ) : (
                <feDisplacementMap
                  in="SourceGraphic"
                  in2="dispMap"
                  scale={scale}
                  xChannelSelector="R"
                  yChannelSelector="G"
                />
              )}
            </filter>
          </defs>
        </svg>
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit]"
        style={{
          background:
            'linear-gradient(145deg, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.04) 36%, transparent 65%, rgba(255,255,255,0.14) 100%)',
        }}
      />
      <div className="relative z-10 h-full w-full flex items-center justify-center">{children}</div>
    </div>
  );
};

export interface LiquidGlassSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  description?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

/**
 * liquidglass.dev-inspired refractive droplet toggle switch (`lg-switch`)
 * with optical specular lens thumb, spring stretch on press, and accessible semantics.
 */
export const LiquidGlassSwitch: React.FC<LiquidGlassSwitchProps> = ({
  checked,
  onChange,
  label,
  description,
  ariaLabel,
  disabled = false,
}) => {
  const [pressed, setPressed] = useState(false);
  const reduceMotion = useReducedMotion();

  const toggle = () => {
    if (disabled) return;
    onChange(!checked);
  };

  return (
    <div className="flex items-center justify-between gap-3">
      {(label || description) && (
        <div className="min-w-0">
          {label && (
            <div className="text-sm font-medium text-[var(--text-primary)]">{label}</div>
          )}
          {description && (
            <div className="text-xs text-[var(--text-secondary)] mt-0.5">{description}</div>
          )}
        </div>
      )}

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel || label || 'Toggle switch'}
        disabled={disabled}
        onClick={toggle}
        onPointerDown={() => setPressed(true)}
        onPointerUp={() => setPressed(false)}
        onPointerLeave={() => setPressed(false)}
        className={`lg-switch ${checked ? 'is-checked' : ''} ${pressed ? 'is-pressed' : ''} ${
          disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
        }`}
      >
        <span className="lg-switch-track" aria-hidden="true">
          <span className="lg-switch-caustic" />
        </span>
        <motion.span
          aria-hidden="true"
          className="lg-switch-thumb"
          animate={
            reduceMotion
              ? { x: checked ? 22 : 0 }
              : {
                  x: checked ? 22 : 0,
                  scaleX: pressed ? 1.22 : 1,
                  scaleY: pressed ? 1.06 : 1,
                }
          }
          transition={
            reduceMotion
              ? { duration: 0.05 }
              : { type: 'spring', stiffness: 520, damping: 32, mass: 0.7 }
          }
        >
          <span className="lg-switch-thumb-glint" />
        </motion.span>
      </button>
    </div>
  );
};

export interface LiquidGlassButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: 'neutral' | 'tinted' | 'light';
}

export const LiquidGlassButton: React.FC<LiquidGlassButtonProps> = ({
  tone = 'neutral',
  className = '',
  children,
  type = 'button',
  ...rest
}) => {
  const toneClass =
    tone === 'tinted'
      ? 'glass-button-primary'
      : tone === 'light'
        ? 'lg-button-light'
        : 'lg-button';

  return (
    <button
      type={type}
      className={`${toneClass} inline-flex items-center justify-center gap-2 font-semibold whitespace-nowrap shrink-0 ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};

export interface LiquidToastItem {
  id: string;
  message: string;
  icon?: 'check' | 'bell' | 'info';
}

export const RefractivePanel: React.FC<{
  children: React.ReactNode;
  className?: string;
  radius?: number | 'capsule';
  tone?: 'light' | 'dark';
  blur?: number;
  refraction?: number;
  bezel?: number;
  backdropMode?: 'auto' | 'backdrop';
}> = ({
  children,
  className = '',
  radius = 24,
  tone,
  blur = 1.2,
  refraction = 24,
  bezel = 0.56,
  backdropMode = 'backdrop',
}) => {
  const isLight =
    tone === 'light' ||
    (tone === undefined &&
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-theme') === 'light');

  return (
    <lg-panel
      radius={radius}
      tone={isLight ? 'light' : 'dark'}
      blur={blur}
      refraction={refraction}
      bezel={bezel}
      chroma={0.18}
      specular={0.78}
      backdrop={backdropMode === 'backdrop' ? 'none' : undefined}
      className={`lg-optical-panel ${className}`}
    >
      <div className="contents">{children}</div>
    </lg-panel>
  );
};

export interface LiquidSegmentedOption {
  value: string;
  label: string;
  disabled?: boolean;
}

/**
 * Native liquidglass.dev <lg-segmented> wrapper:
 * lifts & stretches an optical magnifying glass lens droplet on drag/switch.
 */
export const LiquidGlassSegmented: React.FC<{
  value: string;
  options: LiquidSegmentedOption[];
  onChange: (nextValue: string) => void;
  label?: string;
  className?: string;
}> = ({ value, options, onChange, label = 'Segmented options', className = '' }) => {
  const hostRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ value?: string }>).detail;
      if (detail?.value && detail.value !== value) {
        onChange(detail.value);
      }
    };
    el.addEventListener('change', handler);
    return () => el.removeEventListener('change', handler);
  }, [value, onChange]);

  useEffect(() => {
    const el = hostRef.current as (HTMLElement & { value?: string }) | null;
    if (el && el.value !== value) {
      el.setAttribute('value', value);
    }
  }, [value]);

  return (
    <lg-segmented
      ref={hostRef}
      value={value}
      label={label}
      className={`lg-optical-segmented ${className}`}
    >
      {options.map((opt) => (
        <button key={opt.value} type="button" value={opt.value} disabled={opt.disabled}>
          {opt.label}
        </button>
      ))}
    </lg-segmented>
  );
};

export const LiquidGlassToastStack: React.FC<{ toasts: LiquidToastItem[] }> = ({
  toasts,
}) => {
  if (toasts.length === 0) return null;
  const isLight =
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-theme') === 'light';
  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((t) => (
        <lg-panel
          key={t.id}
          radius="capsule"
          tone={isLight ? 'light' : 'dark'}
          blur={1.2}
          refraction={24}
          bezel={0.56}
          chroma={0.18}
          specular={0.78}
          backdrop="none"
          className="pointer-events-auto shadow-2xl lg-optical-panel"
        >
          <div className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)]">
            {t.icon === 'bell' ? (
              <Bell className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            ) : t.icon === 'info' ? (
              <Info className="w-3.5 h-3.5 text-[var(--accent-cyan)] shrink-0" />
            ) : (
              <Check className="w-3.5 h-3.5 text-[var(--success)] shrink-0" />
            )}
            <span>{t.message}</span>
          </div>
        </lg-panel>
      ))}
    </div>
  );
};

/* ============================================================================
   Stage 1 Reusable Liquid Glass UI Primitives
   ============================================================================ */

export interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'surface' | 'glass' | 'elevated';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
}

export const GlassCard: React.FC<GlassCardProps> = ({
  variant = 'surface',
  padding = 'md',
  interactive = false,
  className = '',
  children,
  ...rest
}) => {
  const variantClass =
    variant === 'glass'
      ? 'glass'
      : variant === 'elevated'
        ? 'glass-bento'
        : 'glass-surface';
  const paddingClass =
    padding === 'none'
      ? ''
      : padding === 'sm'
        ? 'p-3 sm:p-4'
        : padding === 'lg'
          ? 'p-5 sm:p-6'
          : 'p-4 sm:p-5';
  return (
    <div
      className={`${variantClass} ${paddingClass} ${interactive ? 'glass-interactive' : ''} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
};

export interface GlassIconButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  ariaLabel: string;
  tone?: 'neutral' | 'tinted' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const GlassIconButton: React.FC<GlassIconButtonProps> = ({
  ariaLabel,
  tone = 'neutral',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...rest
}) => {
  const sizeClass =
    size === 'sm'
      ? 'w-9 h-9 rounded-xl'
      : size === 'lg'
        ? 'w-11 h-11 rounded-2xl'
        : 'w-10 h-10 rounded-xl';
  const toneClass =
    tone === 'tinted'
      ? 'glass-button-primary text-white'
      : tone === 'danger'
        ? 'glass-button text-[var(--danger)] hover:border-rose-400/40'
        : 'glass-button text-[var(--text-primary)]';

  return (
    <button
      type={type}
      aria-label={ariaLabel}
      className={`${toneClass} ${sizeClass} inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50 ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};

export interface GlassToolbarProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}

export const GlassToolbar: React.FC<GlassToolbarProps> = ({
  className = '',
  children,
  ...rest
}) => {
  return (
    <div
      className={`glass-toolbar flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4 sm:py-2.5 ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
};

export interface GlassSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  shortcutHint?: string;
  className?: string;
}

export const GlassSearch: React.FC<GlassSearchProps> = ({
  value,
  onChange,
  placeholder = 'Search...',
  ariaLabel = 'Search',
  shortcutHint,
  className = '',
}) => {
  return (
    <div className={`relative flex items-center ${className}`}>
      <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="glass-input w-full pl-10 pr-16 py-2 text-sm min-h-[40px]"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2.5 p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      ) : shortcutHint ? (
        <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md border border-[var(--glass-border-subtle)] text-[10px] font-mono-num text-[var(--text-muted)] absolute right-2.5 pointer-events-none">
          {shortcutHint}
        </kbd>
      ) : null}
    </div>
  );
};

export interface GlassSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  valueLabel?: string;
  onChange: (next: number) => void;
  id?: string;
}

export const GlassSlider: React.FC<GlassSliderProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  valueLabel,
  onChange,
  id,
}) => {
  const autoId = useId();
  const sliderId = id || `glass-slider-${autoId}`;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <label htmlFor={sliderId} className="font-medium text-[var(--text-primary)]">
          {label}
        </label>
        <span className="font-mono-num text-[var(--accent)] font-semibold">
          {valueLabel ?? value}
        </span>
      </div>
      <input
        id={sliderId}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="glass-range w-full cursor-pointer"
      />
    </div>
  );
};

export interface GlassSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}

export const GlassSheet: React.FC<GlassSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-xl',
  children,
}) => (
  <GlassModal
    open={open}
    onClose={onClose}
    title={title}
    subtitle={subtitle}
    maxWidth={maxWidth}
    variant="sheet"
  >
    {children}
  </GlassModal>
);

export const GlassEmptyState: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ icon, title, description, actionLabel, onAction }) => (
  <div className="glass-surface p-8 sm:p-10 text-center space-y-3">
    {icon && (
      <div className="w-11 h-11 rounded-2xl bg-[var(--accent)]/12 border border-[var(--accent)]/25 text-[var(--accent)] flex items-center justify-center mx-auto">
        {icon}
      </div>
    )}
    <div className="space-y-1 max-w-sm mx-auto">
      <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
      {description && (
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{description}</p>
      )}
    </div>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="glass-button-primary px-4 py-2 text-xs font-semibold cursor-pointer"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const GlassLoadingState: React.FC<{ label?: string; compact?: boolean }> = ({
  label = 'Loading...',
  compact = false,
}) => (
  <div
    className={`glass-surface flex items-center justify-center gap-2.5 text-xs text-[var(--text-secondary)] ${
      compact ? 'p-4' : 'p-8 sm:p-10'
    }`}
    role="status"
    aria-live="polite"
  >
    <Loader2 className="w-4 h-4 text-[var(--accent)] animate-spin shrink-0" />
    <span>{label}</span>
  </div>
);

export const GlassErrorState: React.FC<{
  title?: string;
  message: string;
  onRetry?: () => void;
}> = ({ title = 'Something went wrong', message, onRetry }) => (
  <div
    className="glass-surface p-6 text-center space-y-3 border border-rose-500/30"
    role="alert"
  >
    <div className="w-10 h-10 rounded-2xl bg-rose-500/12 border border-rose-500/30 text-[var(--danger)] flex items-center justify-center mx-auto">
      <AlertTriangle className="w-5 h-5" />
    </div>
    <div className="space-y-1 max-w-md mx-auto">
      <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="text-xs text-[var(--text-secondary)]">{message}</p>
    </div>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="glass-button px-4 py-2 text-xs font-semibold cursor-pointer"
      >
        Retry
      </button>
    )}
  </div>
);

export const GlassContextMenu: React.FC<{
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
}> = ({ open, onClose, children, className = '' }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} aria-hidden="true" />
      <div
        role="menu"
        className={`absolute right-0 mt-2 w-52 glass-modal p-1.5 rounded-2xl shadow-2xl border border-[var(--glass-border)] z-40 space-y-1 text-xs ${className}`}
      >
        {children}
      </div>
    </>
  );
};
