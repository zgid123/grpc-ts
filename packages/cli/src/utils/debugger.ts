/**
 * internal usage when developing
 */

export function sleep(second: number) {
  const start = Date.now();
  let end = start;

  while (end < start + second * 1000) {
    end = Date.now();
  }
}
