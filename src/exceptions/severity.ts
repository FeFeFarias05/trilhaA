import { ExceptionCode, Severity } from './types';

export const SEVERITY_BY_CODE: Record<ExceptionCode, Severity> = {
  E1: 'MEDIUM',
  E2: 'HIGH',
  E3: 'HIGH',
  E4: 'MEDIUM',
  E5: 'LOW',
  E6: 'MEDIUM',
  E7: 'HIGH',
  E8: 'MEDIUM',
};
