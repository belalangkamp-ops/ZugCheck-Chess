export interface OpeningEntry {
  name: string;
  eco: string;
  /** Space-separated SAN moves from the starting position */
  moves: string;
}

/**
 * Compact built-in opening book covering the most famous opening lines.
 * Matching works by exact prefix of SAN moves from the initial position.
 */
export const OPENING_BOOK: OpeningEntry[] = [
  // Open Games (1. e4 e5)
  { eco: 'C50', name: 'Italienische Partie', moves: 'e4 e5 Nf3 Nc6 Bc4' },
  { eco: 'C53', name: 'Italienisch – Giuoco Piano', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5' },
  { eco: 'C54', name: 'Italienisch – Giuoco Piano (c3)', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3' },
  { eco: 'C54', name: 'Italienisch – Hauptvariante', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+' },
  { eco: 'C51', name: 'Evans-Gambit', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4' },
  { eco: 'C55', name: 'Zweispringerspiel im Nachzuge', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6' },
  { eco: 'C57', name: 'Italienisch – Fried-Liver-Angriff', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7' },
  { eco: 'C58', name: 'Zweispringerspiel – Polerio-Variante', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5' },
  { eco: 'C60', name: 'Spanische Partie (Ruy Lopez)', moves: 'e4 e5 Nf3 Nc6 Bb5' },
  { eco: 'C65', name: 'Spanisch – Berliner Verteidigung', moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6' },
  { eco: 'C67', name: 'Spanisch – Berliner Mauer', moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4' },
  { eco: 'C70', name: 'Spanisch – Morphy-Verteidigung', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4' },
  { eco: 'C68', name: 'Spanisch – Abtauschvariante', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6' },
  { eco: 'C78', name: 'Spanisch – Hauptvariante', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O' },
  { eco: 'C84', name: 'Spanisch – Geschlossene Verteidigung', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7' },
  { eco: 'C88', name: 'Spanisch – Marshall-Angriff', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5' },
  { eco: 'C89', name: 'Spanisch – Marshall-Gambit', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5 exd5 Nxd5 Nxe5' },
  { eco: 'C92', name: 'Spanisch – Zaitsev/Chigorin', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3' },
  { eco: 'C44', name: 'Schottische Partie', moves: 'e4 e5 Nf3 Nc6 d4' },
  { eco: 'C45', name: 'Schottisch – Hauptvariante', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4' },
  { eco: 'C45', name: 'Schottisch – Schmidt-Variante', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6' },
  { eco: 'C46', name: 'Dreispringerspiel', moves: 'e4 e5 Nf3 Nc6 Nc3' },
  { eco: 'C47', name: 'Vierspringerspiel', moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6' },
  { eco: 'C48', name: 'Spanisches Vierspringerspiel', moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5' },
  { eco: 'C42', name: 'Russische Verteidigung (Petrov)', moves: 'e4 e5 Nf3 Nf6' },
  { eco: 'C43', name: 'Russisch – Steinitz-Variante', moves: 'e4 e5 Nf3 Nf6 d4' },
  { eco: 'C41', name: 'Philidor-Verteidigung', moves: 'e4 e5 Nf3 d6' },
  { eco: 'C41', name: 'Philidor – Hanham-Variante', moves: 'e4 e5 Nf3 d6 d4 exd4 Nxd4 Nf6 Nc3' },
  { eco: 'C30', name: 'Königsgambit', moves: 'e4 e5 f4' },
  { eco: 'C33', name: 'Angenommenes Königsgambit', moves: 'e4 e5 f4 exf4' },
  { eco: 'C25', name: 'Wiener Partie', moves: 'e4 e5 Nc3' },
  { eco: 'C26', name: 'Wiener Partie – Falkbeer', moves: 'e4 e5 Nc3 Nf6' },
  { eco: 'C23', name: 'Läuferspiel', moves: 'e4 e5 Bc4' },
  { eco: 'C24', name: 'Läuferspiel – Berlin', moves: 'e4 e5 Bc4 Nf6' },
  { eco: 'C20', name: 'Schäfermatt-Versuch', moves: 'e4 e5 Qh5' },
  { eco: 'C20', name: 'Schäfermatt-Stellung', moves: 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#' },
  { eco: 'C21', name: 'Mittelgambit', moves: 'e4 e5 d4 exd4' },
  { eco: 'C22', name: 'Dänisches Gambit', moves: 'e4 e5 d4 exd4 c3' },

  // Semi-Open Games (1. e4 ...)
  { eco: 'B20', name: 'Sizilianische Verteidigung', moves: 'e4 c5' },
  { eco: 'B21', name: 'Sizilianisch – Smith-Morra-Gambit', moves: 'e4 c5 d4 cxd4 c3' },
  { eco: 'B22', name: 'Sizilianisch – Alapin-Variante', moves: 'e4 c5 c3' },
  { eco: 'B23', name: 'Geschlossener Sizilianer', moves: 'e4 c5 Nc3' },
  { eco: 'B30', name: 'Sizilianisch – Rossolimo', moves: 'e4 c5 Nf3 Nc6 Bb5' },
  { eco: 'B32', name: 'Sizilianisch – Open (Nc6)', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4' },
  { eco: 'B33', name: 'Sizilianisch – Sweschnikow', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5' },
  { eco: 'B34', name: 'Sizilianisch – Beschleunigter Drache', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6' },
  { eco: 'B40', name: 'Sizilianisch – Kan/Taimanow', moves: 'e4 c5 Nf3 e6 d4 cxd4 Nxd4' },
  { eco: 'B44', name: 'Sizilianisch – Taimanow-Variante', moves: 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6' },
  { eco: 'B50', name: 'Sizilianisch – Offen (d6)', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3' },
  { eco: 'B70', name: 'Sizilianisch – Drachenvariante', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6' },
  { eco: 'B76', name: 'Sizilianisch – Jugoslawischer Angriff', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6' },
  { eco: 'B80', name: 'Sizilianisch – Scheveningen', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6' },
  { eco: 'B90', name: 'Sizilianisch – Najdorf-Variante', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6' },
  { eco: 'B92', name: 'Sizilianisch – Najdorf (Be2)', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3' },
  { eco: 'B96', name: 'Sizilianisch – Najdorf (Bg5)', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4' },
  { eco: 'B97', name: 'Sizilianisch – Najdorf (Vergifteter Bauer)', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Qb6' },
  { eco: 'C00', name: 'Französische Verteidigung', moves: 'e4 e6' },
  { eco: 'C01', name: 'Französisch – Abtauschvariante', moves: 'e4 e6 d4 d5 exd5 exd5' },
  { eco: 'C02', name: 'Französisch – Vorstoßvariante', moves: 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3' },
  { eco: 'C03', name: 'Französisch – Tarrasch-Variante', moves: 'e4 e6 d4 d5 Nd2' },
  { eco: 'C11', name: 'Französisch – Klassische Variante', moves: 'e4 e6 d4 d5 Nc3 Nf6' },
  { eco: 'C15', name: 'Französisch – Winawer-Variante', moves: 'e4 e6 d4 d5 Nc3 Bb4' },
  { eco: 'C18', name: 'Französisch – Winawer Hauptvariante', moves: 'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3' },
  { eco: 'B10', name: 'Caro-Kann-Verteidigung', moves: 'e4 c6' },
  { eco: 'B12', name: 'Caro-Kann – Vorstoßvariante', moves: 'e4 c6 d4 d5 e5 Bf5' },
  { eco: 'B13', name: 'Caro-Kann – Abtauschvariante', moves: 'e4 c6 d4 d5 exd5 cxd5' },
  { eco: 'B14', name: 'Caro-Kann – Panow-Angriff', moves: 'e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3' },
  { eco: 'B18', name: 'Caro-Kann – Klassische Variante', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5' },
  { eco: 'B01', name: 'Skandinavische Verteidigung', moves: 'e4 d5' },
  { eco: 'B01', name: 'Skandinavisch – Hauptvariante', moves: 'e4 d5 exd5 Qxd5 Nc3 Qa5' },
  { eco: 'B01', name: 'Skandinavisch – Modern (Nf6)', moves: 'e4 d5 exd5 Nf6' },
  { eco: 'B02', name: 'Aljechin-Verteidigung', moves: 'e4 Nf6' },
  { eco: 'B06', name: 'Moderne Verteidigung', moves: 'e4 g6' },
  { eco: 'B07', name: 'Pirc-Verteidigung', moves: 'e4 d6 d4 Nf6 Nc3 g6' },

  // Closed Games (1. d4 d5)
  { eco: 'D00', name: 'Damenbauernspiel', moves: 'd4 d5' },
  { eco: 'D02', name: 'Londoner System', moves: 'd4 d5 Nf3 Nf6 Bf4' },
  { eco: 'D02', name: 'Londoner System (c5)', moves: 'd4 Nf6 Bf4 d5 e3 c5 c3 Nc6 Nd2' },
  { eco: 'D06', name: 'Damengambit', moves: 'd4 d5 c4' },
  { eco: 'D07', name: 'Damengambit – Tschigorin', moves: 'd4 d5 c4 Nc6' },
  { eco: 'D08', name: 'Damengambit – Albin-Gegengambit', moves: 'd4 d5 c4 e5' },
  { eco: 'D10', name: 'Slawische Verteidigung', moves: 'd4 d5 c4 c6' },
  { eco: 'D15', name: 'Slawisch – Hauptvariante', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4' },
  { eco: 'D20', name: 'Angenommenes Damengambit', moves: 'd4 d5 c4 dxc4' },
  { eco: 'D30', name: 'Abgelehntes Damengambit', moves: 'd4 d5 c4 e6' },
  { eco: 'D35', name: 'Damengambit – Abtauschvariante', moves: 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5' },
  { eco: 'D37', name: 'Damengambit – Hauptvariante', moves: 'd4 d5 c4 e6 Nc3 Nf6 Nf3 Be7' },
  { eco: 'D43', name: 'Halbslawische Verteidigung', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6' },
  { eco: 'D45', name: 'Halbslawisch – Hauptvariante', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7' },
  { eco: 'D52', name: 'Damengambit – Cambridge-Springs', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 e3 c6 Nf3 Qa5' },

  // Indian Defenses (1. d4 Nf6)
  { eco: 'A45', name: 'Indische Verteidigung', moves: 'd4 Nf6' },
  { eco: 'A52', name: 'Budapester Gambit', moves: 'd4 Nf6 c4 e5' },
  { eco: 'A57', name: 'Benko-Gambit', moves: 'd4 Nf6 c4 c5 d5 b5' },
  { eco: 'A60', name: 'Moderne Benoni-Verteidigung', moves: 'd4 Nf6 c4 c5 d5 e6' },
  { eco: 'A80', name: 'Holländische Verteidigung', moves: 'd4 f5' },
  { eco: 'E00', name: 'Katalanische Eröffnung', moves: 'd4 Nf6 c4 e6 g3 d5 Bg2' },
  { eco: 'E12', name: 'Damenindische Verteidigung', moves: 'd4 Nf6 c4 e6 Nf3 b6' },
  { eco: 'E15', name: 'Damenindisch – Hauptvariante', moves: 'd4 Nf6 c4 e6 Nf3 b6 g3 Ba6' },
  { eco: 'E20', name: 'Nimzo-Indische Verteidigung', moves: 'd4 Nf6 c4 e6 Nc3 Bb4' },
  { eco: 'E32', name: 'Nimzo-Indisch – Klassische Variante', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 Qc2' },
  { eco: 'E40', name: 'Nimzo-Indisch – Rubinstein-Variante', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5' },
  { eco: 'E60', name: 'Königsindische Verteidigung', moves: 'd4 Nf6 c4 g6' },
  { eco: 'E70', name: 'Königsindisch – Klassisch', moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6' },
  { eco: 'E80', name: 'Königsindisch – Sämisch-Variante', moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3' },
  { eco: 'E92', name: 'Königsindisch – Hauptvariante', moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5' },
  { eco: 'D80', name: 'Grünfeld-Indische Verteidigung', moves: 'd4 Nf6 c4 g6 Nc3 d5' },
  { eco: 'D85', name: 'Grünfeld – Abtauschvariante', moves: 'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7' },

  // Flank Openings
  { eco: 'A10', name: 'Englische Eröffnung', moves: 'c4' },
  { eco: 'A15', name: 'Englisch – Anglo-Indisch', moves: 'c4 Nf6' },
  { eco: 'A20', name: 'Englisch – Umgekehrter Sizilianer', moves: 'c4 e5' },
  { eco: 'A22', name: 'Englisch – Zwei Springer', moves: 'c4 e5 Nc3 Nf6' },
  { eco: 'A30', name: 'Englisch – Symmetrische Variante', moves: 'c4 c5' },
  { eco: 'A04', name: 'Réti-Eröffnung', moves: 'Nf3' },
  { eco: 'A05', name: 'Réti – Hauptvariante', moves: 'Nf3 d5 c4' },
  { eco: 'A06', name: 'Zukertort-Eröffnung', moves: 'Nf3 d5' },
  { eco: 'A01', name: 'Nimzo-Larsen-Angriff', moves: 'b3' },
  { eco: 'A02', name: 'Birds Eröffnung', moves: 'f4' },
  { eco: 'A00', name: 'Ungarische Eröffnung (g3)', moves: 'g3' },
];

// Build prefix lookup map once at module load for O(1) per-move matching.
const BOOK_PREFIXES = new Map<string, { name: string; eco: string }>();

for (const entry of OPENING_BOOK) {
  const tokens = entry.moves.trim().split(/\s+/);
  for (let i = 1; i <= tokens.length; i++) {
    const key = tokens.slice(0, i).join(' ');
    // Prefer more specific (longer) entry when a position exactly matches an entry
    if (i === tokens.length || !BOOK_PREFIXES.has(key)) {
      BOOK_PREFIXES.set(key, { name: entry.name, eco: entry.eco });
    }
  }
}

export interface BookMatch {
  inBook: boolean;
  name?: string;
  eco?: string;
}

/**
 * Checks whether the SAN move history starting from move 1 matches our built-in
 * opening book.
 */
export function lookupOpeningBook(sanMovesFromStart: string[]): BookMatch {
  if (sanMovesFromStart.length === 0) {
    return { inBook: false };
  }
  const key = sanMovesFromStart.join(' ');
  const exact = BOOK_PREFIXES.get(key);
  if (exact) {
    return { inBook: true, name: exact.name, eco: exact.eco };
  }
  return { inBook: false };
}

/**
 * Finds the deepest named opening along the entire game.
 */
export function detectGameOpening(sanMovesFromStart: string[]): string | undefined {
  let latest: string | undefined;
  for (let i = 1; i <= sanMovesFromStart.length; i++) {
    const key = sanMovesFromStart.slice(0, i).join(' ');
    const match = BOOK_PREFIXES.get(key);
    if (match) {
      latest = `${match.eco} · ${match.name}`;
    } else {
      break;
    }
  }
  return latest;
}
