/* Monta as etapas descritas em definicoes.js: tela, cálculos e conteúdo do relatório. */

const Secoes = (function () {
  let form = null;
  let contexto = { paciente: function () { return {}; }, origens: {} };
  const secoes = [];
  const porId = {};

  /* Limites de caracteres para cada texto caber na folha da impressão. */
  const LIMITE_TEXTO = 600;
  const LIMITE_TEXTO_ALTO = 1500;
  const LIMITE_CAMPO = 120;
  const LIMITE_CELULA = 30;

  /* ---------- Utilidades ---------- */

  function criar(tag, classe, texto) {
    const el = document.createElement(tag);
    if (classe) el.className = classe;
    if (texto !== undefined && texto !== null && texto !== "") el.textContent = texto;
    return el;
  }

  /* Grade das tabelas da tela: todas ocupam a largura da aba e cada tipo de coluna tem
     sempre a mesma largura (style.css, .tabela-grade), então as colunas de tabelas
     diferentes ficam alinhadas umas com as outras. A primeira coluna (rótulos) é uma
     porcentagem e a última ocupa o que sobra. Larguras mínimas (px) para a rolagem
     lateral em telas estreitas. */
  const LARGURA_COLUNA = { rotulo: 220, valor: 128, estreita: 84, mini: 72, calc: 104, classe: 244, incapaz: 180, larga: 180, faixa: 160, texto: 240 };

  function gradeColunas(tabela, tipos) {
    const colgroup = criar("colgroup");
    let minimo = 0;
    tipos.forEach(function (tipo, i) {
      const ultima = i === tipos.length - 1 && i > 0;
      colgroup.appendChild(criar("col", "col-" + (ultima ? "resto" : tipo)));
      minimo += LARGURA_COLUNA[tipo] || 0;
    });
    tabela.classList.add("tabela-grade");
    tabela.style.minWidth = minimo + "px";
    tabela.insertBefore(colgroup, tabela.firstChild);
  }

  /* Tipo de coluna de uma tabela, para a grade. */
  function tipoColuna(coluna) {
    if (coluna.tipo === "classe") return "classe";
    if (coluna.mini) return "mini";
    if (coluna.estreita) return "estreita";
    if (coluna.larga) return "larga";
    if (coluna.tipo === "calculo" || coluna.tipo === "fixo" || coluna.tipo === "referencia") return "calc";
    return "valor";
  }

  function valorDe(nome) {
    const el = form.elements.namedItem(nome);
    if (!el) return "";
    if (el instanceof RadioNodeList) return el.value;
    if (el.type === "checkbox") return el.checked;
    return el.value.trim();
  }

  /* Deixa só dígitos, vírgula e ponto; com negativos, mantém um "-" no começo. */
  function limparNumero(texto, negativos) {
    const sinal = negativos && /^\s*-/.test(texto) ? "-" : "";
    return sinal + texto.replace(/[^\d.,]/g, "");
  }

  function numero(texto) {
    if (texto === "" || texto === null || texto === undefined) return null;
    const n = Number(String(texto).replace(",", "."));
    return isFinite(n) ? n : null;
  }

  /* Opção em formato de pílula (mesmo visual da Escala Cornell). */
  function pilula(nome, valor, rotulo, pontos, dica) {
    const label = criar("label", "opcao");
    label.title = dica || rotulo;
    const radio = criar("input", "opcao-radio");
    radio.type = "radio";
    radio.name = nome;
    radio.value = valor;
    label.appendChild(radio);
    const caixa = criar("span", "opcao-caixa");
    caixa.appendChild(criar("span", "opcao-texto", rotulo));
    if (pontos !== null && pontos !== undefined) {
      caixa.appendChild(criar("span", "opcao-pontos", String(pontos)));
      label.title = (dica || rotulo) + " (" + pontos + (pontos === 1 ? " ponto)" : " pontos)");
    }
    label.appendChild(caixa);
    return label;
  }

  /* Os textos da impressão podem ter marcas (*inglês* em itálico, __sublinhado__);
     na tela elas não aparecem. */
  function semMarcas(texto) {
    return String(texto).replace(/\*([^*]+)\*/g, "$1").replace(/__([^_]+)__/g, "$1");
  }

  /* Tempo na impressão com aspas duplas no fim (ex.: 10"). */
  function comAspas(valor) {
    return /^\d+([.,]\d+)?$/.test(String(valor).trim()) ? String(valor).trim() + '"' : valor;
  }

  function selo(el, texto, nivel) {
    el.textContent = texto;
    el.hidden = !texto;
    el.classList.remove("nivel-baixo", "nivel-medio", "nivel-alto");
    if (nivel) el.classList.add("nivel-" + nivel);
  }

  /* Não deixa digitar valor acima do máximo (ex.: escore máximo do MoCA). */
  /* Valor acima do máximo (ex.: escore máximo do MoCA): circula o campo em vermelho,
     avisa e não usa o valor nos cálculos até ser corrigido. */
  function acimaDoMaximo(valor, maximo) {
    const n = numero(valor);
    return maximo !== undefined && n !== null && (n > maximo || n < 0);
  }

  function limitarMaximo(input, maximo, rotulo) {
    const aviso = criar("span", "campo-erro", "Valor acima do permitido (máximo " + maximo + ").");
    aviso.hidden = true;
    function conferir(avisar) {
      const invalido = acimaDoMaximo(input.value, maximo);
      if (!aviso.isConnected && input.parentNode) input.insertAdjacentElement("afterend", aviso);
      input.classList.toggle("invalido", invalido);
      input.setAttribute("aria-invalid", String(invalido));
      aviso.hidden = !invalido;
      if (invalido && avisar && contexto.aviso) {
        contexto.aviso("O valor de " + rotulo + " está acima do permitido (máximo " + maximo + "). Insira outro valor.");
      }
    }
    input.addEventListener("input", function () { conferir(true); });
    input.addEventListener("change", function () { conferir(false); });
    form.addEventListener("reset", function () { setTimeout(function () { conferir(false); }); });
    input.conferirMaximo = conferir;
  }

  /* ---------- Blocos ---------- */

  /* Itens com as mesmas opções para todos (Resumo, Pfeffer, IQCODE). */
  function blocoOpcoes(secao, b) {
    /* "chave" é o fim do nome do campo. Os itens comuns usam a posição (1, 2, 3...); um item
       com "chave" própria (ex.: Sexo feminino do Resumo) não muda o nome dos outros, para as
       avaliações já salvas continuarem abrindo certo. Item com "mostrarSe" só aparece (e só
       conta) quando a condição vale para o paciente; a numeração na tela e na impressão
       acompanha os itens visíveis. */
    let posicao = 0;
    const itens = b.itens.map(function (item) {
      const objeto = typeof item === "string" ? { texto: item } : item;
      return {
        chave: objeto.chave || String(++posicao),
        texto: objeto.texto,
        opcoes: objeto.opcoes || b.opcoes,
        mostrarSe: objeto.mostrarSe || null,
        automatico: objeto.automatico || null,
        sempreNaImpressao: !!objeto.sempreNaImpressao,
        ultimoAuto: ""
      };
    });
    /* Escala com imprimirVazia: na impressão saem todos os itens, os sem resposta em branco. */
    const todosNaImpressao = !!secao.def.imprimirVazia;

    function nome(chave) {
      return secao.id + "-" + b.id + "-" + chave;
    }

    function visiveis() {
      const p = contexto.paciente();
      return itens.filter(function (item) { return !item.mostrarSe || item.mostrarSe(p); });
    }

    function resposta(item) {
      const v = valorDe(nome(item.chave));
      return item.opcoes.find(function (o) { return o.valor === v; }) || null;
    }

    const linhasTela = [];

    return {
      montar: function (container) {
        const lista = criar("div", "escala");
        itens.forEach(function (item, i) {
          const linha = criar("div", "escala-item" + (b.empilhado ? " empilhado" : ""));
          linha.setAttribute("role", "radiogroup");
          linha.setAttribute("aria-labelledby", nome(item.chave) + "-texto");
          const texto = criar("p", "escala-texto");
          texto.id = nome(item.chave) + "-texto";
          const numero = criar("span", "escala-num", String(i + 1));
          texto.appendChild(numero);
          texto.appendChild(document.createTextNode(item.texto));
          linha.appendChild(texto);

          const opcoes = criar("div", "escala-opcoes");
          if (!b.empilhado) opcoes.style.setProperty("--colunas", item.opcoes.length);
          item.opcoes.forEach(function (o) {
            const pontos = b.mostrarPontos && !o.semPontos ? o.pontos : null;
            opcoes.appendChild(pilula(nome(item.chave), o.valor, o.rotulo, pontos,
              item.texto + ": " + o.rotulo));
          });
          linha.appendChild(opcoes);
          lista.appendChild(linha);
          linhasTela.push({ item: item, el: linha, numero: numero });
        });
        container.appendChild(lista);
      },
      /* Mostra ou esconde os itens condicionais e renumera. Itens com "automatico" (ex.:
         Sexo feminino) são marcados pelos dados do paciente: quando o valor calculado muda
         ou quando o item ainda está sem resposta (o profissional pode trocar depois). */
      atualizar: function () {
        const p = contexto.paciente();
        itens.forEach(function (item) {
          if (!item.automatico) return;
          const auto = item.automatico(p) || "";
          if (auto && (auto !== item.ultimoAuto || !valorDe(nome(item.chave)))) {
            const radio = form.querySelector('input[name="' + nome(item.chave) + '"][value="' + auto + '"]');
            if (radio) radio.checked = true;
          }
          item.ultimoAuto = auto;
        });
        const lista = visiveis();
        linhasTela.forEach(function (l) {
          const posicaoVisivel = lista.indexOf(l.item);
          l.el.hidden = posicaoVisivel === -1;
          if (posicaoVisivel !== -1) l.numero.textContent = String(posicaoVisivel + 1);
        });
      },
      pontuacao: function () {
        let total = 0;
        let respondidos = 0;
        const lista = visiveis();
        lista.forEach(function (item) {
          const r = resposta(item);
          if (!r) return;
          respondidos++;
          total += r.pontos || 0;
        });
        return { total: total, respondidos: respondidos, totalItens: lista.length };
      },
      preenchido: function () {
        return visiveis().some(function (item) { return resposta(item); });
      },
      completo: function () {
        return visiveis().every(function (item) { return resposta(item); });
      },
      relatorio: function () {
        const linhas = [];
        visiveis().forEach(function (item, i) {
          const r = resposta(item);
          if (!r) {
            if (!todosNaImpressao && !item.sempreNaImpressao) return;
            const vazia = [i + 1, item.texto, ""];
            if (b.mostrarPontos) vazia.push("");
            linhas.push(vazia);
            return;
          }
          const linha = [i + 1, item.texto, r.rotulo];
          if (b.mostrarPontos) linha.push(r.semPontos ? "—" : r.pontos);
          linhas.push(linha);
        });
        if (!linhas.length) return [];
        const cabecalho = ["Nº", b.colunaItem || "Item", "Resposta"];
        if (b.mostrarPontos) cabecalho.push("Pontos");
        return [{
          tipo: "tabela",
          cabecalho: cabecalho,
          linhas: linhas,
          estilos: { 0: { cellWidth: 12, halign: "center" }, 2: { cellWidth: 50 }, 3: { cellWidth: 21, halign: "center" } }
        }];
      }
    };
  }

  /* Cada item com suas próprias descrições (Escala de Katz).
     As classes levam o nome da aba (ex.: "katz-opcao", "katz-opcao-caixa"). */
  function blocoEscolhas(secao, b) {
    const classe = secao.id;

    function nome(n) {
      return secao.id + "-" + b.id + "-" + n;
    }

    function resposta(i) {
      const v = Number(valorDe(nome(i + 1)));
      const item = b.itens[i];
      if (!v || !item.opcoes[v - 1]) return null;
      return { texto: item.opcoes[v - 1], pontos: item.pontos[v - 1] };
    }

    return {
      montar: function (container) {
        b.itens.forEach(function (item, i) {
          const grupo = criar("div", classe + "-item");
          grupo.setAttribute("role", "radiogroup");
          grupo.setAttribute("aria-labelledby", nome(i + 1) + "-texto");
          const titulo = criar("p", "escala-texto");
          titulo.id = nome(i + 1) + "-texto";
          titulo.appendChild(criar("span", "escala-num", String(i + 1)));
          titulo.appendChild(document.createTextNode(item.titulo));
          grupo.appendChild(titulo);

          const opcoes = criar("div", classe + "-opcoes");
          item.opcoes.forEach(function (texto, j) {
            const label = criar("label", classe + "-opcao");
            label.title = item.titulo + ": " + texto + " (" + b.rotulosPontos[item.pontos[j]] + ")";
            const radio = criar("input", "opcao-radio");
            radio.type = "radio";
            radio.name = nome(i + 1);
            radio.value = String(j + 1);
            label.appendChild(radio);
            const caixa = criar("span", classe + "-opcao-caixa");
            caixa.appendChild(criar("span", classe + "-opcao-texto", texto));
            /* Independente / Dependente: só na tela. */
            caixa.appendChild(criar("span", classe + "-classificacao", b.rotulosPontos[item.pontos[j]]));
            label.appendChild(caixa);
            opcoes.appendChild(label);
          });
          grupo.appendChild(opcoes);
          container.appendChild(grupo);
        });
      },
      pontuacao: function () {
        let total = 0;
        let respondidos = 0;
        b.itens.forEach(function (item, i) {
          const r = resposta(i);
          if (!r) return;
          respondidos++;
          total += r.pontos;
        });
        return { total: total, respondidos: respondidos, totalItens: b.itens.length };
      },
      preenchido: function () {
        return b.itens.some(function (item, i) { return resposta(i); });
      },
      completo: function () {
        return b.itens.every(function (item, i) { return resposta(i); });
      },
      /* Na impressão sai como a folha de papel: todas as descrições de cada área,
         com a assinalada marcada. */
      relatorio: function () {
        if (!this.preenchido() && !secao.def.imprimirVazia) return [];
        return [{
          tipo: "escolhas",
          introducao: b.introducao || "",
          itens: b.itens.map(function (item, i) {
            return {
              numero: i + 1,
              titulo: item.titulo,
              opcoes: item.opcoes,
              marcada: Number(valorDe(nome(i + 1))) - 1
            };
          })
        }];
      }
    };
  }

  /* Lista de marcar (Funções avaliadas). */
  function blocoChecklist(secao, b) {
    function nome(n) {
      return secao.id + "-" + b.id + "-" + n;
    }

    function marcados() {
      const lista = b.itens.filter(function (item, i) { return valorDe(nome(i + 1)) === true; });
      if (b.outros) {
        valorDe(nome("outros")).split("\n").forEach(function (linha) {
          if (linha.trim()) lista.push(linha.trim());
        });
      }
      return lista;
    }

    return {
      montar: function (container) {
        const grade = criar("div", "checklist");
        b.itens.forEach(function (item, i) {
          const label = criar("label", "check");
          label.title = "Marcar ou desmarcar: " + item;
          const caixa = criar("input", "check-caixa");
          caixa.type = "checkbox";
          caixa.name = nome(i + 1);
          caixa.value = "sim";
          caixa.defaultChecked = true;
          label.appendChild(caixa);
          label.appendChild(criar("span", "check-texto", item));
          grade.appendChild(label);
        });
        container.appendChild(grade);

        if (b.outros) {
          const campo = criar("div", "field");
          const label = criar("label", "label", b.outros);
          label.htmlFor = nome("outros");
          const area = criar("textarea", "input textarea short");
          area.id = nome("outros");
          area.name = nome("outros");
          area.placeholder = "Uma por linha";
          area.maxLength = 300;
          campo.appendChild(label);
          campo.appendChild(area);
          container.appendChild(campo);
        }
      },
      preenchido: function () {
        return marcados().length > 0;
      },
      completo: function () {
        return marcados().length > 0;
      },
      relatorio: function () {
        const lista = marcados();
        return lista.length ? [{ tipo: "lista", itens: lista, preencherFolha: !!b.preencherFolha }] : [];
      }
    };
  }

  /* Texto fixo em tópicos (Protocolos aplicados): entra sempre no relatório. */
  function blocoLista(secao, b) {
    return {
      montar: function (container) {
        if (b.introducao) container.appendChild(criar("p", "paragrafo", semMarcas(b.introducao)));
        const ul = criar("ul", "lista-fixa");
        b.itens.forEach(function (item) { ul.appendChild(criar("li", "", semMarcas(item))); });
        container.appendChild(ul);
      },
      preenchido: function () { return false; },
      completo: function () { return true; },
      relatorio: function () {
        const blocos = [];
        if (b.introducao) blocos.push({ tipo: "paragrafo", texto: b.introducao });
        blocos.push({ tipo: "lista", itens: b.itens, preencherFolha: !!b.preencherFolha });
        return blocos;
      }
    };
  }

  /* Tabela de teste: escores digitados, totais calculados e classificação. */
  function blocoTabela(secao, b) {
    const linhas = b.linhas.map(function (linha, i) {
      return Object.assign({ indice: i + 1, chave: linha.chave || String(i + 1) }, linha);
    });
    const porChave = {};
    linhas.forEach(function (linha) { porChave[linha.chave] = linha; });
    const saidas = [];
    const referencias = [];

    function nome(linha, coluna) {
      return secao.id + "-" + b.id + "-" + linha.indice + "-" + (coluna + 1);
    }

    function calculado(linha, coluna) {
      return !!(linha.calculos && linha.calculos[coluna]);
    }

    /* Célula que mostra o escore de outra aba (ex.: CERAD puxa a fluência da Linguagem). */
    function puxado(linha, coluna) {
      return !!(linha.puxar && linha.puxar[coluna]);
    }

    function origemPuxada(linha, coluna) {
      const ref = linha.puxar[coluna];
      return { secao: porId[ref[0]], ref: ref };
    }

    function valorPuxado(linha, coluna) {
      const origem = origemPuxada(linha, coluna);
      const bloco = origem.secao && origem.secao.bloco(origem.ref[1]);
      return bloco && bloco.texto ? bloco.texto(origem.ref[2], origem.ref[3]) || "" : "";
    }

    /* Com puxadoEditavel (CERAD), a célula puxada vira um campo: mostra o valor da outra
       aba, mas pode ser alterado. O campo "-manual" marca que foi digitado à mão; apagando
       o que foi digitado, volta a mostrar o valor da outra aba. */
    function editavel(linha, coluna) {
      return !!b.puxadoEditavel && puxado(linha, coluna);
    }

    function nomeManual(linha, coluna) {
      return nome(linha, coluna) + "-manual";
    }

    function digitadoAMao(linha, coluna) {
      return editavel(linha, coluna) && valorDe(nomeManual(linha, coluna)) === "1";
    }

    /* Valor da célula puxada: o digitado à mão, se houver; senão, o da outra aba. */
    function valorDaCelulaPuxada(linha, coluna) {
      return digitadoAMao(linha, coluna) ? valorDe(nome(linha, coluna)) : valorPuxado(linha, coluna);
    }

    const editaveis = [];

    /* Com b.incapaz (Teste das Trilhas), cada linha tem a caixa "Incapaz de realizar":
       marcada, a coluna b.incapaz.coluna (o tempo) vale o texto em vez de um número. */
    function nomeIncapaz(linha) {
      return secao.id + "-" + b.id + "-" + linha.indice + "-incapaz";
    }

    function incapaz(linha) {
      return !!b.incapaz && valorDe(nomeIncapaz(linha)) === true;
    }

    function colunaIncapaz(linha, coluna) {
      return incapaz(linha) && coluna === b.incapaz.coluna;
    }

    /* A linha puxa o valor de uma célula marcada "Incapaz de realizar" noutra tabela
       (ex.: Trilha B da Atenção alternada). */
    function puxaIncapaz(linha) {
      return b.colunas.some(function (coluna, c) {
        if (!puxado(linha, c) || digitadoAMao(linha, c)) return false;
        const origem = origemPuxada(linha, c);
        const bloco = origem.secao && origem.secao.bloco(origem.ref[1]);
        return !!(bloco && bloco.incapaz && bloco.incapaz(origem.ref[2], origem.ref[3]));
      });
    }

    const caixasIncapaz = [];
    const classesPuxadas = [];

    const acesso = {
      num: function (chave, coluna) {
        const linha = porChave[chave];
        if (!linha) return null;
        if (colunaIncapaz(linha, coluna)) return null;
        if (puxado(linha, coluna)) return numero(valorDaCelulaPuxada(linha, coluna));
        if (calculado(linha, coluna)) return linha.calculos[coluna](acesso);
        const valor = valorDe(nome(linha, coluna));
        if (acimaDoMaximo(valor, linha.maximo)) return null;
        return numero(valor);
      },
      /* Idade e sexo do paciente (ex.: percentil do Teste das Trilhas). */
      paciente: function () {
        return contexto.paciente();
      },
      /* Outro bloco da mesma aba (ex.: tempo de escolaridade da Linguagem). */
      bloco: function (id) {
        return secao.bloco(id);
      }
    };

    /* Valor de referência da linha conforme a idade e o sexo do paciente.
       "dado" escolhe a tabela da linha: "referencia" (média) ou "dp" (desvio padrão). */
    function referencia(linha, dado) {
      const faixas = linha[dado || "referencia"];
      if (!faixas) return "";
      const p = contexto.paciente();
      if (p.idade === null || p.idade === undefined || !p.sexo) return "";
      const faixa = faixas.find(function (f) { return p.idade >= f.de && p.idade <= f.ate; });
      if (!faixa) return "";
      return (p.sexo === "Masculino" ? faixa.homem : faixa.mulher)
        .toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    }

    /* Aviso na tela quando a referência não pode ser mostrada (falta idade ou sexo,
       ou idade fora das faixas da tabela). Devolve "" quando está tudo certo. */
    const comReferencia = linhas.find(function (linha) { return linha.referencia; });

    function motivoSemReferencia() {
      if (!comReferencia) return "";
      const p = contexto.paciente();
      const semIdade = p.idade === null || p.idade === undefined;
      const faltando = [];
      if (semIdade) faltando.push("a data de nascimento (ou a idade)");
      if (!p.sexo) faltando.push("o sexo");
      if (faltando.length) {
        return "Para mostrar os valores de referência, preencha " + faltando.join(" e ") +
          " em Dados do paciente.";
      }
      const faixas = comReferencia.referencia;
      const de = faixas[0].de;
      const ate = faixas[faixas.length - 1].ate;
      if (p.idade < de || p.idade > ate) {
        return "Valores de referência disponíveis só para pacientes de " + de + " a " + ate +
          " anos (paciente com " + p.idade + (p.idade === 1 ? " ano" : " anos") + ").";
      }
      return "";
    }

    let avisoReferencia = null;

    /* Colunas da impressão: os valores (escores, tempos) centralizados. Nas tabelas com um
       valor e a classificação, as colunas têm sempre a mesma largura, para os escores e as
       classificações ficarem alinhados de uma tabela para a outra na mesma folha.
       Com larguraValores, as colunas de valores têm todas a mesma largura (mm), para ficarem
       igualmente espaçadas (ex.: Tempo, Média e Erros do Stroop); larguraRotulo fixa a da
       primeira coluna, para a classificação caber numa linha.
       Com valores12, o corpo da tabela (nomes e resultados) fica sempre em letra 12
       (ex.: Praxias e Wechsler). */
    function estilosImpressao(impressas) {
      const estilos = {};
      const valores = impressas.filter(function (c) { return b.colunas[c].tipo !== "classe"; });
      const temClasse = valores.length < impressas.length;
      impressas.forEach(function (c, i) {
        const estilo = {};
        if (b.colunas[c].tipo !== "classe") estilo.halign = "center";
        if (b.larguraValores && b.colunas[c].tipo !== "classe") estilo.cellWidth = b.larguraValores;
        if (b.valores12) estilo.fontSize = 12;
        estilos[i + 1] = estilo;
      });
      if (temClasse && valores.length <= 1) {
        estilos[0] = { cellWidth: valores.length ? 80 : 115 };
        if (valores.length) estilos[1].cellWidth = 35;
      }
      if (b.larguraRotulo) estilos[0] = Object.assign(estilos[0] || {}, { cellWidth: b.larguraRotulo });
      if (b.valores12) estilos[0] = Object.assign(estilos[0] || {}, { fontSize: 12 });
      return estilos;
    }

    /* Colunas que não são digitadas nem contam como preenchimento
       (informativa: ex.: Referência do Stroop, calculada só pela idade). */
    function informativa(coluna) {
      return coluna.tipo === "fixo" || coluna.tipo === "referencia" || !!coluna.informativa;
    }

    /* Valor de uma célula como texto (vazio se não preenchida). */
    function celula(linha, coluna) {
      const tipo = b.colunas[coluna].tipo;
      if (tipo === "referencia") return referencia(linha, b.colunas[coluna].dado);
      if (colunaIncapaz(linha, coluna)) return b.incapaz.texto;
      if (puxado(linha, coluna)) return valorDaCelulaPuxada(linha, coluna);
      if (calculado(linha, coluna)) {
        const v = linha.calculos[coluna](acesso);
        /* Um cálculo pode devolver texto (ex.: percentil "< 10"). */
        return v === null ? "" : typeof v === "string" ? v : formatarNumero(v);
      }
      if (tipo === "fixo") return linha.fixos ? linha.fixos[coluna] || "" : "";
      if (tipo === "calculo") return "";
      const valor = valorDe(nome(linha, coluna));
      return acimaDoMaximo(valor, linha.maximo) ? "" : valor;
    }

    /* Linha de comentário embaixo de cada linha da tabela (b.comentarios). */
    function nomeComentario(linha) {
      return secao.id + "-" + b.id + "-" + linha.indice + "-comentario";
    }

    function comentario(linha) {
      return b.comentarios ? valorDe(nomeComentario(linha)) : "";
    }

    function linhaPreenchida(linha) {
      return comentario(linha) !== "" || b.colunas.some(function (coluna, c) {
        return !informativa(coluna) && celula(linha, c) !== "";
      });
    }

    /* Todas as células digitáveis da linha preenchidas. */
    function linhaCompleta(linha) {
      /* Não conseguiu fazer: não há tempo nem erros para preencher. */
      if (incapaz(linha)) return true;
      /* Nem classificação, quando o "Incapaz de realizar" vem de outra tabela. */
      if (puxaIncapaz(linha)) return true;
      /* opcional: a linha não conta para a aba ficar 100%. */
      if (linha.opcional) return true;
      return b.colunas.every(function (coluna, c) {
        return informativa(coluna) || coluna.tipo === "calculo" || calculado(linha, c) ||
          puxado(linha, c) || celula(linha, c) !== "";
      });
    }

    function linhaDigitada(linha) {
      if (incapaz(linha) || comentario(linha) !== "") return true;
      return b.colunas.some(function (coluna, c) {
        if (digitadoAMao(linha, c)) return celula(linha, c) !== "";
        return !informativa(coluna) && !calculado(linha, c) && !puxado(linha, c) && celula(linha, c) !== "";
      });
    }

    return {
      montar: function (container) {
        if (b.titulo) container.appendChild(criar("h3", "escala-grupo", b.titulo));
        if (comReferencia) {
          avisoReferencia = criar("div", "aviso-referencia");
          avisoReferencia.setAttribute("role", "status");
          avisoReferencia.appendChild(criar("span", "aviso-referencia-texto"));
          const ir = criar("button", "aviso-referencia-link", "Ir para Dados do paciente");
          ir.type = "button";
          ir.title = "Abrir a etapa Dados do paciente";
          ir.addEventListener("click", function () {
            const link = document.querySelector('[data-secao="dados"]');
            if (link) link.click();
          });
          avisoReferencia.appendChild(ir);
          container.appendChild(avisoReferencia);
        }
        const rolagem = criar("div", "tabela-rolagem");
        const tabela = criar("table", "tabela-teste");
        const thead = criar("thead");
        const cabecalho = criar("tr");
        cabecalho.appendChild(criar("th", "", b.colunaRotulo || ""));
        b.colunas.forEach(function (coluna) {
          const th = criar("th", coluna.estreita ? "estreita" : coluna.tipo === "classe" ? "classe" : "", coluna.rotulo);
          cabecalho.appendChild(th);
        });
        /* Coluna da caixa "Incapaz de realizar" (só na tela). */
        if (b.incapaz) cabecalho.appendChild(criar("th", "", ""));
        thead.appendChild(cabecalho);
        tabela.appendChild(thead);

        const tbody = criar("tbody");
        linhas.forEach(function (linha) {
          const tr = criar("tr", linha.destaque ? "destaque" : "");
          const th = criar("th");
          /* negrito: o começo do rótulo (ex.: nome do teste) em negrito. */
          if (linha.negrito && linha.rotulo.indexOf(linha.negrito) === 0) {
            th.appendChild(criar("strong", "", linha.negrito));
            th.appendChild(document.createTextNode(linha.rotulo.slice(linha.negrito.length)));
          } else {
            th.textContent = linha.rotulo;
          }
          th.scope = "row";
          tr.appendChild(th);
          /* A caixa fica na última coluna da linha (montada depois das colunas). */
          let tdIncapaz = null;
          if (b.incapaz) {
            tdIncapaz = criar("td", "td-incapaz");
            const label = criar("label", "check-incapaz");
            label.title = linha.rotulo + ": o paciente não conseguiu realizar (o tempo sai como \"" +
              b.incapaz.texto + "\")";
            const caixa = criar("input", "check-caixa");
            caixa.type = "checkbox";
            caixa.name = nomeIncapaz(linha);
            caixa.value = "sim";
            label.appendChild(caixa);
            label.appendChild(criar("span", "", b.incapaz.texto));
            tdIncapaz.appendChild(label);
            caixasIncapaz.push({ linha: linha, caixa: caixa });
          }
          b.colunas.forEach(function (coluna, c) {
            const td = criar("td", coluna.mini ? "mini" : coluna.estreita ? "estreita" : coluna.larga ? "larga" : "");
            const rotulo = linha.rotulo + " – " + coluna.rotulo;
            if (editavel(linha, c)) {
              const input = criar("input", "input input-tabela input-puxado");
              input.type = "text";
              input.name = nome(linha, c);
              input.inputMode = "decimal";
              input.maxLength = LIMITE_CELULA;
              input.autocomplete = "off";
              input.setAttribute("aria-label", rotulo);
              /* Marca de digitado à mão: campo de texto escondido, para o "limpar" do
                 formulário zerar junto. */
              const manual = criar("input");
              manual.type = "text";
              manual.name = nomeManual(linha, c);
              manual.hidden = true;
              manual.tabIndex = -1;
              manual.setAttribute("aria-hidden", "true");
              input.addEventListener("input", function () {
                /* Só números (com vírgula ou ponto para decimais). */
                const limpo = input.value.replace(/[^\d.,]/g, "");
                if (limpo !== input.value) input.value = limpo;
                manual.value = input.value.trim() ? "1" : "";
              });
              /* Apagou tudo: volta a mostrar o valor da outra aba. */
              input.addEventListener("blur", function () {
                if (!manual.value) input.value = valorPuxado(linha, c);
              });
              editaveis.push({ el: input, linha: linha, coluna: c });
              td.appendChild(input);
              td.appendChild(manual);
            } else if (calculado(linha, c) || puxado(linha, c)) {
              const saida = criar("output", "calc" + (puxado(linha, c) ? " puxado" : ""), "—");
              saida.setAttribute("aria-label", rotulo);
              saidas.push({ el: saida, linha: linha, coluna: c });
              td.appendChild(saida);
            } else if (coluna.tipo === "fixo") {
              td.appendChild(criar("span", "fixo", linha.fixos ? linha.fixos[c] : ""));
            } else if (coluna.tipo === "referencia") {
              const ref = criar("span", "fixo referencia", "");
              if (linha.referencia) referencias.push({ el: ref, linha: linha, dado: coluna.dado });
              td.appendChild(ref);
            } else if (coluna.tipo === "calculo") {
              td.appendChild(criar("span", "fixo", ""));
            } else if (coluna.tipo === "classe") {
              const grupo = criar("div", "classe-opcoes");
              grupo.setAttribute("role", "radiogroup");
              grupo.setAttribute("aria-label", rotulo);
              coluna.opcoes.forEach(function (opcao) {
                grupo.appendChild(pilula(nome(linha, c), opcao, opcao.replace(" do esperado", ""), null,
                  linha.rotulo + ": " + opcao));
              });
              td.appendChild(grupo);
              if (linha.puxar) classesPuxadas.push({ linha: linha, grupo: grupo });
            } else {
              const input = criar("input", "input input-tabela");
              input.name = nome(linha, c);
              input.setAttribute("aria-label", rotulo);
              input.title = rotulo + (linha.maximo !== undefined ? " (de 0 a " + linha.maximo + ")" : "");
              input.maxLength = LIMITE_CELULA;
              input.autocomplete = "off";
              if (coluna.tipo === "numero") {
                input.inputMode = "decimal";
                if (linha.maximo !== undefined) {
                  input.type = "number";
                  input.min = "0";
                  input.max = String(linha.maximo);
                  input.step = "1";
                  limitarMaximo(input, linha.maximo, linha.rotulo);
                } else {
                  /* Só números (com vírgula ou ponto para decimais); com negativos,
                     aceita também o sinal "-" no começo (ex.: -8). */
                  input.type = "text";
                  if (b.negativos) input.inputMode = "text";
                  input.addEventListener("input", function () {
                    const limpo = limparNumero(input.value, b.negativos);
                    if (limpo !== input.value) input.value = limpo;
                  });
                }
              } else {
                input.type = "text";
              }
              td.appendChild(input);
            }
            tr.appendChild(td);
          });
          if (tdIncapaz) tr.appendChild(tdIncapaz);
          tbody.appendChild(tr);
          if (b.comentarios) {
            tr.classList.add("tem-comentario");
            const trComentario = criar("tr", "linha-comentario");
            const td = criar("td");
            td.colSpan = 1 + b.colunas.length + (b.incapaz ? 1 : 0);
            const input = criar("input", "input input-comentario com-contador");
            input.type = "text";
            input.name = nomeComentario(linha);
            input.maxLength = LIMITE_CAMPO;
            input.autocomplete = "off";
            input.placeholder = "Comentário";
            input.setAttribute("aria-label", (linha.negrito || linha.rotulo).replace(/:$/, "") + " – comentário");
            td.appendChild(input);
            trComentario.appendChild(td);
            tbody.appendChild(trComentario);
          }
        });
        tabela.appendChild(tbody);
        gradeColunas(tabela, ["rotulo"].concat(b.colunas.map(tipoColuna), b.incapaz ? ["incapaz"] : []));
        rolagem.appendChild(tabela);
        container.appendChild(rolagem);
      },
      atualizar: function () {
        /* Incapaz de realizar: o campo do tempo fica travado, vazio, mostrando o texto;
           os outros campos digitados da linha (ex.: Erros) ficam travados com o traço,
           como o percentil. */
        caixasIncapaz.forEach(function (item) {
          const marcado = item.caixa.checked;
          b.colunas.forEach(function (coluna, c) {
            if (coluna.tipo !== "numero" && coluna.tipo !== "texto") return;
            if (calculado(item.linha, c) || puxado(item.linha, c)) return;
            const campo = form.elements.namedItem(nome(item.linha, c));
            if (!campo) return;
            if (marcado && campo.value) campo.value = "";
            campo.disabled = marcado;
            campo.placeholder = marcado ? (c === b.incapaz.coluna ? b.incapaz.texto : "—") : "";
            campo.classList.toggle("input-incapaz", marcado);
          });
        });
        /* "Incapaz de realizar" vindo de outra tabela: a classificação fica desmarcada e travada. */
        classesPuxadas.forEach(function (item) {
          const travado = puxaIncapaz(item.linha);
          item.grupo.classList.toggle("travado", travado);
          item.grupo.setAttribute("aria-disabled", String(travado));
          item.grupo.querySelectorAll("input").forEach(function (radio) {
            if (travado) radio.checked = false;
            radio.disabled = travado;
          });
        });
        editaveis.forEach(function (s) {
          const origem = origemPuxada(s.linha, s.coluna).secao;
          const aba = origem ? origem.def.titulo : "correspondente";
          if (digitadoAMao(s.linha, s.coluna)) {
            s.el.title = "Valor digitado aqui. Apague para voltar ao valor da aba " + aba;
          } else {
            /* Não troca o que está sendo digitado (campo com o foco). */
            if (document.activeElement !== s.el) s.el.value = valorPuxado(s.linha, s.coluna);
            s.el.title = "Vem da aba " + aba + ". Pode ser alterado aqui";
          }
        });
        saidas.forEach(function (s) {
          s.el.value = celula(s.linha, s.coluna) || "—";
          if (puxado(s.linha, s.coluna)) {
            const origem = origemPuxada(s.linha, s.coluna).secao;
            s.el.title = "Vem da aba " + (origem ? origem.def.titulo : "correspondente") + " (preencha lá)";
          }
        });
        referencias.forEach(function (r) {
          const valor = referencia(r.linha, r.dado);
          r.el.textContent = valor || "—";
          if (r.dado && !r.linha[r.dado]) r.el.title = "Valor ainda não cadastrado";
          else r.el.title = valor ? (r.dado === "dp" ? "Desvio padrão" : "Referência") + " para a idade e o sexo do paciente"
            : "Informe a data de nascimento e o sexo (60 a 89 anos) nos dados do paciente";
        });
        if (avisoReferencia) {
          const motivo = motivoSemReferencia();
          avisoReferencia.hidden = !motivo;
          avisoReferencia.firstChild.textContent = motivo;
          /* O botão só ajuda quando falta preencher algo nos dados do paciente. */
          avisoReferencia.lastChild.hidden = motivo.indexOf("preencha") === -1;
        }
      },
      valor: function (chave, coluna) {
        return acesso.num(chave, coluna);
      },
      /* Valor da célula como aparece na tela (usado por outras abas). */
      texto: function (chave, coluna) {
        const linha = porChave[chave];
        return linha ? celula(linha, coluna) : "";
      },
      /* A célula está marcada "Incapaz de realizar" (usado por quem puxa o valor dela). */
      incapaz: function (chave, coluna) {
        const linha = porChave[chave];
        return !!linha && colunaIncapaz(linha, coluna);
      },
      preenchido: function () {
        return linhas.some(linhaDigitada);
      },
      completo: function () {
        return linhas.every(linhaCompleta);
      },
      /* Colunas com soTela (ex.: Referência e DP do RAVLT) e linhas com soTela (ex.: B1 do
         RAVLT) não saem na impressão. rotuloImpressao: rótulo com marcas (ex.: inglês em itálico).
         Tempo (coluna.tempo, ou linha.tempo nos valores da linha) sai com aspas: 10". Com
         quebrarParenteses, o que está entre parênteses no rótulo vai para a linha de baixo. */
      relatorio: function () {
        const impressas = [];
        b.colunas.forEach(function (coluna, c) { if (!coluna.soTela) impressas.push(c); });
        const corpo = linhas.filter(function (linha) { return !linha.soTela && linhaPreenchida(linha); }).map(function (linha) {
          let rotulo = linha.rotuloImpressao ||
            (linha.negrito && linha.rotulo.indexOf(linha.negrito) === 0
              ? "**" + linha.negrito + "**" + linha.rotulo.slice(linha.negrito.length) : linha.rotulo);
          if (b.quebrarParenteses) rotulo = rotulo.replace(/ \(/g, "\n(");
          /* Comentário logo abaixo do nome do teste, em letra menor e cinza (sem asteriscos,
             que são marcas do PDF). */
          const texto = comentario(linha).replace(/\*/g, "").replace(/_{2,}/g, "_");
          const celulas = [texto ? { texto: rotulo, comentario: texto } : rotulo].concat(impressas.map(function (c) {
            const valor = celula(linha, c);
            if (!valor) return "—";
            const tempo = b.colunas[c].tempo || (linha.tempo && b.colunas[c].tipo !== "classe");
            return tempo ? comAspas(valor) : valor;
          }));
          return linha.destaque ? { celulas: celulas, destaque: true } : celulas;
        });
        if (!corpo.length) return [];
        const blocos = [];
        /* tamanhoTitulo: título da tabela menor na impressão. */
        /* tituloImpressao: título da tabela na impressão, com a parte em inglês entre asteriscos. */
        if (b.titulo) blocos.push({ tipo: "subtitulo", texto: b.tituloImpressao || b.titulo, menor: true, tamanho: b.tamanhoTitulo });
        blocos.push({
          tipo: "tabela",
          cabecalho: [b.colunaRotulo || ""].concat(impressas.map(function (c) { return b.colunas[c].rotulo; })),
          linhas: corpo,
          estilos: estilosImpressao(impressas)
        });
        return blocos;
      }
    };
  }

  function blocoTexto(secao, b) {
    const nome = secao.id + "-" + b.id;

    /* Conclusão: mede a impressão da etapa enquanto digita e avisa quando o texto passa
       do limite da folha (o fim do texto e as assinaturas vão para a folha seguinte). */
    function avisarFolhas(campo, area) {
      const aviso = criar("div", "aviso-referencia aviso-folhas");
      aviso.setAttribute("role", "status");
      aviso.hidden = true;
      campo.appendChild(aviso);
      let espera = null;
      function conferir() {
        clearTimeout(espera);
        espera = setTimeout(function () {
          const folhas = folhasNaImpressao(secao.id);
          aviso.hidden = folhas < 2;
          if (folhas > 1) {
            aviso.textContent = "Limite da folha ultrapassado: o final do texto irá para a próxima folha, " +
              "e as assinaturas irão junto, no fim dessa folha (a conclusão ocupará " + folhas + " folhas).";
          }
        }, 400);
      }
      area.addEventListener("input", conferir);
      /* Avaliação aberta ou nova: o formulário é limpo (reset) e preenchido em seguida. */
      form.addEventListener("reset", function () { setTimeout(conferir); });
    }

    return {
      montar: function (container) {
        const campo = criar("div", "field");
        const label = criar("label", "label", b.rotulo);
        label.htmlFor = nome;
        const area = criar("textarea", "input textarea" + (b.folha ? " folha" : b.alto ? " alta" : ""));
        area.id = nome;
        area.name = nome;
        area.placeholder = b.placeholder || "Digite aqui...";
        /* semLimite: sem limite de caracteres (e sem contador), ex.: Conclusão. */
        if (!b.semLimite) area.maxLength = b.limite || (b.alto ? LIMITE_TEXTO_ALTO : LIMITE_TEXTO);
        area.title = b.rotulo;
        campo.appendChild(label);
        campo.appendChild(area);
        if (b.avisoFolhas) avisarFolhas(campo, area);
        container.appendChild(campo);
      },
      texto: function () {
        return valorDe(nome);
      },
      preenchido: function () {
        return valorDe(nome) !== "";
      },
      completo: function () {
        return valorDe(nome) !== "";
      },
      /* semRotuloNaImpressao: sai só o texto digitado (ex.: comentários do RAVLT). */
      relatorio: function () {
        const texto = valorDe(nome);
        return texto ? [{ tipo: "texto", rotulo: b.semRotuloNaImpressao ? "" : b.rotulo, texto: texto }] : [];
      }
    };
  }

  /* Escore do paciente no fim das questões ("ESCORE DO PACIENTE: 3" na impressão).
     Digitado pelo profissional (Katz, GAI, GDS, BHS, BDI, IQCODE); em branco, a impressão usa o
     valor calculado (b.calculado), mostrado como dica no campo. Com entrada: false não há
     campo na tela e sai só o valor calculado (Pfeffer). Com decimal, aceita vírgula (IQCODE). */
  function blocoEscore(secao, b) {
    const nome = secao.id + "-" + b.id;
    let input = null;

    function digitado() {
      const valor = valorDe(nome);
      return acimaDoMaximo(valor, b.maximo) ? null : numero(valor);
    }

    function calculado() {
      return b.calculado ? b.calculado(secao.api) : null;
    }

    return {
      montar: function (container) {
        if (b.entrada === false) return;
        const campo = criar("div", "field campo-escore");
        const label = criar("label", "label", b.rotulo + ":");
        label.htmlFor = nome;
        input = criar("input", "input input-escore");
        input.id = nome;
        input.name = nome;
        if (b.decimal) {
          input.type = "text";
          input.inputMode = "decimal";
          input.maxLength = 6;
        } else {
          input.type = "number";
          input.min = "0";
          input.step = "1";
          input.inputMode = "numeric";
        }
        input.autocomplete = "off";
        input.title = b.rotulo + (b.maximo !== undefined ? " (de 0 a " + b.maximo + ")" : "") +
          (b.calculado ? ". Em branco, a impressão usa o total calculado." : "");
        if (b.maximo !== undefined) {
          if (!b.decimal) input.max = String(b.maximo);
          limitarMaximo(input, b.maximo, b.rotulo);
        }
        campo.appendChild(label);
        campo.appendChild(input);
        container.appendChild(campo);
      },
      atualizar: function () {
        if (!input || !b.calculado) return;
        const total = calculado();
        input.placeholder = total === null ? "" : "Calculado: " + formatarNumero(total);
      },
      valor: function () {
        return b.entrada === false ? null : digitado();
      },
      preenchido: function () {
        return b.entrada !== false && valorDe(nome) !== "";
      },
      /* Só é obrigatório quando não há valor calculado para usar no lugar. */
      completo: function () {
        return b.entrada === false || !!b.calculado || valorDe(nome) !== "";
      },
      relatorio: function () {
        const proprio = b.entrada === false ? null : digitado();
        const valor = proprio !== null ? proprio : calculado();
        /* Escala sem escore (imprimirVazia): sai o rótulo com o valor em branco. */
        if (valor === null && !secao.def.imprimirVazia) return [];
        return [{ tipo: "escore", rotulo: b.rotulo, valor: valor === null ? "" : formatarNumero(valor), alinharTitulo: !!b.alinharTitulo }];
      }
    };
  }

  /* Legenda da escala em duas colunas: faixa de escore e interpretação.
     Na impressão sai no fim da folha da escala, quando ela foi preenchida. */
  function blocoFaixas(secao, b) {
    const cabecalho = ["Escore", "Interpretação"];
    return {
      montar: function (container) {
        container.appendChild(criar("h3", "escala-grupo", "Legenda"));
        const tabela = criar("table", "tabela-teste tabela-faixas");
        const thead = criar("thead");
        const tr = criar("tr");
        cabecalho.forEach(function (t) { tr.appendChild(criar("th", "", t)); });
        thead.appendChild(tr);
        tabela.appendChild(thead);
        const tbody = criar("tbody");
        b.linhas.forEach(function (linha) {
          const tr = criar("tr");
          const th = criar("th", "", linha[0]);
          th.scope = "row";
          tr.appendChild(th);
          tr.appendChild(criar("td", "", linha[1]));
          tbody.appendChild(tr);
        });
        tabela.appendChild(tbody);
        gradeColunas(tabela, ["faixa", "texto"]);
        container.appendChild(tabela);
      },
      preenchido: function () { return false; },
      completo: function () { return true; },
      relatorio: function (grupoPreenchido) {
        if (!grupoPreenchido) return [];
        return [{
          tipo: "tabela",
          cabecalho: cabecalho,
          linhas: b.linhas,
          estilos: { 0: { cellWidth: 34, fontStyle: "bold" } }
        }];
      }
    };
  }

  /* Lista de opções de uma escolha só, usada nos cálculos da aba e não impressa
     (ex.: tempo de escolaridade na Linguagem). */
  function blocoSelecao(secao, b) {
    const nome = secao.id + "-" + b.id;
    return {
      montar: function (container) {
        const campo = criar("div", "field campo-escore");
        const label = criar("label", "label", b.rotulo + ":");
        label.htmlFor = nome;
        const select = criar("select", "input select input-selecao");
        select.id = nome;
        select.name = nome;
        select.title = b.rotulo;
        select.appendChild(new Option("Selecione", ""));
        b.opcoes.forEach(function (o) { select.appendChild(new Option(o.rotulo, o.valor)); });
        const marcarVazio = function () { select.classList.toggle("empty", !select.value); };
        select.addEventListener("change", marcarVazio);
        form.addEventListener("reset", function () { setTimeout(marcarVazio); });
        marcarVazio();
        campo.appendChild(label);
        campo.appendChild(select);
        container.appendChild(campo);
      },
      atualizar: function () {
        const select = form.elements.namedItem(nome);
        if (select) select.classList.toggle("empty", !select.value);
      },
      valor: function () {
        return valorDe(nome);
      },
      preenchido: function () { return false; },
      completo: function () { return valorDe(nome) !== ""; },
      relatorio: function () { return []; }
    };
  }

  /* Campos de uma linha com rótulo (domínios da Interpretação dos resultados). */
  function blocoCampos(secao, b) {
    function nome(n) {
      return secao.id + "-" + b.id + "-" + n;
    }

    function preenchidos() {
      const lista = [];
      b.itens.forEach(function (rotulo, i) {
        const valor = valorDe(nome(i + 1));
        if (valor) lista.push([rotulo, valor]);
      });
      return lista;
    }

    return {
      montar: function (container) {
        const grade = criar("div", "campos-grade");
        b.itens.forEach(function (rotulo, i) {
          const campo = criar("div", "field");
          const label = criar("label", "label", rotulo);
          label.htmlFor = nome(i + 1);
          const input = criar("input", "input com-contador");
          input.type = "text";
          input.id = nome(i + 1);
          input.name = nome(i + 1);
          input.title = rotulo;
          input.maxLength = LIMITE_CAMPO;
          input.autocomplete = "off";
          campo.appendChild(label);
          campo.appendChild(input);
          grade.appendChild(campo);
        });
        container.appendChild(grade);
      },
      preenchido: function () {
        return preenchidos().length > 0;
      },
      completo: function () {
        return preenchidos().length === b.itens.length;
      },
      /* Na impressão: tabela com o domínio à esquerda e o resultado à direita. */
      relatorio: function () {
        const lista = preenchidos();
        if (!lista.length) return [];
        return [{
          tipo: "tabela",
          cabecalho: [b.colunaRotulo || "Domínio", b.colunaValor || "Resultado"],
          linhas: lista,
          estilos: { 0: { cellWidth: 64, fontStyle: "bold" } }
        }];
      }
    };
  }

  /* Textos fixos: só entram no relatório quando o grupo tem algo preenchido. */
  function blocoEstatico(classe, tipoRelatorio) {
    return function (secao, b) {
      return {
        montar: function (container) {
          container.appendChild(criar(tipoRelatorio === "subtitulo" ? "h3" : "p", classe, semMarcas(b.texto)));
        },
        preenchido: function () { return false; },
      completo: function () { return true; },
        relatorio: function (grupoPreenchido) {
          if (!grupoPreenchido || b.soTela) return [];
          /* tamanho e cinza: parágrafos com letra menor e/ou em cinza na impressão. */
          return [{
            tipo: b.referencia ? "referencia" : b.legenda ? "legenda" : tipoRelatorio,
            texto: b.texto,
            tamanho: b.tamanho,
            cinza: !!b.cinza,
            tamanhoFixo: !!b.tamanhoFixo
          }];
        }
      };
    };
  }

  /* Frase que depende dos dados do paciente ("A avaliação do Sr. ... revelou:"). */
  function blocoFrase(secao, b) {
    let el = null;
    return {
      montar: function (container) {
        el = criar("p", "frase");
        container.appendChild(el);
      },
      atualizar: function () {
        el.textContent = b.texto(contexto.paciente());
      },
      preenchido: function () { return false; },
      completo: function () { return true; },
      relatorio: function (grupoPreenchido) {
        return grupoPreenchido ? [{ tipo: "paragrafo", texto: b.texto(contexto.paciente()), negrito: true }] : [];
      }
    };
  }

  /* Gráfico de linha da curva de aprendizagem, desenhado a partir de uma tabela da mesma etapa. */
  function blocoGrafico(secao, b) {
    const LARGURA = 720;
    const ALTURA = 300;
    let canvas = null;

    function pontos() {
      const tabela = secao.bloco(b.tabela);
      return b.pontos.map(function (chave) {
        return { rotulo: chave.toUpperCase(), valor: tabela.valor(chave, 0) };
      });
    }

    function desenhar() {
      const ctx = canvas.getContext("2d");
      const lista = pontos();
      const maior = Math.max.apply(null, [b.maximo].concat(lista.map(function (p) { return p.valor || 0; })));
      const topo = Math.ceil(maior / 3) * 3;
      const area = { x: 48, y: 22, w: LARGURA - 72, h: ALTURA - 70 };

      ctx.clearRect(0, 0, LARGURA, ALTURA);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, LARGURA, ALTURA);
      ctx.font = "13px Figtree, Arial, sans-serif";
      ctx.textBaseline = "middle";

      for (let v = 0; v <= topo; v += 3) {
        const y = area.y + area.h - (v / topo) * area.h;
        ctx.strokeStyle = v === 0 ? "#555555" : "#e1e1e1";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(area.x, y);
        ctx.lineTo(area.x + area.w, y);
        ctx.stroke();
        ctx.fillStyle = "#666666";
        ctx.textAlign = "right";
        ctx.fillText(String(v), area.x - 10, y);
      }

      const folga = 24;
      const passo = (area.w - folga * 2) / (lista.length - 1);
      const posicoes = lista.map(function (p, i) {
        return {
          x: area.x + folga + i * passo,
          y: p.valor === null ? null : area.y + area.h - (Math.min(p.valor, topo) / topo) * area.h
        };
      });

      ctx.textAlign = "center";
      ctx.fillStyle = "#333333";
      lista.forEach(function (p, i) {
        ctx.fillText(p.rotulo, posicoes[i].x, area.y + area.h + 20);
      });

      ctx.strokeStyle = "#2b5e4e";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      let continuando = false;
      posicoes.forEach(function (pos) {
        if (pos.y === null) {
          continuando = false;
          return;
        }
        if (continuando) ctx.lineTo(pos.x, pos.y);
        else ctx.moveTo(pos.x, pos.y);
        continuando = true;
      });
      ctx.stroke();

      posicoes.forEach(function (pos, i) {
        if (pos.y === null) return;
        ctx.fillStyle = "#2b5e4e";
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#1f2e2a";
        ctx.font = "600 13px Figtree, Arial, sans-serif";
        ctx.fillText(formatarNumero(lista[i].valor), pos.x, pos.y - 15);
        ctx.font = "13px Figtree, Arial, sans-serif";
      });
    }

    function temPontos() {
      return pontos().some(function (p) { return p.valor !== null; });
    }

    return {
      montar: function (container) {
        const caixa = criar("figure", "grafico");
        caixa.appendChild(criar("figcaption", "label", b.titulo));
        canvas = criar("canvas", "grafico-canvas");
        canvas.width = LARGURA;
        canvas.height = ALTURA;
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", b.titulo);
        caixa.appendChild(canvas);
        container.appendChild(caixa);
      },
      atualizar: desenhar,
      preenchido: function () { return false; },
      completo: function () { return true; },
      relatorio: function () {
        if (!temPontos()) return [];
        desenhar();
        return [{
          tipo: "imagem",
          titulo: b.titulo,
          imagem: canvas.toDataURL("image/png"),
          largura: 150,
          altura: 150 * ALTURA / LARGURA
        }];
      }
    };
  }

  /* Quadro de Humor e comportamento: resultados de outras abas e escores digitados. */
  function blocoResultados(secao, b) {
    const linhas = [];

    function nome(n) {
      return secao.id + "-" + b.id + "-" + n;
    }

    function resultadoDe(item, i) {
      if (item.origem) {
        if (contexto.origens[item.origem]) return contexto.origens[item.origem]();
        return resultado(item.origem);
      }
      const valor = valorDe(nome(i + 1));
      if (acimaDoMaximo(valor, item.maximo)) return null;
      const n = numero(valor);
      if (n === null) return null;
      const r = item.interpretar(n);
      return { valor: formatarNumero(n), texto: r.texto, nivel: r.nivel };
    }

    return {
      montar: function (container) {
        const rolagem = criar("div", "tabela-rolagem");
        const tabela = criar("table", "tabela-teste");
        const thead = criar("thead");
        const tr = criar("tr");
        ["Escalas, inventários e questionários", "Resultado", "Interpretação"].forEach(function (t, i) {
          tr.appendChild(criar("th", i === 1 ? "estreita" : "", t));
        });
        thead.appendChild(tr);
        tabela.appendChild(thead);
        const tbody = criar("tbody");
        b.itens.forEach(function (item, i) {
          const linha = criar("tr");
          if (item.oculto) linha.style.display = "none";
          const th = criar("th", "", item.rotulo);
          th.scope = "row";
          linha.appendChild(th);
          const tdValor = criar("td", "estreita");
          let saida = null;
          if (item.origem) {
            saida = criar("output", "calc", "—");
            tdValor.appendChild(saida);
          } else {
            const input = criar("input", "input input-tabela");
            input.type = "number";
            input.min = "0";
            input.max = String(item.maximo);
            input.step = "1";
            input.inputMode = "numeric";
            input.name = nome(i + 1);
            input.setAttribute("aria-label", item.rotulo + " – resultado");
            input.title = item.rotulo + " (de 0 a " + item.maximo + ")";
            limitarMaximo(input, item.maximo, item.rotulo);
            tdValor.appendChild(input);
          }
          linha.appendChild(tdValor);
          const tdTexto = criar("td");
          const seloEl = criar("span", "selo");
          tdTexto.appendChild(seloEl);
          linha.appendChild(tdTexto);
          tbody.appendChild(linha);
          linhas.push({ item: item, saida: saida, selo: seloEl });
        });
        tabela.appendChild(tbody);
        gradeColunas(tabela, ["rotulo", "calc", "classe"]);
        /* Aba de uma tabela só, com nomes longos: rótulos mais largos. */
        tabela.classList.add("tabela-rotulo-largo");
        rolagem.appendChild(tabela);
        container.appendChild(rolagem);
      },
      atualizar: function () {
        linhas.forEach(function (l, i) {
          const r = resultadoDe(l.item, i);
          if (l.saida) l.saida.value = r ? r.valor : "—";
          selo(l.selo, r ? r.texto : (l.item.origem ? "Preencha a aba correspondente" : "—"), r ? r.nivel : "");
        });
      },
      preenchido: function () {
        return b.itens.some(function (item, i) { return !item.oculto && resultadoDe(item, i); });
      },
      completo: function () {
        return b.itens.every(function (item, i) { return item.origem || resultadoDe(item, i); });
      },
      relatorio: function () {
        const corpo = [];
        b.itens.forEach(function (item, i) {
          if (item.oculto) return;
          const r = resultadoDe(item, i);
          if (r) corpo.push([item.rotulo, r.valor]);
        });
        if (!corpo.length) return [];
        return [{
          tipo: "tabela",
          cabecalho: ["Escalas, inventários e questionários", "Resultado"],
          linhas: corpo,
          estilos: { 1: { cellWidth: 30, halign: "center" } }
        }];
      }
    };
  }

  /* Assinaturas dos profissionais (Conclusão): já vêm preenchidas e podem ser editadas. */
  function blocoAssinaturas(secao, b) {
    function nome(n, campo) {
      return secao.id + "-" + b.id + "-" + n + "-" + campo;
    }

    function campoTexto(rotulo, nomeCampo, padrao) {
      const campo = criar("div", "field");
      const label = criar("label", "label", rotulo);
      label.htmlFor = nomeCampo;
      const input = criar("input", "input");
      input.type = "text";
      input.id = nomeCampo;
      input.name = nomeCampo;
      input.defaultValue = padrao;
      input.maxLength = 60;
      input.title = rotulo;
      input.autocomplete = "off";
      campo.appendChild(label);
      campo.appendChild(input);
      return campo;
    }

    return {
      montar: function (container) {
        container.appendChild(criar("h3", "escala-grupo", "Assinaturas"));
        const grade = criar("div", "campos-grade");
        b.pessoas.forEach(function (pessoa, i) {
          grade.appendChild(campoTexto("Profissional " + (i + 1), nome(i + 1, "nome"), pessoa.nome));
          grade.appendChild(campoTexto("Registro " + (i + 1), nome(i + 1, "registro"), pessoa.registro));
        });
        container.appendChild(grade);
      },
      preenchido: function () { return false; },
      completo: function () { return true; },
      relatorio: function () {
        const pessoas = b.pessoas.map(function (pessoa, i) {
          return { nome: valorDe(nome(i + 1, "nome")), registro: valorDe(nome(i + 1, "registro")) };
        }).filter(function (p) { return p.nome || p.registro; });
        return pessoas.length ? [{ tipo: "assinaturas", pessoas: pessoas }] : [];
      }
    };
  }

  /* Leva o resto da aba para outra folha na impressão (ex.: curva de aprendizagem do RAVLT). */
  function blocoQuebra() {
    return {
      montar: function () {},
      preenchido: function () { return false; },
      completo: function () { return true; },
      relatorio: function () { return [{ tipo: "quebraFolha" }]; }
    };
  }

  const TIPOS = {
    opcoes: blocoOpcoes,
    escolhas: blocoEscolhas,
    checklist: blocoChecklist,
    lista: blocoLista,
    tabela: blocoTabela,
    texto: blocoTexto,
    campos: blocoCampos,
    paragrafo: blocoEstatico("paragrafo", "paragrafo"),
    nota: blocoEstatico("escala-legenda", "nota"),
    subtitulo: blocoEstatico("escala-grupo subtitulo", "subtitulo"),
    frase: blocoFrase,
    grafico: blocoGrafico,
    resultados: blocoResultados,
    escore: blocoEscore,
    selecao: blocoSelecao,
    faixas: blocoFaixas,
    quebra: blocoQuebra,
    assinaturas: blocoAssinaturas
  };

  /* ---------- Etapas ---------- */

  function montarResumo(secao) {
    const caixas = secao.def.resumo(secao.api);
    secao.resumoEl.textContent = "";
    caixas.forEach(function (caixa) {
      const dado = criar("div", "resumo-dado" + (caixa.selo !== undefined ? " resumo-largo" : ""));
      dado.appendChild(criar("span", "resumo-rotulo", caixa.rotulo));
      if (caixa.selo !== undefined) {
        const s = criar("span", "selo");
        selo(s, caixa.selo, caixa.nivel);
        dado.appendChild(s);
      } else {
        const valor = criar("span", "resumo-valor");
        valor.appendChild(criar("strong", "", String(caixa.valor)));
        if (caixa.de) valor.appendChild(document.createTextNode(" / " + caixa.de));
        dado.appendChild(valor);
      }
      secao.resumoEl.appendChild(dado);
    });
  }

  function montarSecao(def) {
    const el = document.getElementById("secao-" + def.id);
    if (!el) return;
    const secao = { id: def.id, def: def, el: el, blocos: [], porBloco: {}, resumoEl: null };
    secao.bloco = function (id) { return secao.porBloco[id]; };
    secao.api = { bloco: secao.bloco };

    const cabeca = criar("div", "card-head " + def.id + "-cabecalho");
    if (def.mostrarIdade) {
      /* Idade do paciente só na tela, como referência para o profissional. */
      const linhaTitulo = criar("div", "card-title-linha");
      linhaTitulo.appendChild(criar("h2", "card-title", def.titulo));
      secao.idadeEl = criar("span", "idade-paciente");
      secao.idadeEl.title = "Idade do paciente, calculada pela data de nascimento e pela data da avaliação";
      linhaTitulo.appendChild(secao.idadeEl);
      cabeca.appendChild(linhaTitulo);
    } else {
      cabeca.appendChild(criar("h2", "card-title", def.titulo));
    }
    if (def.descricao) cabeca.appendChild(criar("p", "card-text", def.descricao));
    el.appendChild(cabeca);

    if (def.resumo) {
      secao.resumoEl = criar("div", "escala-resumo " + def.id + "-resumo");
      el.appendChild(secao.resumoEl);
    }

    def.blocos.forEach(function (b, i) {
      const bloco = TIPOS[b.tipo](secao, b);
      bloco.tipo = b.tipo;
      const antes = el.children.length;
      bloco.montar(el);
      /* Classe própria da aba em cada bloco (ex.: "interpretacao-dominios"), para
         poder estilizar ou esconder um bloco sem afetar as outras abas. */
      const classe = def.id + "-" + (b.id || b.tipo + "-" + (i + 1));
      Array.from(el.children).slice(antes).forEach(function (filho) {
        filho.classList.add(classe);
      });
      secao.blocos.push(bloco);
      if (b.id) secao.porBloco[b.id] = bloco;
    });

    secoes.push(secao);
    porId[def.id] = secao;
  }

  function atualizar() {
    secoes.forEach(function (secao) {
      secao.blocos.forEach(function (bloco) {
        if (bloco.atualizar) bloco.atualizar();
      });
      if (secao.resumoEl) montarResumo(secao);
      if (secao.idadeEl) {
        const p = contexto.paciente();
        const idade = p.idade === null || p.idade === undefined ? "—" : p.idade + (p.idade === 1 ? " ano" : " anos");
        secao.idadeEl.textContent = "Idade: " + idade;
      }
    });
  }

  function preenchida(id) {
    const secao = porId[id];
    return !!secao && secao.blocos.some(function (bloco) { return bloco.preenchido(); });
  }

  /* Todos os campos da etapa preenchidos (aba 100%). */
  function completa(id) {
    const secao = porId[id];
    return !!secao && secao.blocos.every(function (bloco) { return bloco.completo(); });
  }

  /* Resultado resumido da etapa (usado no quadro de Humor e comportamento). */
  function resultado(id) {
    const secao = porId[id];
    if (!secao || !secao.def.resultado) return null;
    return secao.def.resultado(secao.api);
  }

  /* Quantas folhas a etapa ocupa na impressão (1 se não der para medir). */
  function folhasNaImpressao(id) {
    const conteudo = relatorio(id);
    if (!conteudo || typeof Relatorio === "undefined") return 1;
    try {
      return Relatorio.gerarPdf([], "", [conteudo], { semDados: true, contarFolhas: true }) || 1;
    } catch (erro) {
      console.warn("Não foi possível medir a impressão.", erro);
      return 1;
    }
  }

  /* Conteúdo da etapa para o relatório, ou null se não houver nada para imprimir.
     Subtítulos dividem a etapa em grupos; os textos fixos de um grupo só entram
     quando algo do grupo foi preenchido. */
  function relatorio(id) {
    const secao = porId[id];
    if (!secao) return null;
    const temDados = preenchida(id);
    /* imprimirVazia (escalas): sai sempre, mesmo sem nada preenchido, com o escore em branco. */
    if (!temDados && !secao.def.sempreImprimir && !secao.def.imprimirVazia) return null;

    const blocos = [];
    const r = resultado(id);
    if (r && secao.def.resumo) {
      /* Caixas com soTela (ex.: Dependências da Katz) ficam só na tela. */
      const caixas = secao.def.resumo(secao.api).filter(function (caixa) {
        return caixa.selo !== "" && !caixa.soTela;
      }).map(function (caixa) {
        /* Na impressão sai só o escore, sem o máximo (ex.: "14", não "14 / 30"). */
        return [caixa.rotulo, caixa.selo !== undefined ? caixa.selo : String(caixa.valor)];
      });
      if (caixas.length) blocos.push({ tipo: "caixas", caixas: caixas });
    }

    const impressao = secao.def.impressao || {};
    const grupos = [[]];
    secao.blocos.forEach(function (bloco) {
      if (bloco.tipo === "subtitulo") grupos.push([]);
      grupos[grupos.length - 1].push(bloco);
    });
    /* Blocos dos grupos indicados, na ordem dada; titulos dá um subtítulo a um grupo
       (usado quando a etapa sai junto com outra, sem o próprio título). */
    function blocosDosGrupos(ordem, titulos, destino) {
      ordem.forEach(function (indice) {
        const grupo = grupos[indice] || [];
        const grupoPreenchido = !!secao.def.imprimirVazia || grupo.some(function (bloco) { return bloco.preenchido(); });
        const subtitulo = titulos && titulos[indice];
        if (subtitulo && grupoPreenchido) destino.push({ tipo: "subtitulo", texto: subtitulo, soJunto: true });
        grupo.forEach(function (bloco) {
          bloco.relatorio(grupoPreenchido).forEach(function (item) { destino.push(item); });
        });
      });
      return destino;
    }
    /* A impressão pode trocar a ordem dos grupos (ordemGrupos) e mandar alguns para
       outra folha (aparte: ex.: o Teste das Trilhas sai abaixo do Stroop Test). */
    blocosDosGrupos(impressao.ordemGrupos || grupos.map(function (g, i) { return i; }), impressao.tituloGrupos, blocos);
    const aparte = impressao.aparte ? blocosDosGrupos(impressao.aparte.grupos, null, []) : [];

    if (!blocos.length && !aparte.length) return null;
    return {
      titulo: secao.def.tituloImpressao || secao.def.titulo,
      tamanhoTituloIngles: secao.def.tamanhoTituloIngles || null,
      subtitulo: secao.def.subtituloImpressao || "",
      blocos: blocos,
      juntarCom: impressao.juntarCom || null,
      espacoAntes: impressao.espacoAntes || 0,
      /* Junto de outra etapa, sai sem o próprio título (ex.: Atenção, na folha da Memória). */
      semTituloJunto: !!impressao.semTituloJunto,
      espacamento: impressao.espacamento || 1,
      variasFolhas: !!impressao.variasFolhas,
      aparte: aparte.length ? {
        titulo: impressao.aparte.titulo || secao.def.titulo,
        tamanhoTituloIngles: null,
        subtitulo: "",
        blocos: aparte,
        juntarCom: impressao.aparte.juntarCom || null,
        /* Sai logo depois desta etapa (que precisa vir depois no menu). */
        depoisDe: impressao.aparte.juntarCom || null,
        espacamento: 1,
        variasFolhas: false
      } : null
    };
  }

  function iniciar(formulario, opcoes) {
    form = formulario;
    contexto = Object.assign(contexto, opcoes || {});
    DEFINICOES.forEach(montarSecao);
    atualizar();
  }

  return {
    iniciar: iniciar,
    atualizar: atualizar,
    preenchida: preenchida,
    completa: completa,
    resultado: resultado,
    relatorio: relatorio,
    existe: function (id) { return !!porId[id]; }
  };
})();
