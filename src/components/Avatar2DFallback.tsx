import React from 'react';
import { parseAvatarConfig } from '../lib/avatarConfig';
import type { AvatarAction, AvatarConfig, PresenceStatus } from '../types';

export function Avatar2DFallback({
  config,
  seedKey,
  name,
  presence,
  action,
  size = 'md',
  className = '',
}: {
  config?: string | AvatarConfig | null;
  seedKey?: string;
  name?: string;
  presence?: PresenceStatus;
  action?: AvatarAction;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
}) {
  const cfg = parseAvatarConfig(config, seedKey || name || 'ov');

  const sizeClass =
    size === 'xs'
      ? 'w-6 h-6 rounded-md'
      : size === 'sm'
        ? 'w-7 h-7 rounded-lg'
        : size === 'lg'
          ? 'w-11 h-11 rounded-xl'
          : size === 'xl'
            ? 'w-16 h-16 rounded-2xl'
            : size === '2xl'
              ? 'w-32 h-32 rounded-2xl'
              : 'w-9 h-9 rounded-lg';

  const presenceColor: Record<PresenceStatus, string> = {
    online: '#10B981',
    busy: '#F43F5E',
    away: '#F59E0B',
    offline: '#64748B',
  };

  const headRx = cfg.faceShape === 'square' ? 19 : cfg.faceShape === 'defined' ? 17.5 : 18.5;
  const shoulderW =
    cfg.genderPresentation === 'masculine' ? 68 : cfg.genderPresentation === 'feminine' ? 56 : 62;
  const shoulderX = (100 - shoulderW) / 2;

  return (
    <div
      className={`relative inline-flex shrink-0 select-none overflow-hidden border border-slate-700/70 bg-[#0D152E] ${sizeClass} ${className}`}
      title={name}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
        <defs>
          <radialGradient id={`bg-${seedKey || 'ov'}`} cx="50%" cy="35%" r="70%">
            <stop offset="0%" stopColor={cfg.accentColor} stopOpacity="0.32" />
            <stop offset="100%" stopColor="#091024" stopOpacity="1" />
          </radialGradient>
        </defs>
        <rect width="100" height="100" fill={`url(#bg-${seedKey || 'ov'})`} />

        {/* Back Hair Layer for longer hairstyles or hijab */}
        {cfg.hairStyle === 'wavy_shoulder' && (
          <path
            d="M27 38 C22 54, 24 72, 31 79 L69 79 C76 72, 78 54, 73 38 Z"
            fill={cfg.hairColor}
          />
        )}
        {cfg.hairStyle === 'sleek_bob' && (
          <path
            d="M28 36 C25 50, 27 62, 33 66 L67 66 C73 62, 75 50, 72 36 Z"
            fill={cfg.hairColor}
          />
        )}
        {cfg.hairStyle === 'hijab_drape' && (
          <path
            d="M26 37 C23 55, 25 78, 34 86 L66 86 C75 78, 77 55, 74 37 C72 20, 28 20, 26 37 Z"
            fill={cfg.hairColor}
          />
        )}
        {cfg.hairStyle === 'headscarf_tailored' && (
          <path
            d="M24 34 C22 52, 23 76, 30 88 L70 88 C77 76, 78 52, 76 34 C74 16, 26 16, 24 34 Z"
            fill={cfg.hairColor}
          />
        )}

        {/* Torso / Outfit */}
        <path
          d={`M${shoulderX} 98 L${shoulderX + 4} 71 C${shoulderX + 10} 63, ${100 - shoulderX - 10} 63, ${
            100 - shoulderX - 4
          } 71 L${100 - shoulderX} 98 Z`}
          fill={cfg.outfitPrimary}
        />

        {/* Outfit Tailoring Details */}
        {cfg.outfitStyle === 'executive_suit' && (
          <>
            <polygon points="41,66 50,86 59,66" fill={cfg.outfitSecondary} />
            <polygon points="47.5,69 52.5,69 51.5,91 48.5,91" fill={cfg.accentColor} />
          </>
        )}
        {cfg.outfitStyle === 'modern_blazer' && (
          <>
            <polygon points="42,66 50,84 58,66" fill={cfg.outfitSecondary} />
            <path d="M39 67 L47 85 L43 96" stroke={cfg.accentColor} strokeWidth="2.2" fill="none" />
            <path d="M61 67 L53 85 L57 96" stroke={cfg.accentColor} strokeWidth="2.2" fill="none" />
          </>
        )}
        {cfg.outfitStyle === 'smart_vest' && (
          <>
            <path d="M37 68 L50 85 L63 68" stroke={cfg.outfitSecondary} strokeWidth="5" fill="none" />
            <circle cx="50" cy="86" r="1.6" fill={cfg.accentColor} />
            <circle cx="50" cy="93" r="1.6" fill={cfg.accentColor} />
          </>
        )}
        {cfg.outfitStyle === 'formal_thobe' && (
          <>
            <rect x="46" y="63" width="8" height="28" rx="3" fill={cfg.outfitSecondary} opacity="0.25" />
            <line x1="50" y1="65" x2="50" y2="95" stroke={cfg.accentColor} strokeWidth="2.2" />
          </>
        )}
        {cfg.outfitStyle === 'tech_jacket' && (
          <>
            <path d="M36 69 L45 72 L45 98" stroke={cfg.accentColor} strokeWidth="2.2" fill="none" />
            <path d="M64 69 L55 72 L55 98" stroke={cfg.accentColor} strokeWidth="2.2" fill="none" />
            <rect x="44" y="65" width="12" height="5" rx="2" fill={cfg.outfitSecondary} />
          </>
        )}

        {/* Accessory: Corporate ID Lanyard */}
        {cfg.accessory === 'id_lanyard' && (
          <g>
            <path d="M40 66 L50 84 L60 66" stroke={cfg.accentColor} strokeWidth="2.4" fill="none" />
            <rect x="45.5" y="83" width="9" height="12" rx="1.5" fill="#F8FAFC" stroke={cfg.accentColor} strokeWidth="1" />
            <rect x="47.5" y="85.5" width="5" height="2" fill={cfg.accentColor} />
          </g>
        )}

        {/* Neck */}
        <rect x="44" y="54" width="12" height="13" rx="5" fill={cfg.skinTone} />
        <ellipse cx="50" cy="57" rx="6" ry="3" fill="#000000" opacity="0.14" />

        {/* Head */}
        <ellipse cx="50" cy="40" rx={headRx} ry="20.5" fill={cfg.skinTone} />

        {/* Ears */}
        {cfg.hairStyle !== 'hijab_drape' && cfg.hairStyle !== 'headscarf_tailored' && (
          <>
            <circle cx={50 - headRx} cy="41" r="3.4" fill={cfg.skinTone} />
            <circle cx={50 + headRx} cy="41" r="3.4" fill={cfg.skinTone} />
          </>
        )}

        {/* Eyes & Eyebrows */}
        <g>
          <path
            d={
              cfg.eyeStyle === 'focused'
                ? 'M38 34 L45 35.5 M55 35.5 L62 34'
                : 'M38 35 Q41.5 33 45 35 M55 35 Q58.5 33 62 35'
            }
            stroke="#1E1B24"
            strokeWidth="1.8"
            strokeLinecap="round"
            fill="none"
          />
          <ellipse cx="42" cy="40" rx="2.4" ry={cfg.eyeStyle === 'warm' ? 2.5 : 2.1} fill="#0F172A" />
          <ellipse cx="58" cy="40" rx="2.4" ry={cfg.eyeStyle === 'warm' ? 2.5 : 2.1} fill="#0F172A" />
          <circle cx="42.8" cy="39.3" r="0.8" fill="#FFFFFF" />
          <circle cx="58.8" cy="39.3" r="0.8" fill="#FFFFFF" />
        </g>

        {/* Subtle Nose & Mouth */}
        <path d="M50 41 L49 46 L51 46.5" stroke="#000000" strokeOpacity="0.2" strokeWidth="1.3" strokeLinecap="round" fill="none" />
        <path
          d={action === 'greeting' ? 'M44.5 50 Q50 54.5 55.5 50' : 'M45.5 50.5 Q50 53 54.5 50.5'}
          stroke="#7C2D12"
          strokeOpacity="0.7"
          strokeWidth="1.7"
          strokeLinecap="round"
          fill="none"
        />

        {/* Hair Front Builds */}
        {cfg.hairStyle === 'executive_part' && (
          <path
            d="M31 37 C30 22, 43 16, 54 17 C65 18, 70 25, 69 37 C67 28, 56 26, 46 27 C39 28, 34 32, 31 37 Z"
            fill={cfg.hairColor}
          />
        )}
        {cfg.hairStyle === 'cropped_fade' && (
          <path
            d="M31 34 C31 20, 42 16, 50 16 C58 16, 69 20, 69 34 C65 25, 58 23, 50 23 C42 23, 35 25, 31 34 Z"
            fill={cfg.hairColor}
          />
        )}
        {cfg.hairStyle === 'sleek_bob' && (
          <path
            d="M30 38 C29 20, 41 15, 50 15 C59 15, 71 20, 70 38 C64 27, 56 24, 50 25 C43 24, 36 27, 30 38 Z"
            fill={cfg.hairColor}
          />
        )}
        {cfg.hairStyle === 'wavy_shoulder' && (
          <path
            d="M30 39 C30 20, 41 15, 50 15 C59 15, 70 20, 70 39 C64 26, 56 24, 50 26 C44 24, 36 26, 30 39 Z"
            fill={cfg.hairColor}
          />
        )}
        {cfg.hairStyle === 'high_bun' && (
          <>
            <circle cx="50" cy="14" r="9" fill={cfg.hairColor} />
            <path
              d="M31 36 C31 21, 41 17, 50 17 C59 17, 69 21, 69 36 C63 26, 56 24, 50 24 C44 24, 37 26, 31 36 Z"
              fill={cfg.hairColor}
            />
          </>
        )}
        {cfg.hairStyle === 'hijab_drape' && (
          <path
            d="M27 42 C27 21, 39 15, 50 15 C61 15, 73 21, 73 42 C68 29, 60 24, 50 24 C40 24, 32 29, 27 42 Z"
            fill={cfg.hairColor}
          />
        )}
        {cfg.hairStyle === 'headscarf_tailored' && (
          <>
            <path
              d="M26 38 C27 19, 39 14, 50 14 C61 14, 73 19, 74 38 C67 27, 59 23, 50 23 C41 23, 33 27, 26 38 Z"
              fill={cfg.hairColor}
            />
            {/* Black Iqal */}
            <ellipse cx="50" cy="21" rx="18.5" ry="4" fill="none" stroke="#111827" strokeWidth="3.6" />
          </>
        )}

        {/* Face Accessories */}
        {cfg.accessory === 'glasses_rect' && (
          <g stroke="#CBD5E1" strokeWidth="1.6" fill="#38BDF8" fillOpacity="0.14">
            <rect x="35" y="36" width="12.5" height="8" rx="1.8" />
            <rect x="52.5" y="36" width="12.5" height="8" rx="1.8" />
            <line x1="47.5" y1="39.5" x2="52.5" y2="39.5" />
          </g>
        )}
        {cfg.accessory === 'glasses_round' && (
          <g stroke="#FBBF24" strokeWidth="1.5" fill="#38BDF8" fillOpacity="0.12">
            <circle cx="41.5" cy="40" r="5.5" />
            <circle cx="58.5" cy="40" r="5.5" />
            <line x1="47" y1="40" x2="53" y2="40" />
          </g>
        )}
        {cfg.accessory === 'ar_visor' && (
          <g>
            <rect
              x="33"
              y="35"
              width="34"
              height="9.5"
              rx="4"
              fill={cfg.accentColor}
              fillOpacity="0.38"
              stroke="#38BDF8"
              strokeWidth="1.5"
            />
            <line x1="37" y1="38.5" x2="46" y2="38.5" stroke="#BAE6FD" strokeWidth="1.2" />
          </g>
        )}
        {cfg.accessory === 'headset' && (
          <g>
            <path d="M29 40 C29 20, 71 20, 71 40" stroke="#94A3B8" strokeWidth="2.4" fill="none" />
            <rect x="27" y="36" width="5" height="10" rx="2.5" fill={cfg.accentColor} />
            <rect x="68" y="36" width="5" height="10" rx="2.5" fill={cfg.accentColor} />
            <path d="M30 44 L43 51" stroke="#CBD5E1" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        )}

        {/* Greeting Hand Badge */}
        {action === 'greeting' && (
          <g>
            <circle cx="84" cy="64" r="7" fill={cfg.skinTone} stroke="#0F172A" strokeWidth="1.5" />
          </g>
        )}
      </svg>

      {presence && (
        <span
          className="absolute bottom-0.5 end-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#060B18]"
          style={{ backgroundColor: presenceColor[presence] }}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
