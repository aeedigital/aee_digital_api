import { IsBoolean, IsObject, IsOptional, IsString } from 'class-validator';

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
