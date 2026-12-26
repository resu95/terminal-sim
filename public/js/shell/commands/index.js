// Every command of the simulation by name.

import { fileCommands } from './files.js';
import { textCommands } from './text.js';
import { sysCommands } from './sys.js';
import { git } from './git.js';

export const COMMANDS = Object.assign(Object.create(null), fileCommands, textCommands, sysCommands, { git });
