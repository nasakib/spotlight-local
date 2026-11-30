export type ProfileThemePreset = 'mint-breeze' | 'peach-blossom' | 'lavender-blush' | 'neon-purple' | 'spotlight' | 'midnight-violet';
export type ProfileThemeContrast = 'auto' | 'high';
export type ProfilePostSurface = 'glass' | 'solid' | 'outlined';
export type ProfileAvatarStyle = 'ring' | 'soft-square' | 'halo';
export type ProfileThemePattern = 'none' | 'diagonal' | 'lattice' | 'rays';

export const PROFILE_THEME_PRESET_VALUES = ['mint-breeze', 'peach-blossom', 'lavender-blush', 'neon-purple', 'spotlight', 'midnight-violet'] as const;
export const PROFILE_THEME_CONTRAST_VALUES = ['auto', 'high'] as const;
export const PROFILE_POST_SURFACE_VALUES = ['glass', 'solid', 'outlined'] as const;
export const PROFILE_AVATAR_STYLE_VALUES = ['ring', 'soft-square', 'halo'] as const;
export const PROFILE_THEME_PATTERN_VALUES = ['none', 'diagonal', 'lattice', 'rays'] as const;

export type DayPeriod = 'dawn' | 'day' | 'dusk' | 'night';

export interface ProfileThemeSettings {
  preset: ProfileThemePreset;
  contrast: ProfileThemeContrast;
  postSurface: ProfilePostSurface;
  avatarStyle: ProfileAvatarStyle;
  pattern: ProfileThemePattern;
  cardColor: string;
  accentColor: string;
  fontColor: string;
}

export interface ThemePalette {
  shellGradient: string;
  panelGradient: string;
  cardGradient: string;
  sponsoredCardGradient: string;
  bannerGradient: string;
  borderColor: string;
  laneColor: string;
  laneSoftColor: string;
  endpointBg: string;
  endpointText: string;
  endpointBorder: string;
  mutedText: string;
  strongText: string;
  avatarRing: string;
}

export const DEFAULT_PROFILE_THEME: ProfileThemeSettings = {
  preset: 'mint-breeze',
  contrast: 'auto',
  postSurface: 'glass',
  avatarStyle: 'ring',
  pattern: 'none',
  cardColor: '',
  accentColor: '',
  fontColor: '',
};

export const PROFILE_THEME_PRESETS: Array<{
  value: ProfileThemePreset;
  label: string;
  primaryHex: string;
  accentHex: string;
}> = [
  {
    value: 'mint-breeze',
    label: 'Mint Breeze',
    primaryHex: '#a7f3d0', // pastel mint
    accentHex: '#d9f99d', // soft yellow/green
  },
  {
    value: 'peach-blossom',
    label: 'Peach Blossom',
    primaryHex: '#fecaca', // pastel red/peach
    accentHex: '#fde047', // soft yellow
  },
  {
    value: 'lavender-blush',
    label: 'Lavender Blush',
    primaryHex: '#e9d5ff', // pastel purple
    accentHex: '#fbcfe8', // soft pink
  },
  {
    value: 'neon-purple',
    label: 'Neon Purple',
    primaryHex: '#c026d3', // vibrant fuchsia
    accentHex: '#3b82f6', // electric blue
  },
  {
    value: 'spotlight',
    label: 'Spotlight Local',
    primaryHex: '#FF7A45', // Spotlight Local orange
    accentHex: '#7C3AED', // deep purple
  },
  {
    value: 'midnight-violet',
    label: 'Midnight Violet',
    primaryHex: '#4c1d95', // deep rich purple
    accentHex: '#9333ea', // medium purple
  },
];

function hexToRgba(hex: string, alpha: number): string {
  const normalized = hex.replace('#', '');
  const safe = normalized.length === 3
    ? normalized.split('').map((char) => `${char}${char}`).join('')
    : normalized;

  if (safe.length !== 6) {
    return `rgba(124,58,237,${alpha})`;
  }

  const intValue = Number.parseInt(safe, 16);
  const r = (intValue >> 16) & 255;
  const g = (intValue >> 8) & 255;
  const b = intValue & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function normalizeHexColor(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return '';
  }

  const normalized = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(normalized) ? normalized.toLowerCase() : '';
}

function getPatternOverlay(pattern: ProfileThemePattern, primaryHex: string, accentHex: string): string {
  if (pattern === 'diagonal') {
    return `repeating-linear-gradient(135deg, ${hexToRgba(accentHex, 0.14)} 0 12px, transparent 12px 28px)`;
  }

  if (pattern === 'lattice') {
    return [
      `repeating-linear-gradient(0deg, ${hexToRgba(primaryHex, 0.1)} 0 2px, transparent 2px 24px)`,
      `repeating-linear-gradient(90deg, ${hexToRgba(accentHex, 0.1)} 0 2px, transparent 2px 24px)`,
    ].join(', ');
  }

  if (pattern === 'rays') {
    return `repeating-linear-gradient(115deg, ${hexToRgba(accentHex, 0.12)} 0 14px, ${hexToRgba(primaryHex, 0.05)} 14px 28px, transparent 28px 42px)`;
  }

  return '';
}

export function getDayPeriod(date: Date = new Date()): DayPeriod {
  const hour = date.getHours();
  if (hour >= 5 && hour < 10) return 'dawn';
  if (hour >= 10 && hour < 17) return 'day';
  if (hour >= 17 && hour < 21) return 'dusk';
  return 'night';
}

