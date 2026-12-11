import { exposeGlobals } from '@userscripts/lib/expose';
import { findProperty } from './find-property';
import { findCustomWindowEntries, findCustomWindowProps } from './window-props';

exposeGlobals({
  findProperty,
  findCustomWindowProps,
  findCustomWindowEntries,
  // Names (and the optional window argument) from the original `legacy/generic-utils.userscript.js`.
  getCustomWindowProperties: (target?: Window): string[] =>
    findCustomWindowProps(target ? { target } : {}),
  findWindowProps: (target?: Window): Record<string, unknown> =>
    findCustomWindowEntries(target ? { target } : {}),
});
