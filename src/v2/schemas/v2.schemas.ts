import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'v2_entregas', timestamps: true })
export class EntregaV2 {
  @Prop({ required: true }) centroId: string;
  @Prop({ required: true }) ano: number;
  @Prop({ required: true }) entregueEm: string;
  @Prop() atualizadaEm?: string;
  @Prop({ type: Object, required: true }) respostas: Record<string, any>;
  @Prop({ type: Object, default: null }) analise: any;
  @Prop({ default: 'revisao' }) origem: string;
}
export const EntregaV2Schema = SchemaFactory.createForClass(EntregaV2);
EntregaV2Schema.index({ centroId: 1, ano: 1 }, { unique: true });

@Schema({ collection: 'v2_rascunhos', timestamps: true })
export class RascunhoV2 {
  @Prop({ required: true, unique: true }) centroId: string;
  @Prop({ type: Object, required: true }) dados: Record<string, any>;
}
export const RascunhoV2Schema = SchemaFactory.createForClass(RascunhoV2);

@Schema({ collection: 'v2_alteracoes', timestamps: true })
export class AlteracaoV2 {
  @Prop({ required: true, index: true }) centroId: string;
  @Prop({ required: true }) topicoId: string;
  @Prop({ required: true }) em: string;
  @Prop({ type: Object }) antes: any;
  @Prop({ type: Object }) depois: any;
  @Prop({ required: true }) origem: string;
  @Prop() porUsuarioId?: string;
}
export const AlteracaoV2Schema = SchemaFactory.createForClass(AlteracaoV2);
