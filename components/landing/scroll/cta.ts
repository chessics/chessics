export const CTA_EVENT = 'chessics:cta'

export function focusCta() {
  window.dispatchEvent(new CustomEvent(CTA_EVENT))
}
