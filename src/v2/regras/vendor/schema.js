(function (g) {
  const AEE = (g.AEE = g.AEE || {});

  const c = (id, rotulo, tipo = 'texto', extra = {}) => ({ id, rotulo, tipo, obrigatorio: false, ...extra });
  const ob = (id, rotulo, tipo = 'texto', extra = {}) => c(id, rotulo, tipo, { ...extra, obrigatorio: true });

  AEE.DIAS = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];

  // Opções das perguntas do coordenador
  AEE.OPCOES_COORDENADOR = {
    situacao: ['Integrada', 'Inscrita', 'Pendente'], // proposta: não verificado ("Integrada" foi vista)
    frequente: ['Sim', 'Não'], // proposta: não verificado ("Sim" foi vista)
  };

  const pessoal = { pessoal: true };
  const contatos = (de) => [
    ob('nome', 'Nome ' + de, 'texto', pessoal),
    ob('telefone', 'Telefone ' + de, 'tel', pessoal),
    ob('email', 'E-mail ' + de, 'email', pessoal),
  ];

  const lista = [];
  const t = (id, grupo, titulo, campos, extra = {}) =>
    lista.push({ id, n: lista.length + 1, grupo, titulo, tipo: 'dados', campos, ...extra });
  // sem campos: a única pergunta é se a casa oferece
  const trabalho = (grupo, id, titulo, campos = []) => t(id, grupo, titulo, campos, { tipo: 'trabalho' });
  const comHorario = () => [ob('agenda', 'Dia e horário', 'agenda')];

  t('centro', 'casa', 'Centro Espírita', [
    ob('regional', 'Regional', 'lista', { fonte: 'regionais' }),
    ob('nome', 'Nome do centro'),
    ob('apelido', 'Apelido do centro'),
    c('cnpj', 'CNPJ (se houver)', 'cnpj'),
    c('telefone', 'Telefone do centro (se houver)', 'tel'),
    c('whatsapp', 'WhatsApp do centro (se houver)', 'tel'),
    c('fundacao', 'Data de fundação', 'data'),
    c('site', 'Site na internet', 'url'),
    c('facebook', 'Facebook', 'rede'),
    c('instagram', 'Instagram', 'rede'),
    ob('acessibilidade', 'Nível de acessibilidade do espaço', 'nivel', {
      opcoes: ['Total', 'Parcial', 'Limitado', 'Não acessível'],
      descricoes: {
        Total: 'acesso sem escadas/rampa e banheiro adaptado',
        Parcial: 'atividades ou atendimento no térreo, mas sem banheiro adaptado',
        Limitado: 'possui escadas, conta apenas com apoio de voluntários',
        'Não acessível': 'apenas escadas e sem recursos de apoio',
      },
    }),
    ob('autorizaSite', 'Autoriza a divulgação dos dados do centro no site da AEE?', 'simnao'),
  ], { ajuda: 'No site da AEE divulgaremos apenas os dados do centro, como endereço, telefones e horários das atividades. Nenhum dado pessoal será publicado.' });

  t('localizacao', 'casa', 'Localização', [
    c('endereco', 'Endereço'),
    ob('bairro', 'Bairro'),
    ob('cidade', 'Cidade'),
    ob('uf', 'UF ou estado'),
    ob('cep', 'CEP', 'cep'),
    ob('pais', 'País'),
    c('sedePropria', 'Possui sede própria?', 'simnao'),
  ]);

  t('responsavel', 'casa', 'Responsável pelo cadastro', contatos('de quem está preenchendo'));
  t('diretoria', 'casa', 'Presidência', contatos('de quem preside o centro'));

  // a maioria atende dois dias por semana; há casas com oito horários, até dois no mesmo dia
  trabalho('assistencia', 'assistencia', 'Assistência Espiritual', [ob('agendas', 'Dias e horários de atendimento', 'agendas')]);

  trabalho('juventude', 'evangelizacao', 'Evangelização Infantil', comHorario());
  trabalho('juventude', 'preMocidade', 'Pré-Mocidade', comHorario());
  trabalho('juventude', 'mocidade', 'Mocidade');
  trabalho('juventude', 'grupoPais', 'Grupo de Pais');

  trabalho('demais', 'cursoBasico', 'Curso Básico do Espiritismo');
  trabalho('demais', 'eae', 'Escola de Aprendizes do Evangelho');
  trabalho('demais', 'mediuns', 'Curso de Médiuns');
  trabalho('demais', 'eaeDistancia', 'Escola de Aprendizes à Distância (EAED)');
  trabalho('demais', 'falandoCoracao', 'Falando ao Coração');
  trabalho('demais', 'andreLuiz', 'Projeto André Luiz');
  trabalho('demais', 'pauloTarso', 'Paulo de Tarso');

  t('outros', 'demais', 'Trabalhos sociais', [
    c('cestas', 'Entrega cestas básicas?', 'simnao'),
    c('gestante', 'Oferece apoio à gestante?', 'simnao'),
  ]);

  t('autoavaliacao', 'avaliacao', 'Autoavaliação', [
    c('situacao', 'Como a casa espírita se considera em relação à AEE?', 'lista',
      { opcoes: ['Integrado', 'Inscrito', 'Em avaliação'] }), // proposta: não verificado ("Integrado" foi visto)
  ], { ajuda: 'Pelo Estatuto da AEE, um Grupo Integrado deve cumprir o programa da Escola de Aprendizes do Evangelho por, no mínimo, 12 meses e participar ativamente das reuniões, encontros e atividades da Aliança e da Regional.' });
  t('avaliacao', 'avaliacao', 'Avaliação do cadastro', [
    c('nota', 'Como você avalia o cadastro deste ano?', 'lista',
      { opcoes: ['Ótimo', 'Bom', 'Regular', 'Ruim'] }), // proposta: não verificado ("Ótimo" foi visto)
  ]);

  AEE.TOPICOS = lista;
  AEE.topico = (id) => lista.find((x) => x.id === id);

  // cada grupo é uma tela da revisão anual: [id, título, nome curto, chamada]
  AEE.GRUPOS = [
    ['casa', 'Dados da casa', 'Dados da casa', 'Confira os dados do centro.'],
    ['assistencia', 'Assistência Espiritual', 'Assistência', 'Informe todos os dias e horários de atendimento.'],
    ['juventude', 'Infância, Juventude e Grupo de Pais', 'Infância e juventude', 'Marque o que a casa oferece neste ano.'],
    ['demais', 'Outros trabalhos', 'Outros', 'Marque o que a casa oferece neste ano.'],
    ['avaliacao', 'Avaliação', 'Avaliação', 'Como o centro se vê e o que achou deste cadastro.'],
  ].map(([id, titulo, curto, chamada], i) => ({ id, n: i + 1, titulo, curto, chamada, topicos: lista.filter((x) => x.grupo === id).map((x) => x.id) }));
  AEE.grupo = (id) => AEE.GRUPOS.find((x) => x.id === id);
})(globalThis);
