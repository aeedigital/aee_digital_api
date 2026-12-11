export const TEST_REGIONAL_ID = '670db855de561168547206da';
export const TEST_CENTRO_STATUS = 'TESTE';

export function isTestCentro(centro: { regional?: string; status?: string }): boolean {
  return String(centro.regional) === TEST_REGIONAL_ID || centro.status === TEST_CENTRO_STATUS;
}
