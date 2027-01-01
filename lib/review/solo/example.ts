import type { SoloGame } from './games'

const PGN = `[Event "Man vs Machine"]
[Site "Bonn"]
[Date "2006.11.27"]
[White "Deep Fritz"]
[Black "Vladimir Kramnik"]
[Result "1-0"]

1. d4 d5 2. c4 dxc4 3. e4 b5 4. a4 c6 5. Nc3 b4 6. Na2 Nf6 7. e5 Nd5 8. Bxc4 e6 9. Nf3 a5 10. Bg5 Qb6 11. Nc1 Ba6 12. Qe2 h6 13. Be3 Bxc4 14. Qxc4 Nd7 15. Nb3 Be7 16. Rc1 O-O 17. O-O Rfc8 18. Qe2 c5 19. Nfd2 Qc6 20. Qh5 Qxa4 21. Nxc5 Nxc5 22. dxc5 Nxe3 23. fxe3 Bxc5 24. Qxf7+ Kh8 25. Qf3 Rf8 26. Qe4 Qd7 27. Nb3 Bb6 28. Rfd1 Qf7 29. Rf1 Qa7 30. Rxf8+ Rxf8 31. Nd4 a4 32. Nxe6 Bxe3+ 33. Kh1 Bxc1 34. Nxf8 Qe3 35. Qh7# 1-0`

export const EXAMPLE: SoloGame = {
  site: null, id: null, pgn: PGN, color: 'black', player: null, opponent: 'Deep Fritz', result: 'loss', playedAt: '2006-11-27T12:00:00Z',
  timeControl: null, rating: null, opponentRating: null, opening: 'Kramnik had Black, Bonn 2006',
}

export const EXAMPLE_BOARD = { fen: '5N1k/6p1/7p/4P3/pp2Q3/4q3/1P4PP/2b4K w - - 1 35', last: ['a7', 'e3'] as [string, string] }
