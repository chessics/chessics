import type { PathBoard } from '@/lib/course/path-boards'

const none = { result: null, opponent: null, playedAt: null } as const

export const EXAMPLES: Readonly<Record<string, PathBoard>> = {
  'a-piece-you-just-moved': {
    ...none,
    gameId: 'example-1',
    ply: 8,
    moveNumber: '4...',
    color: 'black',
    lastMove: { fen: 'r1bqkbnr/ppp2ppp/2np4/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4', from: 'h2', to: 'h3', san: 'h3' },
    fen: 'r1bqkbnr/ppp2ppp/2np4/4p3/2B1P3/5N1P/PPPP1PP1/RNBQK2R b KQkq - 0 4',
    san: 'Bg4',
    from: 'c8',
    to: 'g4',
    after: 'r2qkbnr/ppp2ppp/2np4/4p3/2B1P1b1/5N1P/PPPP1PP1/RNBQK2R w KQkq - 1 5',
    threat: { from: 'h3', to: 'g4', san: 'hxg4', takes: 'bishop', sentence: 'They can take your bishop on g4 with hxg4 and win it for nothing.' },
  },
  'what-their-last-move-attacks': {
    ...none,
    gameId: 'example-2',
    ply: 7,
    moveNumber: '4.',
    color: 'white',
    lastMove: { fen: 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3', from: 'a7', to: 'a6', san: 'a6' },
    fen: 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4',
    san: 'O-O',
    from: 'e1',
    to: 'g1',
    after: 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQ1RK1 b kq - 1 4',
    threat: { from: 'a6', to: 'b5', san: 'axb5', takes: 'bishop', sentence: 'They can take your bishop on b5 with axb5.' },
  },
  'mate-threats': {
    ...none,
    gameId: 'example-3',
    ply: 6,
    moveNumber: '3...',
    color: 'black',
    lastMove: { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3', from: 'd1', to: 'h5', san: 'Qh5' },
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3',
    san: 'Nf6',
    from: 'g8',
    to: 'f6',
    after: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    threat: { from: 'h5', to: 'f7', san: 'Qxf7#', takes: 'mate', sentence: 'They can mate you with Qxf7#.' },
  },
}
