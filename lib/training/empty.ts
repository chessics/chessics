export const NOTHING_TO_TRAIN_TITLE = 'Nothing to train yet.'
export const NOTHING_TO_TRAIN_HINT =
  'Analyse a batch of games, and the positions where you were ahead before a slide land here.'
export const NOTHING_TO_TRAIN = `${NOTHING_TO_TRAIN_TITLE} ${NOTHING_TO_TRAIN_HINT}`

export const NONE_IN_REPORT = 'No positions to train in this report.'
export const REPORT_LEARNED = 'You’ve learned every position in this report.'

export function nothingServed(openLoop: string): boolean {
  return openLoop === NOTHING_TO_TRAIN || openLoop === NONE_IN_REPORT || openLoop === REPORT_LEARNED
}
