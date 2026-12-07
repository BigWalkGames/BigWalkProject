import { useEffect } from 'react';
import { setCustomThemeColors } from './themeSettings';
import { useMyCustomTheme } from './useMyCustomTheme';

/**
 * Hands the signed-in Member's Custom theme colors to the theme store, which puts
 * them on the page when Custom is the theme. Guests and signed-out players get
 * none, so they see the default theme. Renders nothing; mount once inside the
 * auth provider, like KeySkinApplier.
 */
export function CustomThemeApplier() {
  const custom = useMyCustomTheme();

  useEffect(() => {
    setCustomThemeColors(custom ? custom.colors : null);
  }, [custom]);

  useEffect(() => () => setCustomThemeColors(null), []);

  return null;
}
