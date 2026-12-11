(function (g) {
  const AEE = (g.AEE = g.AEE || {});
  AEE.HOJE = '2026-03-10';
  AEE.PERIODOS = [2024, 2025, 2026].map((ano) => ({ ano, de: ano + '-01-19', ate: ano + '-04-13' }));

  // [nome, país, centros ativos, cidade, UF]
  const REGIONAIS = [
    ['ABC', 'Brasil', 33, 'Santo André', 'SP'], ['ARARAQUARA', 'Brasil', 19, 'Araraquara', 'SP'],
    ['CAMPINAS', 'Brasil', 27, 'Campinas', 'SP'], ['CENTRO-OESTE', 'Brasil', 9, 'Goiânia', 'GO'],
    ['EXTERIOR - ALEMANHA', 'Alemanha', 4, 'Berlim', 'BE'], ['EXTERIOR - ARGENTINA', 'Argentina', 3, 'Buenos Aires', 'BA'],
    ['EXTERIOR - AUSTRÁLIA', 'Austrália', 2, 'Sydney', 'NSW'], ['EXTERIOR - BÉLGICA', 'Bélgica', 3, 'Bruxelas', 'BRU'],
    ['EXTERIOR - CANADÁ', 'Canadá', 2, 'Toronto', 'ON'], ['EXTERIOR - CUBA', 'Cuba', 12, 'Havana', 'LH'],
    ['EXTERIOR - ESTADOS UNIDOS', 'Estados Unidos', 2, 'Orlando', 'FL'], ['EXTERIOR - FRANÇA', 'França', 1, 'Lyon', 'ARA'],
    ['EXTERIOR - PORTUGAL', 'Portugal', 2, 'Lisboa', 'LX'], ['EXTREMO SUL', 'Brasil', 5, 'Porto Alegre', 'RS'],
    ['LITORAL CENTRO', 'Brasil', 16, 'Santos', 'SP'], ['LITORAL SUL', 'Brasil', 8, 'Registro', 'SP'],
    ['MINAS GERAIS', 'Brasil', 22, 'Belo Horizonte', 'MG'], ['NORDESTE', 'Brasil', 10, 'Recife', 'PE'],
    ['NORDESTE 1', 'Brasil', 25, 'Fortaleza', 'CE'], ['PIRACICABA', 'Brasil', 7, 'Piracicaba', 'SP'],
    ['RIBEIRÃO PRETO', 'Brasil', 19, 'Ribeirão Preto', 'SP'], ['SOROCABA', 'Brasil', 5, 'Sorocaba', 'SP'],
    ['SP CENTRO', 'Brasil', 20, 'São Paulo', 'SP'], ['SP LESTE', 'Brasil', 27, 'São Paulo', 'SP'],
    ['SP NORTE', 'Brasil', 21, 'São Paulo', 'SP'], ['SP OESTE', 'Brasil', 13, 'Osasco', 'SP'],
    ['SP SUL', 'Brasil', 11, 'São Paulo', 'SP'], ['VALE DO PARAÍBA', 'Brasil', 22, 'Taubaté', 'SP'],
  ];
  const COMPLETA = 'CAMPINAS';
  const ZERADA = 'EXTERIOR - ESTADOS UNIDOS';

  const TIPOS = ['Centro Espírita', 'Casa Espírita', 'Fraternidade Espírita', 'Grupo Espírita', 'Núcleo Espírita'];
  const NOMES = ['Estrela Serena', 'Horizonte de Paz', 'Semente Clara', 'Caminho Sereno', 'Aurora Fraterna', 'Fonte Viva',
    'Nova Alvorada', 'Jardim da Esperança', 'Luz do Vale', 'Porto Amigo', 'Seara Branda', 'Ponte de Luz', 'Raio de Sol',
    'Abrigo Sereno', 'Vinha Nova', 'Orvalho da Manhã', 'Farol da Caridade', 'Campo Florido', 'Brisa Mansa', 'Colina Azul'];
  const PRIMEIROS = ['Ana', 'Bruno', 'Carla', 'Daniel', 'Elisa', 'Fábio', 'Gisele', 'Heitor', 'Irene', 'Jonas', 'Lídia', 'Márcio', 'Nádia', 'Otávio', 'Paula', 'Renato', 'Sônia', 'Tiago', 'Vera', 'William'];
  const RUAS = ['Rua das Acácias', 'Rua dos Ipês', 'Avenida das Palmeiras', 'Rua do Bosque', 'Rua da Harmonia', 'Travessa das Flores'];
  const BAIRROS = ['Centro', 'Jardim Novo', 'Vila Serena', 'Parque Verde', 'Alto da Colina', 'Boa Vista'];

  function prng(semente) {
    let a = semente >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const pad = (n, t) => String(n).padStart(t, '0');
  const somarDias = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

  AEE.centrosAtivos = (base) => base.centros.filter((c) => c.regionalId && AEE.regionalPorId(base, c.regionalId) && c.status !== 'Inativa');

  AEE.gerarBase = function (semente = 1) {
    const r = prng(semente);
    const inteiro = (min, max) => min + Math.floor(r() * (max - min + 1));
    const um = (arr) => arr[Math.floor(r() * arr.length)];
    const sim = (p) => r() < p;
    let seqPessoa = 0;
    const gente = () => {
      const n = ++seqPessoa;
      const nome = um(PRIMEIROS);
      return {
        nome: nome + ' Exemplo ' + pad(n, 4),
        email: 'pessoa' + pad(n, 4) + '@exemplo.org',
        telefone: '(00) 90000-' + pad(n % 10000, 4),
      };
    };

    const regionais = REGIONAIS.map(([nome, pais], i) => ({
      id: 'r' + pad(i + 1, 2), nome, pais, coordenador: gente().nome,
    }));

    const centros = [];
    const geo = {};
    const novoCentro = (regionalIdx, status) => {
      const i = centros.length;
      const nomeBase = NOMES[i % NOMES.length];
      const volta = Math.floor(i / NOMES.length);
      const sufixo = volta ? ' ' + ['II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX'][volta - 1] : '';
      const centro = {
        id: 'c' + pad(i + 1, 3),
        nome: TIPOS[(i + volta) % TIPOS.length] + ' ' + nomeBase + sufixo,
        apelido: nomeBase + sufixo,
        regionalId: regionalIdx === null ? null : regionais[regionalIdx].id,
        status,
      };
      centros.push(centro);
      geo[centro.id] = regionalIdx === null ? null : REGIONAIS[regionalIdx];
      return centro;
    };

    REGIONAIS.forEach(([, , total], idx) => {
      for (let i = 0; i < total; i++) novoCentro(idx, sim(0.6) ? 'Integrada' : 'Inscrita');
    });
    centros[40].status = 'Pendente';
    centros[200].status = 'Pendente';
    for (let i = 0; i < 8; i++) novoCentro(i * 3, 'Inativa');
    for (let i = 0; i < 8; i++) novoCentro(null, 'Pendente');

    const OFERTA = {
      assistencia: 0.95, evangelizacao: 0.65, preMocidade: 0.25, mocidade: 0.35, grupoPais: 0.3, cursoBasico: 0.6,
      eae: 0.75, mediuns: 0.6, eaeDistancia: 0.08, falandoCoracao: 0.2, andreLuiz: 0.1, pauloTarso: 0.12,
    };

    function perfil(centro) {
      const [, pais, , cidade, uf] = geo[centro.id];
      const oferece = {};
      for (const k of Object.keys(OFERTA)) oferece[k] = sim(OFERTA[k]);
      const horario = () => ({ dia: um(AEE.DIAS), hora: pad(um([9, 14, 15, 19, 19, 20, 20]), 2) + ':' + um(['00', '30']) });
      const agendas = {};
      for (const k of Object.keys(OFERTA)) agendas[k] = horario();
      // quantidade de atendimentos por semana: quase sempre dois, às vezes até oito
      const sorteio = r();
      const quantos = sorteio < 0.17 ? 1 : sorteio < 0.77 ? 2 : sorteio < 0.9 ? 3 : sorteio < 0.95 ? um([4, 5, 6]) : 8;
      const vagas = AEE.DIAS.flatMap((dia) => ['09:00', '15:00', '20:00'].map((hora) => ({ dia, hora })));
      const atendimentos = [];
      while (atendimentos.length < quantos) {
        // em casas com muitos atendimentos, é comum manhã e tarde no mesmo dia
        const mesmoDia = quantos > 3 && atendimentos.length % 2 === 1 ? atendimentos[atendimentos.length - 1].dia : null;
        const livres = vagas.filter((v) => (!mesmoDia || v.dia === mesmoDia) && !atendimentos.includes(v));
        atendimentos.push(um(livres));
      }
      return {
        pais, cidade, uf, oferece, agendas, atendimentos: AEE.ordenarAgendas(atendimentos),
        acessibilidade: um(['Total', 'Total', 'Parcial', 'Parcial', 'Parcial', 'Limitado', 'Não acessível']),
        resp: gente(), presidente: gente(),
        temWhatsapp: sim(0.75),
        endereco: um(RUAS) + ', ' + inteiro(10, 999),
        bairro: um(BAIRROS),
        cep: '00000-' + pad(inteiro(0, 999), 3),
        fundacao: inteiro(1950, 2015) + '-' + pad(inteiro(1, 12), 2) + '-' + pad(inteiro(1, 28), 2),
        sede: sim(0.7), autoriza: sim(0.9),
        outros: { cestas: sim(0.55), gestante: sim(0.2) },
      };
    }

    // CNPJ de mentira, mas com dígitos verificadores corretos (a validação do formulário confere)
    function cnpjFicticio(numero) {
      const dv = (b) => { let peso = b.length - 7, soma = 0; for (const d of b) { soma += +d * peso--; if (peso < 2) peso = 9; } const r = soma % 11; return r < 2 ? 0 : 11 - r; };
      const base = ('00000' + numero).slice(-8) + '0001';
      const d1 = dv(base), d2 = dv(base + d1), n = base + d1 + d2;
      return n.slice(0, 2) + '.' + n.slice(2, 5) + '.' + n.slice(5, 8) + '/' + n.slice(8, 12) + '-' + n.slice(12);
    }

    function respostas(centro, p) {
      const numero = centro.id.slice(1);
      const contato = (x) => ({ nome: x.nome, telefone: x.telefone, email: x.email });
      const v = {
        centro: {
          regional: centro.regionalId, nome: centro.nome, apelido: centro.apelido,
          cnpj: cnpjFicticio(numero), telefone: '', whatsapp: p.temWhatsapp ? '(00) 90000-' + numero.padStart(4, '0') : '',
          fundacao: p.fundacao, site: '', facebook: '', instagram: '', acessibilidade: p.acessibilidade, autorizaSite: p.autoriza,
        },
        localizacao: { endereco: p.endereco, bairro: p.bairro, cidade: p.cidade, uf: p.uf, cep: p.cep, pais: p.pais, sedePropria: p.sede },
        responsavel: contato(p.resp),
        diretoria: contato(p.presidente),
        assistencia: { agendas: p.atendimentos },
        evangelizacao: { agenda: p.agendas.evangelizacao },
        preMocidade: { agenda: p.agendas.preMocidade },
        outros: { ...p.outros },
        autoavaliacao: { situacao: centro.status === 'Integrada' ? 'Integrado' : um(['Inscrito', 'Em avaliação']) },
        avaliacao: { nota: um(['Ótimo', 'Ótimo', 'Bom', 'Bom', 'Regular', 'Ruim']) },
      };
      const saida = {};
      for (const t of AEE.TOPICOS) {
        saida[t.id] = t.tipo === 'trabalho'
          ? (p.oferece[t.id] ? { oferece: true, valores: v[t.id] || {} } : { oferece: false, valores: {} })
          : { valores: v[t.id] };
      }
      // cada entrega tem cópia própria dos dados
      return JSON.parse(JSON.stringify(saida));
    }

    const entregas = [];
    const diasPeriodo = (ano) => ano + '-01-19';
    const dataAntiga = (ano) => somarDias(diasPeriodo(ano), inteiro(5, 80));
    const data2026 = () => {
      // pico entre 16 e 22 de fevereiro
      const d = sim(0.45) ? somarDias('2026-02-18', inteiro(-1, 1)) : somarDias('2026-01-22', inteiro(0, 47));
      return d > AEE.HOJE ? AEE.HOJE : d;
    };
    const primeiroAbc = centros[0].id;

    for (const centro of centros) {
      if (!centro.regionalId) continue;
      const p = perfil(centro);
      const regional = regionais.find((x) => x.id === centro.regionalId).nome;
      const nova = (ano, entregueEm, analise) => entregas.push({
        centroId: centro.id, ano, entregueEm, respostas: respostas(centro, p), analise, origem: 'revisao',
      });
      const analisada = (data) => ({ situacao: centro.status === 'Integrada' ? 'Integrada' : 'Inscrita', frequente: sim(0.85) ? 'Sim' : 'Não', finalizadaEm: data });
      if (centro.status === 'Inativa') {
        const d = dataAntiga(2024);
        nova(2024, d, analisada(d));
        continue;
      }
      if (sim(0.92) && centro.id !== primeiroAbc) { const d = dataAntiga(2024); nova(2024, d, analisada(d)); }
      const d25 = dataAntiga(2025);
      nova(2025, d25, analisada(d25));
      const entrega2026 = regional === COMPLETA || (regional !== ZERADA && sim(0.69));
      if (entrega2026 && centro.id !== primeiroAbc) {
        const d = data2026();
        nova(2026, d, sim(0.5) ? analisada(d) : null);
      }
    }

    return { regionais, centros, entregas, periodos: AEE.PERIODOS.map((x) => ({ ...x })), alteracoes: [] };
  };
})(globalThis);