export function normalizeProfileTheme(theme?: Partial<ProfileThemeSettings> | null): ProfileThemeSettings {
  if (!theme || typeof theme !== 'object') {
    return DEFAULT_PROFILE_THEME;
  }

  const preset = PROFILE_THEME_PRESET_VALUES.includes(theme.preset as ProfileThemePreset)
    ? (theme.preset as ProfileThemePreset)
    : DEFAULT_PROFILE_THEME.preset;

  const contrast = PROFILE_THEME_CONTRAST_VALUES.includes(theme.contrast as ProfileThemeContrast)
    ? (theme.contrast as ProfileThemeContrast)
    : DEFAULT_PROFILE_THEME.contrast;

  const postSurface = PROFILE_POST_SURFACE_VALUES.includes(theme.postSurface as ProfilePostSurface)
    ? (theme.postSurface as ProfilePostSurface)
    : DEFAULT_PROFILE_THEME.postSurface;

  const avatarStyle = PROFILE_AVATAR_STYLE_VALUES.includes(theme.avatarStyle as ProfileAvatarStyle)
    ? (theme.avatarStyle as ProfileAvatarStyle)
    : DEFAULT_PROFILE_THEME.avatarStyle;
  const pattern = PROFILE_THEME_PATTERN_VALUES.includes(theme.pattern as ProfileThemePattern)
    ? (theme.pattern as ProfileThemePattern)
    : DEFAULT_PROFILE_THEME.pattern;
  const cardColor = normalizeHexColor(theme.cardColor);
  const accentColor = normalizeHexColor(theme.accentColor);
  const fontColor = normalizeHexColor(theme.fontColor);

  return {
    preset,
    contrast,
    postSurface,
    avatarStyle,
    pattern,
    cardColor,
    accentColor,
    fontColor,
  };
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function getThemePalette(theme: ProfileThemeSettings, _period?: DayPeriod): ThemePalette {
  const preset = PROFILE_THEME_PRESETS.find((candidate) => candidate.value === theme.preset) || PROFILE_THEME_PRESETS[0];
  const primaryHex = theme.cardColor || preset.primaryHex;
  const accentHex = theme.accentColor || preset.accentHex;
  const fontHex = theme.fontColor;

  const patternOverlay = getPatternOverlay(theme.pattern, primaryHex, accentHex);
  const shellGradient = [
    `radial-gradient(130% 130% at 0% 0%, ${hexToRgba(primaryHex, 0.4)} 0%, transparent 54%)`,
    `radial-gradient(120% 120% at 100% 8%, ${hexToRgba(accentHex, 0.4)} 0%, transparent 60%)`,
    patternOverlay,
    `linear-gradient(to bottom right, #faf9f6, #fdfcfb)`
  ].filter(Boolean).join(', ');

  const panelGradient = [
    patternOverlay,
    `linear-gradient(140deg, ${hexToRgba(primaryHex, 0.2)} 0%, ${hexToRgba(accentHex, 0.1)} 40%, rgba(255, 255, 255, 0.7) 100%)`,
  ].filter(Boolean).join(', ');
  
  const cardGradient = [
    patternOverlay,
    `linear-gradient(145deg, ${hexToRgba(primaryHex, 0.1)} 0%, rgba(255, 255, 255, 0.85) 35%, rgba(255, 255, 255, 0.95) 100%)`,
  ].filter(Boolean).join(', ');
  
  const sponsoredCardGradient = [
    patternOverlay,
    `linear-gradient(145deg, ${hexToRgba(primaryHex, 0.15)} 0%, ${hexToRgba(accentHex, 0.15)} 46%, rgba(250, 249, 246, 0.9) 100%)`,
  ].filter(Boolean).join(', ');
  
  const bannerGradient = [
    patternOverlay,
    `linear-gradient(130deg, ${hexToRgba(primaryHex, 0.6)} 0%, ${hexToRgba(accentHex, 0.4)} 56%, rgba(250, 249, 246, 0.8) 100%)`,
  ].filter(Boolean).join(', ');

  const highContrast = theme.contrast === 'high';

  let defaultMutedText = highContrast ? '#111827' : '#4b5563';
  let defaultStrongText = highContrast ? '#000000' : '#111827';

  if (!fontHex) {
    defaultMutedText = highContrast ? '#111827' : '#4b5563';
    defaultStrongText = highContrast ? '#000000' : '#111827';
  }

  return {
    shellGradient,
    panelGradient,
    cardGradient,
    sponsoredCardGradient,
    bannerGradient,
    borderColor: highContrast ? hexToRgba('#d1d5db', 0.8) : hexToRgba(primaryHex, 0.6),
    laneColor: hexToRgba(primaryHex, 0.1),
    laneSoftColor: hexToRgba(accentHex, 0.1),
    endpointBg: hexToRgba(primaryHex, 0.5),
    endpointText: fontHex || defaultStrongText,
    endpointBorder: hexToRgba(accentHex, 0.6),
    mutedText: fontHex ? hexToRgba(fontHex, 0.78) : defaultMutedText,
    strongText: fontHex || defaultStrongText,
    avatarRing: highContrast ? hexToRgba('#111827', 0.2) : hexToRgba(primaryHex, 0.5),
  };
}

export function getAvatarStyleClasses(avatarStyle: ProfileAvatarStyle): string {
  if (avatarStyle === 'soft-square') {
    return 'rounded-2xl';
  }

  if (avatarStyle === 'halo') {
    return 'rounded-full shadow-[0_0_20px_rgba(167,139,250,0.55)]';
  }

  return 'rounded-full';
}

export function getPostSurfaceClasses(postSurface: ProfilePostSurface): string {
  if (postSurface === 'solid') {
    return ' ';
  }

  if (postSurface === 'outlined') {
    return 'bg-transparent ';
  }

  return ' ';
}

