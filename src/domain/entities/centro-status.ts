export const INACTIVE_CENTRO_STATUS_PATTERN = /^\s*(desfiliad[ao]|encerrad[ao])\s*$/i;

export function isInactiveCentroStatus(status?: string): boolean {
  return typeof status === 'string' && INACTIVE_CENTRO_STATUS_PATTERN.test(status);
}
