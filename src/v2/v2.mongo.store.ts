import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { V2Store } from './v2.store';
import { AlteracaoV2, EntregaV2, RascunhoV2 } from './schemas/v2.schemas';

const limpo = (d: any) => {
  if (!d) return d;
  const { _id, __v, createdAt, updatedAt, ...resto } = d;
  return resto;
};

@Injectable()
export class MongoV2Store implements V2Store {
  constructor(
    @InjectModel(EntregaV2.name) private readonly entregas: Model<EntregaV2>,
    @InjectModel(RascunhoV2.name) private readonly rascunhos: Model<RascunhoV2>,
    @InjectModel(AlteracaoV2.name) private readonly alteracoes: Model<AlteracaoV2>,
  ) {}

  async entregasDoCentro(centroId: string) {
    return (await this.entregas.find({ centroId }).lean()).map(limpo);
  }
  async salvarEntrega(e: any) {
    await this.entregas.updateOne({ centroId: e.centroId, ano: e.ano }, { $set: e }, { upsert: true });
  }
  async rascunhoDoCentro(centroId: string) {
    const r: any = await this.rascunhos.findOne({ centroId }).lean();
    return r ? r.dados : null;
  }
  async salvarRascunho(centroId: string, dados: any) {
    await this.rascunhos.updateOne({ centroId }, { $set: { centroId, dados } }, { upsert: true });
  }
  async apagarRascunho(centroId: string) {
    await this.rascunhos.deleteOne({ centroId });
  }
  async adicionarAlteracoes(lista: any[]) {
    if (lista.length) await this.alteracoes.insertMany(lista);
  }
  async alteracoesDoCentro(centroId: string) {
    return (await this.alteracoes.find({ centroId }).sort({ em: 1, _id: 1 }).lean()).map(limpo);
  }
  async todasAlteracoes() {
    return (await this.alteracoes.find({}).sort({ em: 1, _id: 1 }).lean()).map(limpo);
  }
  async todasEntregas(f?: { ano?: number }) {
    return (await this.entregas.find(f?.ano ? { ano: f.ano } : {}).lean()).map(limpo);
  }
}
