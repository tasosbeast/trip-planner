/** The map is drawn with WebGL 2, which old computers and browsers without graphics acceleration do not have. */
export function canDrawMap(): boolean {
  try {
    const context = document.createElement('canvas').getContext('webgl2')
    // A browser allows only a few of these at a time.
    context?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!context
  } catch {
    return false
  }
}

export const CANNOT_DRAW = 'This browser can’t draw the map. Turn on graphics acceleration in its settings, or try another browser.'
