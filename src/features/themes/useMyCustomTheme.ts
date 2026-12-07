import { useAuth } from '../../hooks/auth/useAuth';
import { SWIRL_FOLLOWS, useCustomTheme, type CustomTheme } from './customTheme';
import { CUSTOM_THEME, useTheme } from './themeSettings';

/** The signed-in Member's Custom theme, or null (guests can't have one). */
export function useMyCustomTheme(): CustomTheme | null {
  const { user, isMember } = useAuth();
  const custom = useCustomTheme(user?.id ?? 'local');
  return isMember ? custom : null;
}

/** The swirl's four band colors (swirl.ts: empty space, light, dark, highlight). */
export type SwirlBandColors = [string, string, string, string];

/**
 * The swirl's band colors while the Custom theme is in use, or null to read the
 * theme's design tokens as usual. A swirl color left unset follows its theme color.
 */
export function useCustomSwirlColors(): SwirlBandColors | null {
  const theme = useTheme();
  const custom = useMyCustomTheme();
  if (theme !== CUSTOM_THEME || !custom) return null;
  const { colors, swirl } = custom;
  return [
    colors.screen,
    swirl.swirlLight ?? colors[SWIRL_FOLLOWS.swirlLight],
    swirl.swirlDark ?? colors[SWIRL_FOLLOWS.swirlDark],
    swirl.highlight ?? colors[SWIRL_FOLLOWS.highlight],
  ];
}
