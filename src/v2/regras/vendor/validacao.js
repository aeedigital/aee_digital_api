(function (g) {
  const AEE = (g.AEE = g.AEE || {});

  const vazio = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '') ||
    (Array.isArray(v) && v.length === 0);
  const digitos = (v) => String(v).replace(/\D/g, '');

  function dataValida(v) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    if (!m) return false;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  }

  // aceita "exemplo.org", "www.exemplo.org.br" ou com http(s)://; nunca outros esquemas (javascript:, ftp:)
  const ENDERECO = /^(?:https?:\/\/)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}(?::\d{1,5})?(?:[/?#]\S*)?$/i;
  const USUARIO = /^@[a-z0-9._]{3,30}$/i;
  const enderecoValido = (v) => ENDERECO.test(String(v).trim()) && !/\s/.test(String(v).trim());
  AEE.normalizarUrl = (v) => {
    const t = String(v === undefined || v === null ? '' : v).trim();
    if (!t || t.startsWith('@') || /^https?:\/\//i.test(t)) return t;
    return 'https://' + t;
  };

  // CNPJ: 14 números e os dois dígitos verificadores corretos; sequências iguais (000...0) não valem
  const digitoCnpj = (base) => {
    let peso = base.length - 7, soma = 0;
    for (const d of base) { soma += +d * peso--; if (peso < 2) peso = 9; }
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  AEE.cnpjValido = (v) => {
    const n = digitos(v);
    if (n.length !== 14 || /^(\d)\1+$/.test(n)) return false;
    const base = n.slice(0, 12);
    const d1 = digitoCnpj(base);
    return n === base + d1 + digitoCnpj(base + d1);
  };

  const agendaVazia = (a) => !a || (!a.dia && !a.hora);
  const agendaCompleta = (a) => !!(a && a.dia && a.hora);

  function erroDeFormato(campo, v, exterior) {
    switch (campo.tipo) {
      case 'email':
        return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim()) ? null : 'Digite um e-mail válido, como nome@exemplo.org.';
      case 'tel': {
        const n = digitos(v).length;
        return exterior || (n >= 10 && n <= 11) ? null : 'Digite o telefone com DDD (10 ou 11 números).';
      }
      case 'cnpj':
        return AEE.cnpjValido(v) ? null : 'CNPJ inválido. Confira os 14 números.';
      case 'cep':
        return exterior || digitos(v).length === 8 ? null : 'O CEP tem 8 números.';
      case 'data':
        return dataValida(v) ? null : 'Data inválida.';
      case 'agenda':
        return agendaCompleta(v) ? null : 'Informe o dia e o horário.';
      case 'url':
        return enderecoValido(v) ? null : 'Digite o endereço do site, como www.exemplo.org.br.';
      case 'rede':
        return USUARIO.test(String(v).trim()) || enderecoValido(v) ? null : 'Digite o endereço da página ou o @usuario.';
      case 'nivel':
        return campo.opcoes.includes(v) ? null : 'Escolha uma das opções.';
      case 'agendas': {
        const linhas = v.filter((a) => !agendaVazia(a));
        if (!linhas.every(agendaCompleta)) return 'Informe o dia e o horário de cada linha.';
        const chaves = linhas.map((a) => a.dia + ' ' + a.hora);
        return new Set(chaves).size === chaves.length ? null : 'Há um dia e horário repetido.';
      }
      default:
        return null;
    }
  }

  AEE.valorVazio = (campo, v) => {
    if (campo.tipo === 'agenda') return agendaVazia(v);
    if (campo.tipo === 'agendas') return !v || v.every(agendaVazia);
    return vazio(v);
  };

  // horários em ordem de dia da semana e hora
  AEE.ordenarAgendas = (lista) => (lista || []).filter((a) => !agendaVazia(a))
    .slice().sort((a, b) => AEE.DIAS.indexOf(a.dia) - AEE.DIAS.indexOf(b.dia) || String(a.hora).localeCompare(String(b.hora)));

  AEE.validarTopico = function (topico, resposta, { exterior = false } = {}) {
    const erros = {};
    if (topico.tipo === 'trabalho' && resposta && resposta.oferece === false) return erros;
    const valores = (resposta && resposta.valores) || {};
    for (const campo of topico.campos) {
      const v = valores[campo.id];
      if (AEE.valorVazio(campo, v)) {
        if (campo.obrigatorio) erros[campo.id] = 'Preencha este campo.';
        continue;
      }
      const erro = erroDeFormato(campo, v, exterior);
      if (erro) erros[campo.id] = erro;
    }
    return erros;
  };
})(globalThis);
