import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { DadosService } from './dados.service';
import { ConsultaPeriodoDto, ParteDto } from './dto/v2.dto';
import { EntregasService } from './entregas.service';
import { AnaliseDto, EditarTopicoDto, GuardarEtapaDto } from './dto/v2.dto';
import { UsuarioAtual } from './usuario.decorator';
import { Usuario } from '../auth/policy';
import { Public } from '../auth/decorators';
import { PublicoService } from './publico.service';

@Controller('v2/centros/:id')
export class V2Controller {
  constructor(private readonly entregas: EntregasService) {}

  @Get('revisao') revisao(@UsuarioAtual() u: Usuario, @Param('id') id: string) { return this.entregas.revisao(u, id); }

  @Put('rascunho/:grupoId')
  guardar(@UsuarioAtual() u: Usuario, @Param('id') id: string, @Param('grupoId') g: string, @Body() b: GuardarEtapaDto) {
    return this.entregas.guardarEtapa(u, id, g, b.respostas, b.confirmar === true);
  }

  @Post('entrega') entregar(@UsuarioAtual() u: Usuario, @Param('id') id: string) { return this.entregas.entregar(u, id); }
  @Post('atualizacao') atualizar(@UsuarioAtual() u: Usuario, @Param('id') id: string) { return this.entregas.atualizar(u, id); }
  @Delete('atualizacao') descartar(@UsuarioAtual() u: Usuario, @Param('id') id: string) { return this.entregas.descartarAtualizacao(u, id); }

  @Patch('entrega')
  editar(@UsuarioAtual() u: Usuario, @Param('id') id: string, @Body() b: EditarTopicoDto) {
    return this.entregas.editarComoAdmin(u, id, b.topicoId, b.resposta);
  }

  @Post('analise')
  analisar(@UsuarioAtual() u: Usuario, @Param('id') id: string, @Body() b: AnaliseDto) {
    return this.entregas.analisar(u, id, b.situacao, b.frequente, b.ano);
  }

  @Get('alteracoes') alteracoes(@UsuarioAtual() u: Usuario, @Param('id') id: string) { return this.entregas.alteracoes(u, id); }
  @Get('entregas') lista(@UsuarioAtual() u: Usuario, @Param('id') id: string) { return this.entregas.entregas(u, id); }
}

@Controller('v2/dados')
export class DadosController {
  constructor(private readonly dados: DadosService) {}

  @Get()
  base(@UsuarioAtual() u: Usuario, @Query() q: ConsultaPeriodoDto) { return this.dados.base(u, q.regionalId); }

  // carregamento em partes: primeiro `base` (rápida, com a lista `partes`), depois `legado` de cada parte
  @Get('base')
  leve(@UsuarioAtual() u: Usuario, @Query() q: ConsultaPeriodoDto) { return this.dados.leve(u, q.regionalId); }

  @Get('legado')
  legado(@UsuarioAtual() u: Usuario, @Query() q: ParteDto) { return this.dados.legado(u, q.parte); }
}

// Lista de centros para o site público "encontrar centro": sem login, só leitura, sem dados de pessoas.
@Controller('publico')
export class PublicoController {
  constructor(private readonly publico: PublicoService) {}

  @Public()
  @Get('centros')
  centros() { return this.publico.listar(); }
}
