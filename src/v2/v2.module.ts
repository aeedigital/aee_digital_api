import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PersistenceModule } from '../infra/persistence/persistence.module';
import { isMemoryDriver } from '../infra/persistence/persistence.config';
import { EntregasService, RELOGIO, hojeBrasil } from './entregas.service';
import { DadosService } from './dados.service';
import { DadosController, PublicoController, V2Controller } from './v2.controller';
import { PublicoService } from './publico.service';
import { CentrosModule } from '../centros/centros.module';
import { MemoryV2Store, V2_STORE } from './v2.store';
import { MongoV2Store } from './v2.mongo.store';
import { AlteracaoV2, AlteracaoV2Schema, EntregaV2, EntregaV2Schema, RascunhoV2, RascunhoV2Schema } from './schemas/v2.schemas';

const memoria = isMemoryDriver();

@Module({
  imports: [
    PersistenceModule.forRoot(),
    CentrosModule,
    ...(memoria ? [] : [MongooseModule.forFeature([
      { name: EntregaV2.name, schema: EntregaV2Schema },
      { name: RascunhoV2.name, schema: RascunhoV2Schema },
      { name: AlteracaoV2.name, schema: AlteracaoV2Schema },
    ])]),
  ],
  controllers: [V2Controller, DadosController, PublicoController],
  providers: [
    EntregasService,
    DadosService,
    PublicoService,
    { provide: RELOGIO, useValue: hojeBrasil },
    memoria ? { provide: V2_STORE, useClass: MemoryV2Store } : { provide: V2_STORE, useClass: MongoV2Store },
  ],
  exports: [EntregasService, V2_STORE],
})
export class V2Module {}
