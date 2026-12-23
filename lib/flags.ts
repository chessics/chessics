export const FLAGS = {
  maiaScoring: false,
  reviewVisibility: false,
  trainingHumanOrder: false,
  trainingPools: false,
  counterfactualReplay: false,
  progressPage: false,
  chapters: false,
  courseProgress: false,
  courseCheck: false,
  reviewMoveWhy: false,
  reviewTryFirst: false,
  reviewTheirReply: false,
  reviewSlideBoards: false,
  reviewRelatedGames: false,
  reviewEvalGraph: false,
  reviewRecorder: false,
  trainingMoveReplay: false,
  reasonGate: false,
  standaloneBlunderPositions: false,
  waitingPuzzles: true,
  linkedAccounts: false,
  autoImport: true,
  playerLookup: true,
  sharePositions: false,
  reportV2: false,
} as const

export function reasonGateEnabled(
  where: 'live' | 'fixture',
  env: Record<string, string | undefined> = process.env
): boolean {
  if (env.REASON_GATE === 'on') return true
  if (where === 'fixture') return env.NODE_ENV === 'development'
  return FLAGS.reasonGate
}

export function standaloneBlunderPositionsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (env.STANDALONE_BLUNDER_POSITIONS === 'on') return true
  return FLAGS.standaloneBlunderPositions
}

export function linkedAccountsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (env.LINKED_ACCOUNTS === 'on') return true
  return FLAGS.linkedAccounts
}

export function autoImportEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (env.AUTO_IMPORT === 'off') return false
  return FLAGS.autoImport
}

export function playerLookupEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (env.PLAYER_LOOKUP === 'off') return false
  return FLAGS.playerLookup
}

export function sharePositionsEnabled(
  where: 'live' | 'fixture',
  env: Record<string, string | undefined> = process.env
): boolean {
  if (where === 'fixture') return env.NODE_ENV === 'development'
  if (env.SHARE_POSITIONS === 'on') return true
  return FLAGS.sharePositions
}

export function trainingMoveReplayEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.TRAINING_MOVE_REPLAY === 'on' || FLAGS.trainingMoveReplay
}

export function reviewMoveWhyEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.REVIEW_MOVE_WHY === 'on' || FLAGS.reviewMoveWhy
}

export function reviewTryFirstEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.REVIEW_TRY_FIRST === 'on' || FLAGS.reviewTryFirst
}

export function reviewTheirReplyEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.REVIEW_THEIR_REPLY === 'on' || FLAGS.reviewTheirReply
}

export function reviewSlideBoardsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.REVIEW_SLIDE_BOARDS === 'on' || FLAGS.reviewSlideBoards
}

export function reviewEvalGraphEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.REVIEW_EVAL_GRAPH === 'on' || FLAGS.reviewEvalGraph
}

export function reviewRelatedGamesEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.REVIEW_RELATED_GAMES === 'on' || FLAGS.reviewRelatedGames
}

export function maiaScoringEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.MAIA_SCORING === 'on' || FLAGS.maiaScoring
}

export function reviewVisibilityEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.REVIEW_VISIBILITY === 'on' || FLAGS.reviewVisibility
}

export function trainingHumanOrderEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.TRAINING_HUMAN_ORDER === 'on' || FLAGS.trainingHumanOrder
}

export function trainingPoolsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.TRAINING_POOLS === 'on' || FLAGS.trainingPools
}

export function counterfactualReplayEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.COUNTERFACTUAL_REPLAY === 'on' || FLAGS.counterfactualReplay
}

export function reviewRecorderEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.REVIEW_RECORDER === 'on' || FLAGS.reviewRecorder
}

export function chaptersEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.CHAPTERS === 'on' || FLAGS.chapters
}

export function courseProgressEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return chaptersEnabled(env) && (env.COURSE_PROGRESS === 'on' || FLAGS.courseProgress)
}

export function courseCheckEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return chaptersEnabled(env) && (env.COURSE_CHECK === 'on' || FLAGS.courseCheck)
}

export function reportV2Enabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.REPORT_V2 === 'on' || FLAGS.reportV2
}
