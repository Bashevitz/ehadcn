#!/usr/bin/env node

import { Command } from 'commander';
import { init } from './commands/init.js';
import { add } from './commands/add.js';

const program = new Command();

program
  .name('ehadcn')
  .description('CLI to initialize and pull components from your local registry')
  .version('1.0.0');

program.addCommand(init);
program.addCommand(add);

program.parse();