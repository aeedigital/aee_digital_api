import { IsBoolean, IsInt, IsNotEmpty, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

export class GuardarEtapaDto {
  @IsObject() respostas: Record<string, any>;
  @IsOptional() @IsBoolean() confirmar?: boolean;
}

export class EditarTopicoDto {
  @IsString() topicoId: string;
  @IsObject() resposta: Record<string, any>;
}

export class ConsultaPeriodoDto {
  @IsOptional() @IsString() regionalId?: string;
}

export class AnaliseDto {
  @IsString() situacao: string;
  @IsString() frequente: string;
  @IsOptional() @IsInt() ano?: number;
}

export class ParteDto {
  @IsString() @IsNotEmpty() @MaxLength(64) parte: string;
}
