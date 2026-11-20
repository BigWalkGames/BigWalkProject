import { useEffect } from 'react'
import { BACKGROUND_PARTS } from './backgroundColors'
import { useMyBackgroundColors } from './useMyBackgroundColors'

/**
 * Puts the player's background colors on the page root as --bg-* variables
 * (the page color reads --bg-base; the swirl reads the store directly).
 * Unset parts are removed, so the design colors show. Renders nothing; mount
 * once inside the auth provider, like KeySkinApplier.
 */
export function BackgroundApplier() {
  const colors = useMyBackgroundColors()

  useEffect(() => {
    const root = document.documentElement.style
    for (const { id, cssVar } of BACKGROUND_PARTS) {
      const color = colors[id]
      if (color) root.setProperty(cssVar, color)
      else root.removeProperty(cssVar)
    }
  }, [colors])

  // Signed out: back to the default background on the login screen.
  useEffect(
    () => () => {
      const root = document.documentElement.style
      for (const { cssVar } of BACKGROUND_PARTS) root.removeProperty(cssVar)
    },
    [],
  )

  return null
}
