import React from 'react';
import { getDict } from '../i18n';
import type { AvatarAction, AvatarConfig, Language, PresenceStatus } from '../types';
import { Avatar2DFallback } from './Avatar2DFallback';

export function Avatar({
  name,
  src,
  avatarConfig,
  seedKey,
  presence,
  action,
  size = 'md',
}: {
  name: string;
  src?: string | null;
  avatarConfig?: string | AvatarConfig | null;
  seedKey?: string;
  presence?: PresenceStatus;
  action?: AvatarAction;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}) {
  const dims =
    size === 'xs'
      ? 'w-6 h-6 text-[10px]'
      : size === 'sm'
        ? 'w-7 h-7 text-xs'
        : size === 'lg'
          ? 'w-11 h-11 text-sm'
          : size === 'xl'
            ? 'w-16 h-16 text-base'
            : 'w-9 h-9 text-xs';

  // If explicit uploaded photo URL exists and no custom avatar config override was requested, render photo
  if (src && !avatarConfig) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        className={`${dims} rounded-lg object-cover border border-slate-700/60 shrink-0 bg-[#131C36]`}
      />
    );
  }

  return (
    <Avatar2DFallback
      config={avatarConfig}
      seedKey={seedKey || name}
      name={name}
      presence={presence}
      action={action}
      size={size}
    />
  );
}

export function PresenceLabel({
  status,
  lang,
}: {
  status: PresenceStatus;
  lang: Language;
}) {
  const dict = getDict(lang);
  const colorMap: Record<PresenceStatus, string> = {
    online: 'text-emerald-400',
    busy: 'text-rose-400',
    away: 'text-amber-400',
    offline: 'text-slate-400',
  };
  const symbolMap: Record<PresenceStatus, string> = {
    online: '●',
    busy: '◆',
    away: '◐',
    offline: '○',
  };

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${colorMap[status]}`}>
      <span aria-hidden="true">{symbolMap[status]}</span>
      <span>{dict.presence[status]}</span>
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div
        className={`w-full ${maxWidth} bg-[#0D1428] border border-slate-800 rounded-xl shadow-2xl overflow-hidden`}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/80">
          <h3 className="text-base font-semibold text-white">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white text-sm px-2 py-1 rounded-md hover:bg-slate-800/70 transition-colors"
          >
            ✕
          </button>
        </div>
        <div className="p-5 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
