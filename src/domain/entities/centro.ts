export interface Funcionamento {
  segunda: string[];
  terca: string[];
  quarta: string[];
  quinta: string[];
  sexta: string[];
  sabado: string[];
  domingo: string[];
}

export type CentroLocationStatus =
  | 'CONFIRMADA'
  | 'APROXIMADA'
  | 'PENDENTE'
  | 'NAO_ENCONTRADA'
  | 'ERRO';

export interface CentroLocation {
  latitude?: number;
  longitude?: number;
  status: CentroLocationStatus;
  precision?: string;
  confidence?: number;
  origin?: string;
  placeId?: string;
  formattedAddress?: string;
  updatedAt?: Date;
  addressHash?: string;
  errorCode?: string;
}

export interface SummarySourceVersion {
  updatedAt: Date;
  createdAt: Date;
  summaryId: string;
}

export const PENDING_CENTRO_STATUS = 'PENDENTE';

export interface Centro {
  id: string;
  funcionamento: Funcionamento;
  nomeCentro: string;
  nomeCurto: string;
  cnpjCentro: string;
  dataFundacao: string;
  regional: string;
  endereco: string;
  cep: string;
  bairro: string;
  cidade: string;
  estado: string;
  pais: string;
  telefone?: string;
  site?: string;
  status?: string;
  location?: CentroLocation;
  summarySourceVersion?: SummarySourceVersion;
  createdAt?: Date;
  updatedAt?: Date;
  attendanceSummary?: import('./summary').Summary;
}
