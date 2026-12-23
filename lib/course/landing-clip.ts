export interface VerifiedClip {
  videoId: string
  start: number
  end: number
  who: string
  title: string
  listen: string
  checked: string
}

export const DEV_CLIP: VerifiedClip | null = {
  videoId: 'Ao9iOeK_jvU',
  start: 437,
  end: 460,
  who: 'IM John Bartholomew',
  title: 'Chess Fundamentals #1: Undefended Pieces',
  listen: 'The attacked bishop goes to h2, not g3, where it could be taken.',
  checked: 'Checked against the captions, not by ear.',
}
