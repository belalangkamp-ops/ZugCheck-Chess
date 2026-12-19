export interface SampleGame {
  id: string;
  title: string;
  subtitle: string;
  pgn: string;
}

export const SAMPLE_GAMES: SampleGame[] = [
  {
    id: 'opera-game',
    title: 'Morphy – Opernpartie (1858)',
    subtitle: '17 Züge · Klassisches Damenopfer',
    pgn: `[Event "Paris Opera"]
[Site "Paris FRA"]
[Date "1858.??.??"]
[White "Paul Morphy"]
[Black "Duke of Brunswick / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
  },
  {
    id: 'italian-tactic',
    title: 'Italienisch – Taktikfehler',
    subtitle: '13 Züge · Kurze Schnellpartie',
    pgn: `[Event "Beispielpartie"]
[Site "Online"]
[Date "2026.05.12"]
[White "Lukas Weber"]
[Black "Jonas Klein"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+
7. Nc3 Nxe4 8. O-O Bxc3 9. d5 Bf6 10. Re1 Ne7 11. Rxe4 d6
12. Bg5 O-O 13. Bxf6 gxf6 1-0`,
  },
  {
    id: 'fools-turnaround',
    title: 'Sizilianisch – Patzer & Strafe',
    subtitle: '12 Züge · Drachen-Kurzpartie',
    pgn: `[Event "Vereinsturnier"]
[Site "Hamburg"]
[Date "2026.08.03"]
[White "Hannah Berg"]
[Black "Tom Richter"]
[Result "1-0"]

1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 g6 6. Be3 Bg7
7. f3 O-O 8. Qd2 Nc6 9. Bc4 Bd7 10. O-O-O Qa5 11. h4 Rfc8
12. Bb3 Ne5 1-0`,
  },
];
