/** A short, append-only demo log that keeps only the newest lines. */
export interface LogLine {
  readonly id: number;
  readonly text: string;
}

export interface Log {
  readonly next: number;
  readonly lines: ReadonlyArray<LogLine>;
}

export const LOG_LIMIT = 3;

export function appendLog(log: Log, ...texts: ReadonlyArray<string>): Log {
  const added = texts.map((text, index) => ({ id: log.next + index, text }));
  return {
    next: log.next + texts.length,
    lines: [...log.lines, ...added].slice(-LOG_LIMIT),
  };
}

export function createLog(...texts: ReadonlyArray<string>): Log {
  return appendLog({ next: 0, lines: [] }, ...texts);
}
