(function (g) {
  const AEE = (g.AEE = g.AEE || {});

  AEE.periodoAberto = (base, hoje) => base.periodos.find((p) => p.de <= hoje && hoje <= p.ate) || null;
  AEE.centroPorId = (base, id) => base.centros.find((c) => c.id === id);
  AEE.regionalPorId = (base, id) => base.regionais.find((r) => r.id === id);
  AEE.ehExterior = (base, regionalId) => {
    const r = AEE.regionalPorId(base, regionalId);
    return !!r && r.pais !== 'Brasil';
  };
  AEE.entregasDoCentro = (base, centroId) =>
    base.entregas.filter((e) => e.centroId === centroId).sort((a, b) => b.ano - a.ano);

  AEE.respostasVazias = function (centro) {
    const saida = {};
    for (const t of AEE.TOPICOS) saida[t.id] = t.tipo === 'trabalho' ? { oferece: false, valores: {} } : { valores: {} };
    if (centro.regionalId) saida.centro.valores = { regional: centro.regionalId, nome: centro.nome, apelido: centro.apelido };
    return saida;
  };

  // nome, apelido e regional das listas acompanham o tópico "Centro Espírita"
  function atualizarCadastroDoCentro(centro, resposta) {
    const v = resposta.valores;
    if (v.nome) centro.nome = v.nome;
    if (v.apelido) centro.apelido = v.apelido;
    if (v.regional) centro.regionalId = v.regional;
  }

  const primeiroPendente = (rascunho) => {
    const grupo = AEE.GRUPOS.find((x) => !rascunho.confirmados.includes(x.id));
    return grupo ? grupo.n : 'conferencia';
  };

  // a avaliação é a opinião sobre o cadastro deste ano: nunca vem preenchida
  function respostasIniciais(centro, anterior) {
    if (!anterior) return AEE.respostasVazias(centro);
    const respostas = AEE.copia(anterior.respostas);
    respostas.avaliacao = { valores: {} };
    return respostas;
  }

  function abrir(estado, centroId, hoje) {
    const { base } = estado;
    const centro = AEE.centroPorId(base, centroId);
    if (!centro) return { situacao: 'inexistente' };
    const periodo = AEE.periodoAberto(base, hoje);
    if (!periodo) return { situacao: 'encerrada' };
    const entregas = AEE.entregasDoCentro(base, centroId);
    const salvo = estado.rascunhos[centroId];
    const doAno = entregas.find((e) => e.ano === periodo.ano && e.origem === 'revisao');
    // atualização depois da entrega: o cadastro fica aberto o ano todo
    if (doAno && salvo && salvo.ano === periodo.ano && salvo.atualizacao) return { situacao: 'aberta', rascunho: salvo };
    if (doAno) {
      return {
        situacao: 'finalizada',
        rascunho: { ano: periodo.ano, confirmados: AEE.GRUPOS.map((x) => x.id), respostas: AEE.copia(doAno.respostas), finalizadaEm: doAno.entregueEm },
      };
    }
    if (salvo && salvo.ano === periodo.ano) return { situacao: 'aberta', rascunho: salvo };
    const anterior = entregas.find((e) => e.ano <= periodo.ano);
    return {
      situacao: 'aberta',
      rascunho: {
        ano: periodo.ano,
        confirmados: [],
        respostas: respostasIniciais(centro, anterior),
        finalizadaEm: null,
      },
    };
  }

  function passoPermitido(rascunho, passo) {
    const primeiro = primeiroPendente(rascunho);
    if (passo === 'conferencia') return primeiro === 'conferencia' ? 'conferencia' : primeiro;
    const n = /^\d+$/.test(String(passo)) ? Number(passo) : NaN;
    const grupo = AEE.GRUPOS[n - 1];
    if (!grupo) return primeiro;
    return rascunho.confirmados.includes(grupo.id) || n === primeiro ? n : primeiro;
  }

  // erros por tópico: {topicoId: {campoId: mensagem}}
  function errosDoGrupo(base, centro, grupo, respostas) {
    const regionalId = (respostas.centro && respostas.centro.valores.regional) || centro.regionalId;
    const exterior = AEE.ehExterior(base, regionalId);
    const erros = {};
    for (const id of grupo.topicos) {
      const e = AEE.validarTopico(AEE.topico(id), respostas[id] || { valores: {} }, { exterior });
      if (Object.keys(e).length) erros[id] = e;
    }
    return erros;
  }
  AEE.errosDoGrupo = errosDoGrupo;

  // confirma todos os tópicos da tela de uma vez, ou nenhum
  function confirmar(estado, centroId, grupoId, respostas, hoje) {
    const aberta = abrir(estado, centroId, hoje);
    const grupo = AEE.grupo(grupoId);
    if (aberta.situacao !== 'aberta' || !grupo) return { ok: false, erros: {} };
    const { rascunho } = aberta;
    if (passoPermitido(rascunho, grupo.n) !== grupo.n) return { ok: false, erros: {} };
    const completas = { ...rascunho.respostas, ...respostas };
    const erros = errosDoGrupo(estado.base, AEE.centroPorId(estado.base, centroId), grupo, completas);
    if (Object.keys(erros).length) return { ok: false, erros };
    for (const id of grupo.topicos) rascunho.respostas[id] = AEE.copia(completas[id]);
    if (rascunho.digitando) delete rascunho.digitando[grupoId];
    if (!rascunho.confirmados.includes(grupoId)) rascunho.confirmados.push(grupoId);
    estado.rascunhos[centroId] = rascunho;
    estado.salvar();
    return { ok: true, erros: {} };
  }

  // guarda o que está sendo digitado, sem confirmar a etapa; resposta nula descarta
  function guardarDigitacao(estado, centroId, grupoId, respostas, hoje) {
    const aberta = abrir(estado, centroId, hoje);
    if (aberta.situacao !== 'aberta' || !AEE.grupo(grupoId)) return;
    const { rascunho } = aberta;
    rascunho.digitando = rascunho.digitando || {};
    if (respostas) rascunho.digitando[grupoId] = AEE.copia(respostas);
    else delete rascunho.digitando[grupoId];
    estado.rascunhos[centroId] = rascunho;
    estado.salvar();
  }

  const normalizar = (campo, v) => (AEE.valorVazio(campo, v) ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));
  AEE.camposAlterados = (topico, antes, depois) => (topico.id === 'avaliacao' ? [] : topico.campos.filter((c) =>
    normalizar(c, antes.valores[c.id]) !== normalizar(c, depois.valores[c.id])));
  AEE.topicoAlterado = (topico, antes, depois) => {
    if (topico.tipo === 'trabalho') {
      if ((antes.oferece === true) !== (depois.oferece === true)) return true;
      if (depois.oferece !== true) return false;
    }
    return AEE.camposAlterados(topico, antes, depois).length > 0;
  };

  function finalizar(estado, centroId, hoje) {
    const aberta = abrir(estado, centroId, hoje);
    if (aberta.situacao !== 'aberta') return { ok: false, faltando: [] };
    const { rascunho } = aberta;
    const centro = AEE.centroPorId(estado.base, centroId);
    const faltando = AEE.GRUPOS.filter((grupo) => !rascunho.confirmados.includes(grupo.id) ||
      Object.keys(errosDoGrupo(estado.base, centro, grupo, rascunho.respostas)).length).map((grupo) => grupo.id);
    if (faltando.length) return { ok: false, faltando };
    if (rascunho.atualizacao) return concluirAtualizacao(estado, centroId, rascunho, hoje);
    rascunho.finalizadaEm = hoje;
    // um registro por centro e ano: substitui eventual registro criado pelo administrador
    estado.base.entregas = estado.base.entregas.filter((e) => !(e.centroId === centroId && e.ano === rascunho.ano));
    estado.base.entregas.push({
      centroId, ano: rascunho.ano, entregueEm: hoje, respostas: AEE.copia(rascunho.respostas), analise: null, origem: 'revisao',
    });
    atualizarCadastroDoCentro(centro, rascunho.respostas.centro);
    delete estado.rascunhos[centroId];
    estado.salvar();
    return { ok: true, faltando: [] };
  }

  // reabre a entrega do ano com todas as etapas livres
  function atualizar(estado, centroId, hoje) {
    const aberta = abrir(estado, centroId, hoje);
    if (aberta.situacao !== 'finalizada') return { ok: false };
    const { rascunho } = aberta;
    estado.rascunhos[centroId] = {
      ano: rascunho.ano, confirmados: rascunho.confirmados, respostas: rascunho.respostas, finalizadaEm: null, atualizacao: true,
    };
    estado.salvar();
    return { ok: true };
  }

  function descartarAtualizacao(estado, centroId) {
    const r = estado.rascunhos[centroId];
    if (!r || !r.atualizacao) return;
    delete estado.rascunhos[centroId];
    estado.salvar();
  }

  // a data da primeira entrega continua valendo para a adesão; cada tópico mudado entra no histórico
  function concluirAtualizacao(estado, centroId, rascunho, hoje) {
    const entrega = estado.base.entregas.find((e) => e.centroId === centroId && e.ano === rascunho.ano && e.origem === 'revisao');
    for (const t of AEE.TOPICOS) {
      const antes = entrega.respostas[t.id];
      const depois = rascunho.respostas[t.id];
      const mudou = t.id === 'avaliacao' ? JSON.stringify(antes) !== JSON.stringify(depois) : AEE.topicoAlterado(t, antes, depois);
      if (mudou) estado.base.alteracoes.push({ centroId, topicoId: t.id, em: hoje, antes: AEE.copia(antes), depois: AEE.copia(depois), origem: 'centro' });
    }
    entrega.respostas = AEE.copia(rascunho.respostas);
    entrega.atualizadaEm = hoje;
    atualizarCadastroDoCentro(AEE.centroPorId(estado.base, centroId), rascunho.respostas.centro);
    delete estado.rascunhos[centroId];
    estado.salvar();
    return { ok: true, faltando: [] };
  }

  AEE.editarComoAdmin = function (estado, centroId, topicoId, resposta, hoje) {
    const { base } = estado;
    const centro = AEE.centroPorId(base, centroId);
    const topico = AEE.topico(topicoId);
    if (!centro || !topico) return { ok: false, erros: {} };
    const regionalId = (topicoId === 'centro' && resposta.valores.regional) || centro.regionalId;
    const erros = AEE.validarTopico(topico, resposta, { exterior: AEE.ehExterior(base, regionalId) });
    if (Object.keys(erros).length) return { ok: false, erros };
    const ultima = AEE.entregasDoCentro(base, centroId)[0];
    const periodo = AEE.periodoAberto(base, hoje);
    const ano = periodo ? periodo.ano : base.periodos[base.periodos.length - 1].ano;
    let alvo = ultima;
    // anos anteriores nunca são reescritos: a correção vira um registro do ano atual
    if (!ultima || ultima.ano < ano) {
      const respostas = ultima ? AEE.copia(ultima.respostas) : AEE.respostasVazias(centro);
      alvo = { centroId, ano, entregueEm: hoje, respostas, analise: null, origem: 'admin' };
      base.entregas.push(alvo);
    }
    const antes = alvo.respostas[topicoId];
    alvo.respostas[topicoId] = AEE.copia(resposta);
    base.alteracoes.push({ centroId, topicoId, em: hoje, antes: AEE.copia(antes), depois: AEE.copia(resposta), origem: 'admin' });
    if (topicoId === 'centro') atualizarCadastroDoCentro(centro, resposta);
    const rascunho = estado.rascunhos[centroId];
    // revisão em andamento recebe a correção, mesmo em tópico já confirmado
    if (rascunho) {
      rascunho.respostas[topicoId] = AEE.copia(resposta);
      const digitado = rascunho.digitando && rascunho.digitando[topico.grupo];
      if (digitado && digitado[topicoId]) digitado[topicoId] = AEE.copia(resposta);
    }
    estado.salvar();
    return { ok: true, erros: {} };
  };

  // quem não autorizou a divulgação não tem dados na consulta pública
  const NUNCA_PUBLICOS = ['responsavel', 'diretoria', 'avaliacao'];
  AEE.topicosPublicos = (respostas) => (respostas.centro.valores.autorizaSite === false
    ? [] : AEE.TOPICOS.filter((t) => !NUNCA_PUBLICOS.includes(t.id)));

  // horários da assistência espiritual, um por linha, curtos e em ordem
  AEE.atendimentosDe = (resposta) => {
    if (!resposta || resposta.oferece !== true) return [];
    return AEE.ordenarAgendas(resposta.valores.agendas).map((a) => a.dia.replace('-feira', '') + ' ' + a.hora);
  };
  AEE.atendimentos = (respostas) => AEE.atendimentosDe(respostas.assistencia);

  AEE.revisao = { abrir, passoPermitido, confirmar, finalizar, guardarDigitacao, atualizar, descartarAtualizacao };
})(globalThis);
