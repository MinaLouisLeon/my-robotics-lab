// The Serial Monitor as separate lines (plan W12): each line printed by a board, with the sketch time it started at,
// so the panel can show "0.5s  Arduino Uno R3" over the line. Shared by the course runner and the robot runner.

export interface SerialLine {
  /** Unique, for React keys. */
  id: number;
  /** Sketch time (ms) when the line started. */
  t: number;
  board: string;
  text: string;
  /** Still being printed (no newline yet). */
  open: boolean;
}

const MAX_LINES = 400;

export class SerialLog {
  private lines: SerialLine[] = [];
  private next = 0;

  /** Text a board printed at sketch time t. */
  add(board: string, chunk: string, t: number) {
    const parts = chunk.replace(/\r/g, "").replace(/[^\n\x20-\x7e]/g, "·").split("\n");
    parts.forEach((part, i) => {
      const last = i === parts.length - 1;
      if (last && part === "") return; // the chunk ended with a newline
      const open = this.openOf(board);
      if (open) {
        open.text += part;
        open.open = last;
      } else this.lines.push({ id: this.next++, t, board, text: part, open: last });
    });
    // a newline right at the end closes the board's line
    if (chunk.endsWith("\n")) {
      const open = this.openOf(board);
      if (open) open.open = false;
    }
    if (this.lines.length > MAX_LINES) this.lines = this.lines.slice(-MAX_LINES);
  }

  private openOf(board: string): SerialLine | undefined {
    for (let i = this.lines.length - 1; i >= 0; i--) if (this.lines[i].board === board) return this.lines[i].open ? this.lines[i] : undefined;
    return undefined;
  }

  /** Forget one board's lines, or all. */
  clear(board?: string) {
    this.lines = board ? this.lines.filter((l) => l.board !== board) : [];
  }

  /** A copy for the panel (a new array and new line objects: React sees the change). */
  snapshot(): SerialLine[] {
    return this.lines.map((l) => ({ ...l }));
  }
}
