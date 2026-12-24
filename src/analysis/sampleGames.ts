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
    subtitle: '13 Züge · 10+0 mit Uhr',
    pgn: `[Event "Schnellschach-Match"]
[Site "Online"]
[Date "2026.05.12"]
[White "Lukas Weber"]
[Black "Jonas Klein"]
[TimeControl "600+0"]
[Result "1-0"]

1. e4 {[%clk 0:09:58]} e5 {[%clk 0:09:57]} 2. Nf3 {[%clk 0:09:54]} Nc6 {[%clk 0:09:53]}
3. Bc4 {[%clk 0:09:49]} Bc5 {[%clk 0:09:47]} 4. c3 {[%clk 0:09:42]} Nf6 {[%clk 0:09:40]}
5. d4 {[%clk 0:09:34]} exd4 {[%clk 0:09:31]} 6. cxd4 {[%clk 0:09:29]} Bb4+ {[%clk 0:09:25]}
7. Nc3 {[%clk 0:09:16]} Nxe4 {[%clk 0:09:11]} 8. O-O {[%clk 0:08:52]} Bxc3 {[%clk 0:08:45]}
9. d5 {[%clk 0:08:28]} Bf6 {[%clk 0:08:21]} 10. Re1 {[%clk 0:08:11]} Ne7 {[%clk 0:08:03]}
11. Rxe4 {[%clk 0:07:56]} d6 {[%clk 0:07:45]} 12. Bg5 {[%clk 0:07:32]} O-O {[%clk 0:07:19]}
13. Bxf6 {[%clk 0:07:10]} gxf6 {[%clk 0:07:04]} 1-0`,
  },
  {
    id: 'fools-turnaround',
    title: 'Sizilianisch – Patzer & Strafe',
    subtitle: '12 Züge · 10+0 mit Uhr',
    pgn: `[Event "Vereinsturnier"]
[Site "Hamburg"]
[Date "2026.08.03"]
[White "Hannah Berg"]
[Black "Tom Richter"]
[TimeControl "600+0"]
[Result "1-0"]

1. e4 {[%clk 0:09:58]} c5 {[%clk 0:09:57]} 2. Nf3 {[%clk 0:09:55]} d6 {[%clk 0:09:53]}
3. d4 {[%clk 0:09:50]} cxd4 {[%clk 0:09:48]} 4. Nxd4 {[%clk 0:09:45]} Nf6 {[%clk 0:09:41]}
5. Nc3 {[%clk 0:09:37]} g6 {[%clk 0:09:30]} 6. Be3 {[%clk 0:09:20]} Bg7 {[%clk 0:09:18]}
7. f3 {[%clk 0:09:04]} O-O {[%clk 0:09:08]} 8. Qd2 {[%clk 0:08:52]} Nc6 {[%clk 0:08:48]}
9. Bc4 {[%clk 0:08:31]} Bd7 {[%clk 0:08:26]} 10. O-O-O {[%clk 0:08:09]} Qa5 {[%clk 0:07:51]}
11. h4 {[%clk 0:07:38]} Rfc8 {[%clk 0:07:22]} 12. Bb3 {[%clk 0:07:10]} Ne5 {[%clk 0:06:48]} 1-0`,
  },
];
