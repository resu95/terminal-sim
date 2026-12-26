// Signals and errors shared by the shell and its commands.

export class Interrupt extends Error {}

export class ExitSignal extends Error {
  constructor(code) {
    super('exit');
    this.code = code;
  }
}

export class LoopSignal extends Error {
  constructor(kind) {
    super(kind);
    this.kind = kind;
  }
}

export class CmdError extends Error {
  constructor(message, code = 1) {
    super(message);
    this.code = code;
  }
}

export function dim(s) {
  return `\x1b[2m${s}\x1b[0m`;
}
