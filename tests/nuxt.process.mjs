import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

/** Own one process group; cleanup also catches descendants after the leader exits. */
export function ownedProcess(command, args, options = {}) {
  const child = spawn(command, args, { ...options, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '', stderr = '', error;
  child.stdout.on('data', chunk => { stdout = (stdout + chunk).slice(-2 * 1024 * 1024); });
  child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-2 * 1024 * 1024); });
  child.once('error', value => { error = value; });
  const closed = new Promise(resolve => child.once('close', resolve));
  function signal(value) {
    if (!child.pid) return false;
    try { process.platform === 'win32' ? child.kill(value) : process.kill(-child.pid, value); return true; }
    catch (error) { if (error.code === 'ESRCH') return false; throw error; }
  }
  let stopping;
  const stop = () => stopping ??= (async () => {
    if (signal('SIGTERM')) {
      // Do not stop escalation when the leader exits: descendants may still own the group.
      await delay(250);
      signal('SIGKILL');
    }
    await closed;
  })();
  return { child, closed, stop, output: () => stdout + stderr, error: () => error, stdout: () => stdout };
}

export async function runOwned(command, args, options = {}) {
  const { signal, timeout = 120000, ...spawnOptions } = options;
  const owned = ownedProcess(command, args, spawnOptions);
  const abort = () => { void owned.stop(); };
  signal?.addEventListener('abort', abort, { once: true });
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; void owned.stop(); }, timeout);
  try {
    if (signal?.aborted) abort();
    const code = await owned.closed;
    signal?.throwIfAborted();
    if (timedOut || code !== 0 || owned.error()) throw new Error('Owned command failed (' + code + (timedOut ? ', timeout' : '') + '): ' + command + ' ' + args.join(' ') + '\n' + owned.output());
    return { stdout: owned.stdout() };
  } finally {
    clearTimeout(timer); signal?.removeEventListener('abort', abort); await owned.stop();
  }
}
