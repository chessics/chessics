export function reviewStanding(text: string): string {
  return text.replace(/\blosing\b/g, 'much worse').replace(/\bwinning\b/g, 'much better')
}
