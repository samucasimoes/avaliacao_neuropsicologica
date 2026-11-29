/* Comportamento do formulário: cálculos, máscaras, navegação e geração do relatório. */

(function () {
  const form = document.getElementById("form-avaliacao");
  const campoNome = document.getElementById("nome");
  const campoNascimento = document.getElementById("nascimento");
  const campoIdade = document.getElementById("idade");
  const campoTelefone = document.getElementById("telefone");
  const selects = form.querySelectorAll("select");
  const toast = document.getElementById("toast");
  let timerToast = null;

  /* ---------- Utilidades ---------- */

  function hojeISO() {
    const d = new Date();
    return d.getFullYear() + "-" +
      String(d.getMonth() + 1).padStart(2, "0") + "-" +
      String(d.getDate()).padStart(2, "0");
  }

  function formatarData(iso) {
    if (!iso) return "";
    const partes = iso.split("-");
    return partes[2] + "/" + partes[1] + "/" + partes[0];
  }

  function mostrarAviso(mensagem) {
    toast.textContent = mensagem;
    toast.hidden = false;
    clearTimeout(timerToast);
    timerToast = setTimeout(function () { toast.hidden = true; }, 3500);
  }

  /* ---------- Idade ---------- */

  /* Calcula pela data de nascimento. Sem ela, mantém a idade digitada à mão. */
  function calcularIdade() {
    const valor = campoNascimento.value;
    if (!valor) return;
    const nascimento = new Date(valor + "T00:00:00");
    const referencia = new Date();
    let idade = referencia.getFullYear() - nascimento.getFullYear();
    const mes = referencia.getMonth() - nascimento.getMonth();
    if (mes < 0 || (mes === 0 && referencia.getDate() < nascimento.getDate())) idade--;
    campoIdade.value = idade >= 0 && idade < 130 ? String(idade) : "";
  }

  /* Só números na idade digitada (aceita também valores antigos como "82 anos"). */
  function limparIdade() {
    campoIdade.value = campoIdade.value.replace(/\D/g, "").slice(0, 3);
  }

  function idadeNumero() {
    const idade = parseInt(campoIdade.value, 10);
    return isNaN(idade) ? null : idade;
  }

  function textoIdade(idade) {
    return idade + (idade === 1 ? " ano" : " anos");
  }

  /* ---------- Nome ---------- */

  const PARTICULAS = ["da", "das", "de", "do", "dos", "e"];

  /* Primeira letra de cada nome em maiúscula ("maria da silva" -> "Maria da Silva"). */
  function capitalizarNome() {
    const inicio = campoNome.selectionStart;
    const fim = campoNome.selectionEnd;
    campoNome.value = campoNome.value.toLowerCase().replace(/[^\s]+/g, function (palavra, posicao) {
      if (posicao > 0 && PARTICULAS.indexOf(palavra) !== -1) return palavra;
      return palavra.charAt(0).toUpperCase() + palavra.slice(1);
    });
    if (document.activeElement === campoNome) campoNome.setSelectionRange(inicio, fim);
  }

  /* Título da página: nome e idade do paciente. */
  const tituloPagina = document.getElementById("titulo-pagina");

  function atualizarTitulo() {
    const nome = campoNome.value.trim();
    const idade = idadeNumero();
    const partes = [nome, idade === null ? "" : textoIdade(idade)].filter(Boolean);
    tituloPagina.textContent = partes.length ? partes.join(" · ") : "Nova avaliação";
  }

  /* ---------- Telefone ---------- */

  function mascararTelefone() {
    const n = campoTelefone.value.replace(/\D/g, "").slice(0, 11);
    let texto = n;
    if (n.length > 10) texto = "(" + n.slice(0, 2) + ") " + n.slice(2, 7) + "-" + n.slice(7);
    else if (n.length > 6) texto = "(" + n.slice(0, 2) + ") " + n.slice(2, 6) + "-" + n.slice(6);
    else if (n.length > 2) texto = "(" + n.slice(0, 2) + ") " + n.slice(2);
    else if (n.length > 0) texto = "(" + n;
    campoTelefone.value = texto;
  }

  /* ---------- Selects sem valor ficam com cor de placeholder ---------- */

  function atualizarSelect(select) {
    select.classList.toggle("empty", !select.value);
  }

  /* ---------- Campos vazios dos dados do paciente ---------- */

  const camposDados = Array.from(form.querySelectorAll("#secao-dados [name]")).filter(function (el) {
    return !el.readOnly;
  });

  function dadosVazios() {
    return camposDados.filter(function (el) { return el.value.trim() === ""; });
  }

  /* ---------- Etapas ---------- */

  const secoes = document.querySelectorAll(".secao");
  /* Etapas escondidas (.etapa-oculta, ex.: IQCODE) ficam fora da navegação, dos avisos
     e do relatório. O menu é renumerado para não pular números. */
  const linksSecao = Array.from(document.querySelectorAll("[data-secao]")).filter(function (link) {
    return !link.closest(".etapa-oculta");
  });
  linksSecao.forEach(function (link, i) {
    link.querySelector(".step-num").textContent = String(i + 1);
  });
  const ordem = linksSecao.map(function (link) { return link.dataset.secao; });
  const botaoAnterior = document.getElementById("btn-anterior");
  const botaoProxima = document.getElementById("btn-proxima");
  const ICONE_COMPLETA = '<svg class="step-ok" viewBox="0 0 24 24" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="10"/><path d="m7.5 12.5 3 3 6-6.5"/></svg>';
  let secaoAtual = "dados";

  /* Nome da etapa como aparece no menu, sem o número. */
  function nomeEtapa(id) {
    const link = linksSecao[ordem.indexOf(id)];
    const numero = link.querySelector(".step-num").textContent;
    return link.textContent.trim().slice(numero.length).trim();
  }

  /* Aba 100%: todos os campos da etapa preenchidos. */
  function etapaCompleta(id) {
    if (id === "dados") return dadosVazios().length === 0;
    if (id === "cornell") return Cornell.completa();
    if (id === "shulman") return true;
    return Secoes.completa(id);
  }

  /* Marca em verde, com o ícone de correto, as abas com todos os campos preenchidos. */
  function atualizarEtapas() {
    linksSecao.forEach(function (link) {
      const id = link.dataset.secao;
      const completa = etapaCompleta(id);
      link.classList.toggle("completa", completa);
      link.title = "Ir para: " + nomeEtapa(id) + (completa ? " (100% preenchida)" : "");
    });
  }

  /* Marcada pelo Concluir e Imprimir Avaliação (vai junto com os campos para o banco e o .json). */
  const campoFinalizada = document.getElementById("campo-finalizada");
  /* Marcada pelo Marcar como pendente: não conta as etapas 100% como concluída. */
  const campoReaberta = document.getElementById("campo-reaberta");

  /* Situação no nome do arquivo: Concluído quando a avaliação foi concluída pelo botão ou
     tem todas as etapas 100% preenchidas (menos se foi marcada como pendente). */
  function situacaoArquivo() {
    if (campoFinalizada.checked) return "Concluído";
    return !campoReaberta.checked && ordem.every(etapaCompleta) ? "Concluído" : "Pendente";
  }

  /* Status no banco pela mesma regra. */
  function statusCalculado() {
    return situacaoArquivo() === "Concluído" ? "concluida" : "em_andamento";
  }

  function atualizarNavegacao() {
    const posicao = ordem.indexOf(secaoAtual);
    const anterior = ordem[posicao - 1];
    const proxima = ordem[posicao + 1];
    botaoAnterior.hidden = !anterior;
    if (anterior) {
      botaoAnterior.querySelector(".btn-rotulo").textContent = nomeEtapa(anterior);
      botaoAnterior.title = "Voltar para " + nomeEtapa(anterior);
    }
    botaoProxima.hidden = !proxima;
    if (proxima) {
      botaoProxima.querySelector(".btn-rotulo").textContent = "Continuar: " + nomeEtapa(proxima);
      botaoProxima.title = "Continuar para " + nomeEtapa(proxima);
    }
  }

  function mostrarSecao(nome, semRolar) {
    secaoAtual = nome;
    secoes.forEach(function (secao) {
      secao.hidden = secao.id !== "secao-" + nome;
    });
    linksSecao.forEach(function (link) {
      const ativo = link.dataset.secao === nome;
      link.classList.toggle("active", ativo);
      if (ativo) link.setAttribute("aria-current", "step");
      else link.removeAttribute("aria-current");
    });
    atualizarNavegacao();
    rolarParaEtapa();
    levarCabecalho();
    if (!semRolar) window.scrollTo({ top: 0 });
  }

  /* ---------- Cabeçalho da etapa no topo da página ----------
     Em Nova Avaliação, o card-head da etapa aberta (título e explicação) sai da seção
     e vai para a barra do topo; ao trocar de etapa ou de tela, volta para o lugar. */

  const slotEtapa = document.getElementById("appbar-etapa");
  let cabecalhoVisivel = false;
  let cabecalhoMovido = null;

  function devolverCabecalho() {
    if (!cabecalhoMovido) return;
    cabecalhoMovido.secao.insertBefore(cabecalhoMovido.el, cabecalhoMovido.secao.firstChild);
    cabecalhoMovido = null;
  }

  function levarCabecalho() {
    devolverCabecalho();
    slotEtapa.hidden = !cabecalhoVisivel;
    if (!cabecalhoVisivel) return;
    const secao = document.getElementById("secao-" + secaoAtual);
    const cabecalho = secao && secao.querySelector(":scope > .card-head");
    if (!cabecalho) return;
    /* No notebook o subtítulo fica numa linha só: o texto completo vai na dica do mouse. */
    const subtitulo = cabecalho.querySelector(".card-text");
    if (subtitulo && !subtitulo.title) subtitulo.title = subtitulo.textContent.trim();
    slotEtapa.appendChild(cabecalho);
    cabecalhoMovido = { el: cabecalho, secao: secao };
  }

  /* As etapas ficam no menu lateral (no celular, numa faixa que rola de lado):
     mantém a etapa aberta à vista. */
  const barraEtapas = document.querySelector(".steps");

  function rolarParaEtapa() {
    const link = linksSecao[ordem.indexOf(secaoAtual)];
    if (!link || !barraEtapas || !barraEtapas.clientHeight) return;
    const caixa = barraEtapas.getBoundingClientRect();
    const alvo = link.getBoundingClientRect();
    const destino = {};
    if (alvo.top < caixa.top || alvo.bottom > caixa.bottom) {
      destino.top = alvo.top - caixa.top - (caixa.height - alvo.height) / 2;
    }
    if (alvo.left < caixa.left || alvo.right > caixa.right) {
      destino.left = alvo.left - caixa.left - (caixa.width - alvo.width) / 2;
    }
    if ("top" in destino || "left" in destino) {
      barraEtapas.scrollBy(Object.assign({ behavior: "smooth" }, destino));
    }
  }

  /* Só na tela, fora da impressão: o Relógio de Shulman e Humor e comportamento
     (os resultados de cada escala já saem na folha dela). */
  const FORA_DA_IMPRESSAO = ["dados", "shulman"];

  /* Etapas na ordem dos números do menu, para o relatório. */
  function secoesDoRelatorio() {
    const etapas = linksSecao
      .map(function (link) {
        return { id: link.dataset.secao, numero: Number(link.querySelector(".step-num").textContent) };
      })
      .filter(function (etapa) { return FORA_DA_IMPRESSAO.indexOf(etapa.id) === -1; })
      .sort(function (a, b) { return a.numero - b.numero; });
    /* Parte de uma etapa impressa noutro lugar (aparte: ex.: Teste das Trilhas abaixo do
       Stroop Test) entra logo depois da etapa indicada, ou no fim se ela não estiver no menu. */
    const lista = [];
    const pendentes = [];
    etapas.forEach(function (etapa) {
      const conteudo = etapa.id === "cornell" ? Cornell.relatorio()
        : Secoes.relatorio(etapa.id);
      if (conteudo) {
        conteudo.id = etapa.id;
        if (conteudo.blocos.length) lista.push(conteudo);
        if (conteudo.aparte) pendentes.push(Object.assign({ id: etapa.id }, conteudo.aparte));
      }
      for (let i = pendentes.length - 1; i >= 0; i--) {
        if (pendentes[i].depoisDe === etapa.id) lista.push(pendentes.splice(i, 1)[0]);
      }
    });
    return lista.concat(pendentes);
  }

  /* ---------- Dados para o relatório ---------- */

  function valor(id) {
    return document.getElementById(id).value.trim();
  }

  function coletarDados() {
    const idade = idadeNumero() === null ? "" : textoIdade(idadeNumero());
    return [
      ["Nome", valor("nome")],
      ["Idade", idade],
      ["Data de Nascimento", formatarData(campoNascimento.value)],
      ["Escolaridade", valor("escolaridade")],
      ["Profissão", valor("profissao")],
      ["Telefone", valor("telefone")],
      ["Médico solicitante", valor("medico-solicitante")],
      ["Endereço", valor("endereco")],
      ["História Patológica", valor("historia-patologica")],
      ["História Familiar", valor("historia-familiar")],
      ["Medicamentos em Uso", valor("medicamentos")],
      ["Informante", valor("informante")],
      ["Avaliações", valor("avaliacoes")]
    ];
  }

  /* As duas versões do site (main e claude/peaceful-bell-rui5px) gravam no mesmo banco:
     a numeração é a mesma nas duas (a 8 e a 9 são da claude/peaceful-bell-rui5px).
     Versão dos nomes dos campos (rascunho e backup .json). Ao renomear ou remover
     campos, suba a versão e converta os nomes antigos em migrarCampos. */
  const VERSAO_CAMPOS = 11;

  /* Converte campos salvos antes da versão 3:
     - Encaminhador virou Médico solicitante;
     - a aba Curva de aprendizagem virou RAVLT (com a coluna DP antes da Classificação);
     - saíram "Traumatismo craniano" (Resumo, item 14) e o TMR (Memória, linha 5);
     - a lista de Funções avaliadas mudou: volta ao padrão (tudo marcado).
     Antes da versão 4, GAI, GDS e BHS eram digitados em Humor e comportamento
     (linhas 4, 5 e 7); agora cada escala tem a própria aba.
     Na versão 5, o Stroop ganhou a coluna Referência (a 2ª): Média, Erros e Classificação
     passaram da coluna 2, 3 e 4 para 3, 4 e 5.
     Na versão 6, a escolaridade "Pós-graduação" virou "Pós-graduação / MBA".
     Na versão 7, a Fluência fonêmica ganhou a coluna Média (a 1ª): F, A, S e Classificação
     passaram uma coluna para a direita.
     Na versão 8, o escore do IQCODE passou para a aba MoCA (moca-iqcode); na versão 9,
     voltou para a aba IQCODE (iqcode-escore-escore). */
  function migrarCampos(campos) {
    const versao = Number(campos.versaoCampos) || 2;
    if (versao >= VERSAO_CAMPOS) return campos;
    const HUMOR_ANTIGO = { "humor-escalas-4": "gai-escore", "humor-escalas-5": "gds-escore", "humor-escalas-7": "bhs-escore" };
    const novos = {};
    Object.keys(campos).forEach(function (nome) {
      let novo = nome;
      let m;
      if (versao < 11 && (m = /^stroop-complementares-(.+)$/.exec(nome))) {
        /* Versão 11: os Testes complementares saíram do Stroop e foram para Funções executivas. */
        novo = "cerad-complementares-" + m[1];
      } else if (versao < 10 && (m = /^cerad-cerad-(\d+)-(\d+)(-manual)?$/.exec(nome))) {
        /* Versão 10: a Bateria do CERAD foi para o fim da Linguagem, só com a lista de
           palavras e a praxia construtiva (as linhas de fluência, Boston e MoCA saíram). */
        const linhaNova = { 5: 1, 6: 2, 9: 3, 7: 4, 8: 5 }[m[1]];
        if (!linhaNova) return;
        novo = "linguagem-cerad-" + linhaNova + "-" + m[2] + (m[3] || "");
      } else if (versao < 9 && nome === "moca-iqcode") {
        novo = "iqcode-escore-escore";
      } else if (versao < 7 && (m = /^linguagem-fonemica-(\d+)-(\d+)$/.exec(nome))) {
        novo = "linguagem-fonemica-" + m[1] + "-" + (Number(m[2]) + 1);
      } else if (versao < 5 && (m = /^stroop-fases-(\d+)-(\d+)$/.exec(nome)) && Number(m[2]) >= 2) {
        novo = "stroop-fases-" + m[1] + "-" + (Number(m[2]) + 1);
      } else if (versao < 4 && HUMOR_ANTIGO[nome]) {
        novo = HUMOR_ANTIGO[nome];
      } else if (versao >= 3) {
        /* Já está com os nomes da versão 3. */
      } else if (nome === "encaminhador") {
        novo = "medicoSolicitante";
      } else if (nome === "curva-analise") {
        novo = "ravlt-comentarios";
      } else if ((m = /^curva-ravlt-(\d+)-(\d+)$/.exec(nome))) {
        novo = "ravlt-tabela-" + m[1] + "-" + (m[2] === "3" ? "4" : m[2]);
      } else if ((m = /^resumo-fatores-(\d+)$/.exec(nome))) {
        const n = Number(m[1]);
        if (n === 14) return;
        if (n > 14) novo = "resumo-fatores-" + (n - 1);
      } else if (/^funcoes-lista-\d+$/.test(nome) || /^memoria-testes-5-/.test(nome)) {
        return;
      }
      novos[novo] = versao < 6 && nome === "escolaridade" && campos[nome] === "Pós-graduação"
        ? "Pós-graduação / MBA" : campos[nome];
    });
    return novos;
  }

  /* Campos editáveis (pelo atributo name), usados no backup .json. */
  function coletarCampos() {
    const campos = { versaoCampos: VERSAO_CAMPOS };
    Array.from(form.elements).forEach(function (el) {
      if (!el.name || el.readOnly) return;
      if (el.type === "radio") {
        if (!(el.name in campos)) campos[el.name] = "";
        if (el.checked) campos[el.name] = el.value;
      } else if (el.type === "checkbox") {
        campos[el.name] = el.checked;
      } else {
        campos[el.name] = el.value;
      }
    });
    return campos;
  }

  function preencherCampos(campos) {
    campos = migrarCampos(campos);
    form.reset();
    Array.from(form.elements).forEach(function (el) {
      if (!el.name || el.readOnly || !(el.name in campos)) return;
      const valorCampo = campos[el.name] == null ? "" : String(campos[el.name]);
      if (el.type === "radio") {
        el.checked = el.value === valorCampo;
        return;
      }
      if (el.type === "checkbox") {
        el.checked = campos[el.name] === true;
        return;
      }
      /* Mantém valores de listas que não existem mais nas opções. */
      if (el.tagName === "SELECT" && valorCampo &&
          !Array.from(el.options).some(function (o) { return o.value === valorCampo; })) {
        el.add(new Option(valorCampo, valorCampo));
      }
      el.value = valorCampo;
    });
    mascararTelefone();
    limparIdade();
    capitalizarNome();
    calcularIdade();
    atualizarTitulo();
    atualizarContadores();
    selects.forEach(atualizarSelect);
    Cornell.atualizar();
    Cornell.limparPendentes();
    Secoes.atualizar();
    atualizarEtapas();
  }

  function formularioPreenchido() {
    return Array.from(form.elements).some(function (el) {
      if (el.readOnly || !el.name) return false;
      if (el.type === "radio") return el.checked;
      if (el.type === "checkbox") return el.checked !== el.defaultChecked;
      if (el.defaultValue && el.value === el.defaultValue) return false;
      return el.value && el.value.trim() !== "";
    });
  }

  /* ---------- Acessibilidade ---------- */

  /* Toda área clicável ou campo mostra uma dica (title) ao passar o mouse. */
  function aplicarTitulos() {
    document.querySelectorAll("input, select, textarea, button, label").forEach(function (el) {
      if (el.title || el.type === "radio" || el.type === "file") return;
      let dica = "";
      if (el.tagName === "LABEL") {
        if (!el.querySelector("input")) return;
        dica = el.textContent.trim();
      } else if (el.tagName === "BUTTON") {
        dica = el.textContent.trim() || el.getAttribute("aria-label") || "";
      } else {
        dica = (el.labels && el.labels[0] ? el.labels[0].textContent.trim() : "") ||
          el.getAttribute("aria-label") || el.placeholder || "";
        if (dica && el.tagName === "SELECT") dica = "Escolha: " + dica;
        else if (dica && el.type !== "checkbox") dica = "Preencha: " + dica;
      }
      if (dica) el.title = dica.replace(/\s+/g, " ");
    });
  }

  /* Contador de caracteres nos textos longos ("120 / 700"), para o texto caber na folha.
     Também nos campos de uma linha marcados com "com-contador" (ex.: comentários dos testes
     complementares e domínios da Interpretação dos resultados). */
  const contadores = [];

  function criarContadores() {
    form.querySelectorAll("textarea[maxlength], input.com-contador[maxlength]").forEach(function (area) {
      const contador = document.createElement("span");
      contador.className = "contador" + (area.tagName === "INPUT" ? " contador-campo" : "");
      contador.setAttribute("aria-live", "polite");
      area.insertAdjacentElement("afterend", contador);
      contadores.push({ area: area, el: contador });
    });
    atualizarContadores();
  }

  function atualizarContadores() {
    contadores.forEach(function (c) {
      const usados = c.area.value.length;
      c.el.textContent = usados + " / " + c.area.maxLength + " caracteres";
      c.el.title = "Limite de caracteres para o texto caber na folha da impressão";
      c.el.classList.toggle("no-limite", usados >= c.area.maxLength);
    });
  }

  /* ---------- Eventos ---------- */

  Cornell.iniciar(form);
  Secoes.iniciar(form, {
    aviso: mostrarAviso,
    paciente: function () {
      return { nome: valor("nome"), idade: idadeNumero(), sexo: valor("sexo") };
    },
    origens: {
      cornell: function () {
        const r = Cornell.resultado();
        if (!r.respondidos) return null;
        const parcial = r.respondidos < r.totalItens;
        return {
          valor: String(r.total),
          texto: r.interpretacao + (parcial ? " (parcial)" : ""),
          nivel: r.total >= 12 ? "alto" : r.total >= 9 ? "medio" : "baixo"
        };
      }
    }
  });
  linksSecao.forEach(function (link) {
    link.insertAdjacentHTML("beforeend", ICONE_COMPLETA);
  });
  campoNascimento.max = hojeISO();
  selects.forEach(atualizarSelect);

  campoNascimento.addEventListener("change", calcularIdade);
  campoIdade.addEventListener("input", limparIdade);
  campoNome.addEventListener("input", capitalizarNome);
  ["input", "change"].forEach(function (tipo) {
    form.addEventListener(tipo, atualizarTitulo);
  });
  campoTelefone.addEventListener("input", mascararTelefone);
  selects.forEach(function (select) {
    select.addEventListener("change", function () { atualizarSelect(select); });
  });

  ["input", "change"].forEach(function (tipo) {
    form.addEventListener(tipo, function () {
      Secoes.atualizar();
      atualizarEtapas();
    });
  });
  atualizarEtapas();
  atualizarNavegacao();
  atualizarTitulo();
  criarContadores();
  aplicarTitulos();
  form.addEventListener("input", atualizarContadores);
  form.addEventListener("reset", function () { setTimeout(atualizarContadores); });

  linksSecao.forEach(function (link) {
    link.addEventListener("click", function (evento) {
      evento.preventDefault();
      mostrarSecao(link.dataset.secao);
    });
  });

  botaoAnterior.addEventListener("click", function () {
    mostrarSecao(ordem[ordem.indexOf(secaoAtual) - 1]);
  });

  botaoProxima.addEventListener("click", function () {
    mostrarSecao(ordem[ordem.indexOf(secaoAtual) + 1]);
  });

  document.getElementById("btn-topo").addEventListener("click", function () {
    window.scrollTo({ top: 0, behavior: "smooth" });
    campoNome.focus({ preventScroll: true });
  });

  /* O formulário não é enviado: o PDF sai pelo botão Concluir e Imprimir Avaliação. */
  form.addEventListener("submit", function (evento) {
    evento.preventDefault();
  });

  /* ENTER não baixa o relatório: só o clique em Concluir e Imprimir Avaliação gera o PDF.
     Nos textos longos o ENTER continua quebrando a linha, e nos outros botões
     (Próxima, Anterior...) continua funcionando. */
  form.addEventListener("keydown", function (evento) {
    if (evento.key !== "Enter") return;
    const alvo = evento.target;
    if (alvo.tagName === "TEXTAREA") return;
    if (alvo.tagName === "BUTTON" && alvo.type !== "submit") return;
    evento.preventDefault();
  });

  /* Ctrl+P (Cmd+P no Mac) imprime o relatório completo, e não a página do formulário.
     O PDF abre numa nova aba já com a janela de impressão. Se a impressão for aberta
     pelo menu do navegador, o CSS (@media print) mostra só um aviso. */
  function imprimirRelatorio() {
    let endereco;
    try {
      endereco = Relatorio.gerarPdf(coletarDados(), valor("nome"), secoesDoRelatorio(), { imprimir: true, situacao: situacaoArquivo() });
    } catch (erro) {
      console.error(erro);
      mostrarAviso("Não foi possível abrir a impressão. Tente novamente.");
      return;
    }
    if (!window.open(endereco, "_blank")) {
      mostrarAviso("O navegador bloqueou a nova aba. Permita pop-ups para imprimir com Ctrl+P ou use Concluir e Imprimir Avaliação.");
    }
  }

  document.addEventListener("keydown", function (evento) {
    if ((evento.ctrlKey || evento.metaKey) && !evento.altKey && !evento.shiftKey &&
        evento.key.toLowerCase() === "p") {
      evento.preventDefault();
      imprimirRelatorio();
    }
  });

  /* Esvazia o formulário. A avaliação anterior continua salva no banco. */
  function esvaziarFormulario() {
    trocas++;
    form.reset();
    selects.forEach(atualizarSelect);
    atualizarTitulo();
    atualizarContadores();
    Cornell.atualizar();
    Cornell.limparPendentes();
    Secoes.atualizar();
    atualizarEtapas();
    definirAvaliacao(null, "em_andamento");
    conteudoSalvo = null;
    secaoSalva = null;
    definirSomenteLeitura(false);
    alterado = false;
    marcarStatusSalvo("");
    mostrarSecao("dados");
  }

  const arquivoBackup = document.getElementById("arquivo-backup");

  /* Carregar arquivo: o botão fica só no Início (painel.js chama esta função). */
  function escolherArquivo() {
    arquivoBackup.value = "";
    arquivoBackup.click();
  }

  arquivoBackup.addEventListener("change", function () {
    const arquivo = arquivoBackup.files[0];
    if (!arquivo) return;
    const leitor = new FileReader();
    leitor.onload = function () {
      let campos;
      try {
        campos = Relatorio.lerBackup(leitor.result);
      } catch (erro) {
        mostrarAviso(erro.message);
        return;
      }
      /* O arquivo vira uma avaliação nova no banco; a que estava aberta continua salva. */
      terminarGravacao().then(function () {
        trocas++;
        preencherCampos(campos);
        definirAvaliacao(null, "em_andamento");
        conteudoSalvo = null;
        secaoSalva = null;
        definirSomenteLeitura(false);
        mostrarSecao("dados");
        marcarAlterado();
        /* O painel abre o formulário (o arquivo também pode vir do atalho do Início). */
        document.dispatchEvent(new CustomEvent("avaliacao-carregada"));
        mostrarAviso("Arquivo carregado. Você já pode editar os campos.");
        campoNome.focus();
      }).catch(function () { /* cancelado */ });
    };
    leitor.onerror = function () {
      mostrarAviso("Não foi possível ler o arquivo.");
    };
    leitor.readAsText(arquivo, "UTF-8");
  });

  /* ---------- Banco de dados (Firestore) ----------
     Cada avaliação é um documento em "avaliacoes". O formulário salva sozinho
     pouco depois de cada alteração. O banco só é usado depois do login (painel.js). */

  let bancoAtivo = false;
  let avaliacaoId = null;
  let statusAvaliacao = "em_andamento";
  let responsavelNome = "";
  let alterado = false;
  let salvando = null;
  /* Conteúdo (campos) como está no banco, e a etapa salva. Só abrir a avaliação, trocar de
     etapa ou clicar em Próxima não muda a data da última alteração: ela só muda quando o
     conteúdo muda (pelo menos um caractere ou uma marcação). null = desconhecido. */
  let conteudoSalvo = null;
  let secaoSalva = null;

  function assinatura(campos) {
    return JSON.stringify(campos || coletarCampos());
  }

  /* Depois de abrir a avaliação do banco: o que está na tela é o que está salvo. */
  function marcarConteudoSalvo(secao) {
    conteudoSalvo = assinatura();
    secaoSalva = secao || null;
  }
  /* Conta as trocas de avaliação no formulário (nova, abrir, carregar arquivo). Uma leitura
     do banco que chega depois de uma troca é ignorada, para não preencher o formulário
     novo com os dados da avaliação anterior. */
  let trocas = 0;
  let timerBanco = null;
  const statusSalvo = document.getElementById("status-salvo");

  function marcarStatusSalvo(texto, erro) {
    statusSalvo.textContent = texto;
    statusSalvo.classList.toggle("erro", !!erro);
  }

  function definirAvaliacao(id, status) {
    avaliacaoId = id;
    statusAvaliacao = status || "em_andamento";
  }

  /* ---------- Somente leitura (Avaliações Concluídas > Visualizar) ----------
     As etapas ficam travadas (inert) e nada é gravado até clicar em Editar avaliação. */
  let somenteLeitura = false;
  const avisoLeitura = document.getElementById("aviso-leitura");

  function definirSomenteLeitura(ligar) {
    somenteLeitura = !!ligar;
    document.body.classList.toggle("somente-leitura", somenteLeitura);
    secoes.forEach(function (secao) { secao.inert = somenteLeitura; });
    avisoLeitura.hidden = !somenteLeitura;
  }

  document.getElementById("btn-liberar-edicao").addEventListener("click", function () {
    definirSomenteLeitura(false);
    gravarRascunho();
    mostrarAviso("Edição liberada. As alterações são salvas sozinhas.");
  });

  function horaAgora() {
    const d = new Date();
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  /* Grava o que mudou. Se já houver uma gravação em curso, espera e grava depois. */
  function gravarNoBanco() {
    clearTimeout(timerBanco);
    if (!bancoAtivo) return Promise.resolve();
    if (salvando) return salvando.then(gravarNoBanco);
    if (!alterado) return Promise.resolve();
    if (!avaliacaoId && !formularioPreenchido()) return Promise.resolve();
    alterado = false;
    const status = statusCalculado();
    const dados = { paciente: valor("nome"), campos: coletarCampos(), secao: secaoAtual, status: status };
    const assinaturaAtual = assinatura(dados.campos);
    /* Conteúdo igual ao do banco: não mexe na data da última alteração. Se só a etapa
       aberta mudou, grava só a etapa. */
    if (avaliacaoId && conteudoSalvo === assinaturaAtual) {
      if (secaoAtual === secaoSalva) return Promise.resolve();
      const secao = secaoAtual;
      salvando = Banco.salvarSecao(avaliacaoId, secao)
        .then(function () { secaoSalva = secao; })
        .catch(function (erro) { console.warn("Etapa aberta:", erro); })
        .then(function () { salvando = null; });
      return salvando;
    }
    marcarStatusSalvo("Salvando…");
    salvando = Banco.salvarAvaliacao(avaliacaoId, dados, responsavelNome)
      .then(function (id) {
        definirAvaliacao(id, status);
        conteudoSalvo = assinaturaAtual;
        secaoSalva = dados.secao;
        marcarStatusSalvo("Salvo às " + horaAgora());
      })
      .catch(function (erro) {
        console.error(erro);
        alterado = true;
        marcarStatusSalvo("Não salvo", true);
        mostrarAviso("Não foi possível salvar no banco: " + Banco.mensagemErro(erro));
      })
      .then(function () {
        salvando = null;
        gravarRascunho();
      });
    return salvando;
  }

  function marcarAlterado() {
    if (somenteLeitura) return;
    alterado = true;
    if (!bancoAtivo) return;
    clearTimeout(timerBanco);
    timerBanco = setTimeout(gravarNoBanco, 1500);
  }

  /* Antes de trocar de avaliação: grava o que falta. Se não der, pergunta se descarta. */
  function terminarGravacao() {
    return gravarNoBanco().then(function () {
      if (bancoAtivo && alterado && formularioPreenchido() &&
          !window.confirm("As últimas alterações não foram salvas no banco. Continuar mesmo assim?")) {
        return Promise.reject(new Error("cancelado"));
      }
    });
  }

  ["input", "change"].forEach(function (tipo) { form.addEventListener(tipo, marcarAlterado); });
  /* Botões das escalas (ex.: Marcar restantes como Ausente) e troca de etapa. */
  form.addEventListener("click", function (evento) {
    if (evento.target.closest("button")) setTimeout(marcarAlterado);
  });
  linksSecao.forEach(function (el) {
    el.addEventListener("click", function () { if (avaliacaoId) marcarAlterado(); });
  });

  /* ---------- Rascunho no navegador ----------
     Guarda o formulário aberto (e o id dele no banco) no localStorage, para voltar
     onde parou ao recarregar a página. É apagado ao sair do sistema. */

  const CHAVE_RASCUNHO = "avaliacao-neuropsicologica-rascunho";
  let timerRascunho = null;
  let encerrado = false;

  function gravarRascunho() {
    clearTimeout(timerRascunho);
    if (encerrado) return;
    try {
      localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify({
        campos: coletarCampos(),
        secao: secaoAtual,
        avaliacaoId: avaliacaoId,
        status: statusAvaliacao,
        somenteLeitura: somenteLeitura,
        alterado: alterado
      }));
    } catch (erro) {
      console.warn("Não foi possível salvar o rascunho.", erro);
    }
  }

  function salvarRascunho() {
    clearTimeout(timerRascunho);
    timerRascunho = setTimeout(gravarRascunho, 400);
  }

  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_RASCUNHO) || "null");
    if (salvo && salvo.campos) {
      preencherCampos(salvo.campos);
      definirAvaliacao(salvo.avaliacaoId || null, salvo.status);
      definirSomenteLeitura(salvo.somenteLeitura === true && !!salvo.avaliacaoId);
      /* Rascunho antigo (de antes do banco) ou com alterações não enviadas: envia no login. */
      alterado = salvo.alterado === true || (!salvo.avaliacaoId && formularioPreenchido());
      const secaoSalva = salvo.secao === "curva" ? "ravlt" : salvo.secao;
      if (secaoSalva && ordem.indexOf(secaoSalva) !== -1) mostrarSecao(secaoSalva);
    }
  } catch (erro) {
    console.warn("Não foi possível carregar o rascunho.", erro);
  }

  ["input", "change"].forEach(function (tipo) { form.addEventListener(tipo, salvarRascunho); });
  document.addEventListener("click", salvarRascunho);
  /* Ao sair ou trocar de aba do navegador, grava na hora. */
  window.addEventListener("pagehide", function () {
    gravarRascunho();
    gravarNoBanco();
  });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState !== "hidden") return;
    gravarRascunho();
    gravarNoBanco();
  });

  /* Avisa antes de fechar a página se ainda houver algo para gravar no banco. */
  window.addEventListener("beforeunload", function (evento) {
    if (bancoAtivo && (salvando || (alterado && formularioPreenchido()))) {
      gravarNoBanco();
      evento.preventDefault();
      evento.returnValue = "";
    }
  });

  /* Coloca outros campos no formulário só para calcular algo (relatório, status) e depois
     volta o formulário como estava. */
  function comVariosCampos(itens, fazer) {
    const anterior = {
      campos: coletarCampos(), id: avaliacaoId, status: statusAvaliacao,
      secao: secaoAtual, alterado: alterado
    };
    try {
      return itens.map(function (item) {
        preencherCampos(item.campos || {});
        return fazer(item);
      });
    } finally {
      preencherCampos(anterior.campos);
      definirAvaliacao(anterior.id, anterior.status);
      alterado = anterior.alterado;
      mostrarSecao(anterior.secao, true);
    }
  }

  function comCampos(campos, fazer) {
    return comVariosCampos([{ campos: campos }], function () { return fazer(); })[0];
  }

  /* Gera o PDF de outra avaliação (campos) só com as páginas escolhidas (ids; sem ids, todas). */
  function pdfDasPaginas(campos, ids, opcoes) {
    return comCampos(campos || {}, function () {
      let lista = secoesDoRelatorio();
      let semDados = false;
      if (ids) {
        semDados = ids.indexOf("dados") === -1;
        lista = lista.filter(function (secao) { return ids.indexOf(secao.id) !== -1; });
      }
      return Relatorio.gerarPdf(coletarDados(), valor("nome"), lista,
        Object.assign({ semDados: semDados, situacao: situacaoArquivo() }, opcoes));
    });
  }

  /* Avaliações já conferidas nesta sessão (id + data da última alteração). */
  const statusConferido = {};

  function corrigirStatus(id, atual, certo) {
    if (!id || certo === (atual || "em_andamento")) return;
    if (id === avaliacaoId) statusAvaliacao = certo;
    Banco.marcarStatus(id, certo).catch(function (erro) { console.warn("Status da avaliação:", erro); });
  }

  /* ---------- Ligação com o painel (painel.js) ---------- */

  window.Formulario = {
    escolherArquivo: escolherArquivo,
    /* Depois do login: liga o salvamento e atualiza o formulário aberto com o que está no banco. */
    ativarBanco: function (nome) {
      responsavelNome = nome || "";
      bancoAtivo = true;
      if (alterado) {
        gravarNoBanco();
      } else if (avaliacaoId) {
        const troca = trocas;
        const id = avaliacaoId;
        const mesmaAvaliacao = function () {
          return !alterado && troca === trocas && avaliacaoId === id;
        };
        Banco.abrirAvaliacao(id)
          .then(function (dados) {
            if (!mesmaAvaliacao()) return;
            preencherCampos(dados.campos || {});
            definirAvaliacao(dados.id, dados.status);
            marcarConteudoSalvo(dados.secao);
            gravarRascunho();
          })
          .catch(function (erro) {
            /* Apagada no banco: o que está na tela vira uma avaliação nova. */
            if (erro && erro.code === "not-found" && mesmaAvaliacao()) {
              definirAvaliacao(null, "em_andamento");
              conteudoSalvo = null;
              marcarAlterado();
            }
          });
      }
    },
    definirResponsavel: function (nome) {
      responsavelNome = nome || "";
    },
    idAtual: function () {
      return avaliacaoId;
    },
    /* Grava agora o que ainda estiver esperando. */
    salvar: function () {
      return gravarNoBanco();
    },
    nova: function () {
      return terminarGravacao().then(function () {
        esvaziarFormulario();
        gravarRascunho();
      });
    },
    /* opcoes.somenteLeitura: abre travada (Avaliações Concluídas > Visualizar). */
    abrir: function (id, opcoes) {
      const leitura = !!(opcoes && opcoes.somenteLeitura);
      if (id === avaliacaoId) {
        definirSomenteLeitura(leitura);
        gravarRascunho();
        return Promise.resolve();
      }
      let troca;
      return terminarGravacao()
        .then(function () {
          troca = ++trocas;
          return Banco.abrirAvaliacao(id);
        })
        .then(function (dados) {
          /* Outra ação trocou o formulário enquanto a avaliação carregava. */
          if (troca !== trocas) throw new Error("cancelado");
          preencherCampos(dados.campos || {});
          definirAvaliacao(dados.id, dados.status);
          marcarConteudoSalvo(dados.secao);
          definirSomenteLeitura(leitura);
          alterado = false;
          marcarStatusSalvo("");
          mostrarSecao(leitura ? "dados" : ordem.indexOf(dados.secao) !== -1 ? dados.secao : "dados");
          corrigirStatus(dados.id, dados.status, statusCalculado());
          gravarRascunho();
        });
    },
    /* Avaliação excluída pelo histórico: se estiver aberta no formulário, esvazia
       (senão o salvamento automático a gravaria de novo). */
    esquecer: function (id) {
      if (id !== avaliacaoId) return;
      clearTimeout(timerBanco);
      esvaziarFormulario();
      gravarRascunho();
    },
    /* Mostra (ou devolve) o cabeçalho da etapa na barra do topo. */
    exibirCabecalho: function (visivel) {
      cabecalhoVisivel = !!visivel;
      levarCabecalho();
    },
    /* Avaliações Concluídas: baixa o PDF e o .json de uma avaliação salva sem trocar a que
       está aberta. */
    baixarArquivos: function (id) {
      return gravarNoBanco()
        .then(function () { return Banco.abrirAvaliacao(id); })
        .then(function (dados) {
          comCampos(dados.campos || {}, function () {
            const situacao = situacaoArquivo();
            const nome = valor("nome");
            Relatorio.gerarPdf(coletarDados(), nome, secoesDoRelatorio(), { situacao: situacao });
            Relatorio.gerarBackup(coletarCampos(), nome, situacao);
          });
        });
    },
    /* Concluir e Imprimir Avaliação: conclui a avaliação aberta, grava e abre a impressão com
       todas as páginas. Com etapas incompletas, pergunta antes. Devolve false se a pessoa
       cancelar. */
    concluirEImprimir: function () {
      if (!somenteLeitura && !campoFinalizada.checked) {
        const faltam = ordem.filter(function (id) { return !etapaCompleta(id); }).map(nomeEtapa);
        if (faltam.length && !window.confirm(
          "Ainda há etapas incompletas: " + faltam.join(", ") + ".\n\nConcluir a avaliação mesmo assim?")) {
          return false;
        }
        campoFinalizada.checked = true;
        campoReaberta.checked = false;
        alterado = true;
        gravarRascunho();
        gravarNoBanco();
        mostrarAviso("Avaliação concluída.");
      }
      imprimirRelatorio();
      return true;
    },
    /* Avaliações Concluídas > Marcar como pendente: volta a avaliação para as Pendentes
       (desfaz o Concluir e não conta as etapas 100% até concluir de novo). */
    marcarPendente: function (id) {
      return gravarNoBanco()
        .then(function () { return Banco.abrirAvaliacao(id); })
        .then(function (dados) {
          const campos = Object.assign({}, dados.campos || {}, { finalizada: false, reaberta: true });
          return Banco.salvarAvaliacao(id, { campos: campos, status: "em_andamento" }, responsavelNome)
            .then(function () {
              /* Aberta no formulário: atualiza também (e destrava, se estava só para leitura). */
              if (id !== avaliacaoId) return;
              campoFinalizada.checked = false;
              campoReaberta.checked = true;
              definirAvaliacao(id, "em_andamento");
              marcarConteudoSalvo(dados.secao);
              definirSomenteLeitura(false);
              gravarRascunho();
            });
        });
    },
    /* Páginas que saem no relatório desta avaliação (para escolher o que imprimir). */
    paginas: function (campos) {
      return comCampos(campos || {}, function () {
        /* Uma etapa com parte aparte (Trilhas) aparece uma vez só. */
        const vistas = {};
        return [{ id: "dados", titulo: "Dados do paciente" }].concat(secoesDoRelatorio().filter(function (secao) {
          if (vistas[secao.id]) return false;
          vistas[secao.id] = true;
          return true;
        }).map(function (secao) {
          return { id: secao.id, titulo: nomeEtapa(secao.id) };
        }));
      });
    },
    /* Abre a impressão do navegador (como o Ctrl+P), sem baixar o PDF. ids: as páginas
       escolhidas (sem ids, todas). Devolve false se o navegador bloquear a nova aba. */
    imprimir: function (campos, ids) {
      return !!window.open(pdfDasPaginas(campos, ids, { imprimir: true }), "_blank");
    },
    /* Confere o status das avaliações da lista pelos campos salvos (todas as etapas 100% =
       Concluída) e corrige no banco as que estiverem erradas. Devolve a lista corrigida. */
    conferirStatus: function (lista) {
      const conferir = lista.filter(function (av) {
        const quando = av.atualizadoEm && av.atualizadoEm.toMillis ? av.atualizadoEm.toMillis() : "";
        const chave = av.id + "@" + quando;
        if (statusConferido[chave]) return false;
        statusConferido[chave] = true;
        return !!av.campos;
      });
      if (conferir.length) {
        comVariosCampos(conferir, function (av) {
          const certo = statusCalculado();
          if (certo !== (av.status || "em_andamento")) {
            corrigirStatus(av.id, av.status, certo);
            av.status = certo;
          }
        });
      }
      return lista;
    },
    /* Ao sair do sistema: grava o que falta e apaga o rascunho deste navegador. */
    encerrar: function () {
      return gravarNoBanco().then(function () {
        bancoAtivo = false;
        encerrado = true;
        clearTimeout(timerRascunho);
        try { localStorage.removeItem(CHAVE_RASCUNHO); } catch (erro) { /* sem acesso */ }
      });
    },
    mostrarAviso: mostrarAviso
  };
})();
