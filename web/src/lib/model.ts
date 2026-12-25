// Runs the trained model in the browser. It repeats what scikit-learn does when it makes a
// prediction: split into word pieces, weigh them, and add up a score for each allergen.

export interface ModelFile {
  allergens: string[];
  threshold: number;
  scale: number[];
  bias: number[];
  pieces: string[];
  idf: number[];
  weights: string;
}

/** Pieces of 3 to 5 letters inside each word, with a space on both sides of the word. */
export function wordPieces(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const word of text.toLowerCase().split(/\s+/).filter(Boolean)) {
    const letters = [...` ${word} `];
    for (let size = 3; size <= 5; size += 1) {
      for (let at = 0; at === 0 || at + size <= letters.length; at += 1) {
        const piece = letters.slice(at, at + size).join("");
        counts.set(piece, (counts.get(piece) ?? 0) + 1);
      }
      // A word no longer than the piece has given all it can.
      if (letters.length <= size) break;
    }
  }
  return counts;
}

export function makeModel(file: ModelFile): (text: string) => Record<string, number> {
  const position = new Map(file.pieces.map((piece, i) => [piece, i]));
  const bytes = Uint8Array.from(atob(file.weights), (c) => c.charCodeAt(0));
  const weights = new Int16Array(bytes.buffer);
  const width = file.allergens.length;

  return (text) => {
    const present: [number, number][] = [];
    let length = 0;
    for (const [piece, count] of wordPieces(text)) {
      const at = position.get(piece);
      if (at === undefined) continue;
      const value = (1 + Math.log(count)) * file.idf[at]!;
      present.push([at, value]);
      length += value * value;
    }
    const norm = Math.sqrt(length) || 1;
    return Object.fromEntries(
      file.allergens.map((allergen, column) => {
        let score = file.bias[column]!;
        for (const [at, value] of present) {
          score += (value / norm) * weights[at * width + column]! * file.scale[column]!;
        }
        return [allergen, 1 / (1 + Math.exp(-score))];
      }),
    );
  };
}
