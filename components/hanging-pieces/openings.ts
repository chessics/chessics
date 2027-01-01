export interface Line { title: string; says: string;  moves: string;  from: number;  trade: number }
export const LINES: ReadonlyArray<Line> = [
  { title: 'Nothing protects it', moves: 'e4 e5 Nf3 Nc6 Bc4 d6 h3 Bg4 hxg4', from: 7, trade: 8,
    says: 'Black puts a bishop on g4, a pawn takes it, and nothing takes back.' },
  { title: 'Protected, and still lost', moves: 'e4 Nf6 e5 d6 exf6 exf6', from: 3, trade: 4,
    says: 'Two pawns protect the knight, but Black still loses a knight for a pawn.' },
  { title: 'It looks free, and is not', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5 Nxd5 Bxd8 Bb4+ Qd2 Bxd2+ Kxd2 Kxd8', from: 10, trade: 10,
    says: 'Taking the pawn on d5 costs White a knight, because the check on b4 wins Black’s queen back.' },
]
