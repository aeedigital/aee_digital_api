(function (g) {
  const AEE = (g.AEE = g.AEE || {});

  const textoAgenda = (a) => (a && (a.dia || a.hora) ? [a.dia, a.hora].filter(Boolean).join(', às ') : '');

  AEE.textoDoValor = function (campo, v, base) {
    if (AEE.valorVazio(campo, v)) return '';
    if (campo.tipo === 'simnao') return v ? 'Sim' : 'Não';
    if (campo.tipo === 'nivel') return campo.descricoes[v] ? v + ': ' + campo.descricoes[v] : String(v);
    if (campo.tipo === 'data') return AEE.dataBR(v);
    if (campo.tipo === 'agenda') return textoAgenda(v);
    if (campo.tipo === 'agendas') return AEE.ordenarAgendas(v).map(textoAgenda).join('\n');
    if (campo.fonte === 'regionais') {
      const r = base && AEE.regionalPorId(base, v);
      return r ? r.nome : String(v);
    }
    if (typeof v === 'number') return v.toLocaleString('pt-BR');
    return String(v);
  };

})(globalThis);
