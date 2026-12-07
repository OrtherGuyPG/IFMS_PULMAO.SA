// =========================================================
// BLOQUEIO DE ACESSO DIRETO SEM LOGIN (EXIGE ID DO SUPABASE)
// =========================================================
const usuarioIdSessao = localStorage.getItem("usuario_id");
const usuarioEmailSessao = localStorage.getItem("usuario_logado");

if (!usuarioIdSessao || !usuarioEmailSessao) {
    window.location.replace("l.html");
}

// =========================================================
// CONEXÃO COM O SUPABASE
// =========================================================
const SUPABASE_URL = "https://kjhqhrnkxcgjnebalykq.supabase.co";
const SUPABASE_KEY = "sb_publishable_XerA1LkwdFnhdOFV5TB5iw_y8slJZhC";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let registrosUsuario = [];
let filtroModuloAtual = "todas";      // 'todas', 'ar' ou 'solo'
let filtroQualidadeAtual = "todas";   // 'todas', 'boa', 'media' ou 'ruim'

// Mostra e-mail + ID no cabeçalho e permite sair para l.html
document.addEventListener("DOMContentLoaded", () => {
    const uid = localStorage.getItem("usuario_id");
    const email = localStorage.getItem("usuario_logado");
    const badgeUsuario = document.getElementById("usuario-ativo");

    if (uid && email && badgeUsuario) {
        badgeUsuario.textContent = `● User -  ${email} (Sair)`;
        badgeUsuario.style.cursor = "pointer";
        badgeUsuario.title = "Clique para sair e voltar ao login";
        badgeUsuario.onclick = () => {
            localStorage.removeItem("usuario_id");
            localStorage.removeItem("usuario_logado");
            window.location.href = "l.html";
        };
    }
});

// =========================================================
// CÁLCULOS DE QUALIDADE DO AR
// =========================================================

function temperatura(temp) {
    if (temp >= 15 && temp <= 25) return 'boa';
    else if (temp >= 26 && temp <= 31) return 'media';
    else if (temp < 15) return 'boa';
    else return 'ruim';
}

function Umidade(umi) {
    if (umi < 40) return 'ruim';
    else if (umi >= 40 && umi <= 60) return 'media';
    else return 'boa';
}

function particula(part) {
    if (part >= 0 && part <= 9) return 'boa';
    else if (part > 9 && part <= 25) return 'media';
    else return 'ruim';
}

// =========================================================
// CÁLCULOS DE QUALIDADE DO SOLO (pH, INFILTRAÇÃO, DENSIDADE)
// =========================================================

function avaliarPh(ph) {
    if (ph >= 5.5 && ph <= 6.8) return 'boa';
    else if ((ph >= 5.0 && ph < 5.5) || (ph > 6.8 && ph <= 7.5)) return 'media';
    else return 'ruim';
}

function avaliarInfiltracao(nivel) {
    if (nivel === 'medio') return 'boa';
    if (nivel === 'baixo') return 'media';
    return 'ruim';
}

function avaliarDensidade(nivel) {
    if (nivel === 'baixo') return 'boa';
    if (nivel === 'medio') return 'media';
    return 'ruim';
}

function calcularPontos(status) {
    if (status === 'boa') return 3;
    if (status === 'media') return 2;
    return -1;
}

// =========================================================
// 1A. SALVAR MEDIÇÃO DE AR NA TABELA 'medicoes'
// =========================================================

async function medicao() {
    const uid = Number(localStorage.getItem("usuario_id"));
    const email = localStorage.getItem("usuario_logado");

    const tempInput = document.getElementById("Temperatura").value;
    const umiInput = document.getElementById("Umidade").value;
    const partInput = document.getElementById("Particula").value;

    if (tempInput === "" || umiInput === "" || partInput === "") {
        alert("Preencha todos os campos antes de medir!");
        return;
    }

    const temp = Number(tempInput);
    const umi = Number(umiInput);
    const part = Number(partInput);

    const pontos = calcularPontos(temperatura(temp))
                 + calcularPontos(Umidade(umi))
                 + calcularPontos(particula(part));

    let qualidade_final = "Qualidade do ar ruim";
    if (pontos >= 5) qualidade_final = "Boa qualidade do ar";
    else if (pontos >= 3) qualidade_final = "Qualidade do ar média";

    const { error } = await db
        .from('medicoes')
        .insert([{
            usuario_id: uid,
            usuario_email: email,
            temperatura: temp,
            umidade: umi,
            particulas: part,
            pontuacao: pontos,
            qualidade: qualidade_final
        }]);

    if (error) {
        alert(`Erro ao salvar medição de ar: ${error.message}`);
        return;
    }

    localStorage.setItem("ultimo_modulo", "ar");
    window.location.href = "resultado.html";
}

// =========================================================
// 1B. SALVAR MEDIÇÃO DE SOLO NA TABELA ÚNICA 'medicoes_solo'
// =========================================================

async function medicaoSolo() {
    const uid = Number(localStorage.getItem("usuario_id"));
    const email = localStorage.getItem("usuario_logado");

    const phInput = document.getElementById("phSolo").value;
    const infiltracao = document.getElementById("infiltracaoSolo").value;
    const densidade = document.getElementById("densidadeSolo").value;

    if (phInput === "" || !infiltracao || !densidade) {
        alert("Preencha o pH, a infiltração e a densidade do solo!");
        return;
    }

    const ph = Number(phInput);

    const pontos = calcularPontos(avaliarPh(ph))
                 + calcularPontos(avaliarInfiltracao(infiltracao))
                 + calcularPontos(avaliarDensidade(densidade));

    let qualidade_final = "Qualidade do solo ruim";
    if (pontos >= 5) qualidade_final = "Boa qualidade do solo";
    else if (pontos >= 3) qualidade_final = "Qualidade do solo média";

    const { error } = await db
        .from('medicoes_solo')
        .insert([{
            usuario_id: uid,
            usuario_email: email,
            ph: ph,
            infiltracao: infiltracao,
            densidade: densidade,
            pontuacao: pontos,
            qualidade: qualidade_final
        }]);

    if (error) {
        alert(`Erro ao salvar medição de solo: ${error.message}`);
        return;
    }

    localStorage.setItem("ultimo_modulo", "solo");
    window.location.href = "resultado.html";
}

// =========================================================
// 2. RESULTADO UNIFICADO (BUSCA DA TABELA CERTA: AR OU SOLO)
// =========================================================

async function mostrar() {
    const uid = Number(localStorage.getItem("usuario_id"));
    const email = localStorage.getItem("usuario_logado");

    const [resAr, resSolo] = await Promise.all([
        db.from('medicoes').select('*').eq('usuario_id', uid).order('id', { ascending: false }).limit(1),
        db.from('medicoes_solo').select('*').eq('usuario_id', uid).order('id', { ascending: false }).limit(1)
    ]);

    const ultimoAr = resAr.data && resAr.data[0] ? { ...resAr.data[0], modulo: 'ar' } : null;
    const ultimoSolo = resSolo.data && resSolo.data[0] ? { ...resSolo.data[0], modulo: 'solo' } : null;

    let ultima = null;
    if (ultimoAr && ultimoSolo) {
        ultima = new Date(ultimoSolo.created_at) >= new Date(ultimoAr.created_at) ? ultimoSolo : ultimoAr;
    } else {
        ultima = ultimoSolo || ultimoAr;
    }

    if (!ultima) {
        document.getElementById("resultado").textContent = "Nenhuma medição encontrada";
        document.getElementById("pontuacao").textContent = ` ${email}`;
        document.getElementById("mensagem").textContent = "Volte à Landing Page e realize uma análise de Ar ou Solo.";
        return;
    }

    const ehSolo = ultima.modulo === 'solo';

    document.getElementById("resultado").textContent = ultima.qualidade;
    document.getElementById("pontuacao").textContent = `Sua pontuação total: ${ultima.pontuacao} `;

    const msgEl = document.getElementById("mensagem");
    const btnNova = document.getElementById("btn-nova-medicao");

    if (ehSolo) {
        document.getElementById("tag-relatorio").textContent = "RELATÓRIO DE SOLO";
        document.getElementById("subtitulo-relatorio").textContent = "Confira a análise agronômica e de segurança do terreno.";
        document.getElementById("icone-principal").textContent = "🌱";
        document.getElementById("tag-qualidade-geral").textContent = "QUALIDADE GERAL DO SOLO";
        btnNova.onclick = () => window.location.href = "medidor_solo.html";

        if (ultima.pontuacao >= 5) {
            msgEl.textContent = "Solo equilibrado, bem drenado e seguro para cultivo e manejo na região.";
        } else if (ultima.pontuacao >= 3) {
            msgEl.textContent = "Solo com restrições moderadas (pH, infiltração ou compactação). Recomenda-se correção antes do plantio.";
        } else {
            msgEl.textContent = "Alerta de solo: condições críticas que dificultam o plantio e a retenção de nutrientes na região.";
        }

        preencherCard(1, "", "Nível de pH", `${ultima.ph} pH`, avaliarPh(Number(ultima.ph)));
        preencherCard(2, "", "Infiltração", ultima.infiltracao, avaliarInfiltracao(ultima.infiltracao));
        preencherCard(3, "", "Densidade", ultima.densidade, avaliarDensidade(ultima.densidade));
    } else {
        document.getElementById("tag-relatorio").textContent = "RELATÓRIO ATMOSFÉRICO";
        document.getElementById("subtitulo-relatorio").textContent = "Confira a análise das condições do ar no ambiente.";
        document.getElementById("icone-principal").textContent = "🌬️";
        document.getElementById("tag-qualidade-geral").textContent = "QUALIDADE GERAL DO AR";
        btnNova.onclick = () => window.location.href = "pagina_medidor.html";

        if (ultima.pontuacao >= 5) {
            msgEl.textContent = "Condições atmosféricas favoráveis e seguras para atividades ao ar livre.";
        } else if (ultima.pontuacao >= 3) {
            msgEl.textContent = "Qualidade moderada. Pessoas sensíveis devem evitar esforços prolongados.";
        } else {
            msgEl.textContent = "Alerta ambiental: índices fora do ideal. Recomenda-se ventilação e cuidado.";
        }

        preencherCard(1, "", "Temperatura", `${ultima.temperatura} °C`, temperatura(Number(ultima.temperatura)));
        preencherCard(2, "", "Umidade", `${ultima.umidade} %`, Umidade(Number(ultima.umidade)));
        preencherCard(3, "", "Partículas PM2.5", `${ultima.particulas} µg/m³`, particula(Number(ultima.particulas)));
    }
}

function preencherCard(numero, icone, titulo, valor, status) {
    document.getElementById(`card${numero}Icone`).textContent = icone;
    document.getElementById(`card${numero}Titulo`).textContent = titulo;
    document.getElementById(`card${numero}Valor`).textContent = valor;
    const elStatus = document.getElementById(`card${numero}Status`);
    elStatus.textContent = status.toUpperCase();
    elStatus.className = `status ${status}`;
}

// =========================================================
// 3. REPOSITÓRIO UNIFICADO (CARREGA 'medicoes' + 'medicoes_solo')
// =========================================================

async function carregarHistorico() {
    const uid = Number(localStorage.getItem("usuario_id"));
    const email = localStorage.getItem("usuario_logado");

    const subtitulo = document.getElementById("subtitulo-usuario");
    if (subtitulo) {
        subtitulo.textContent = `Registros vinculados de (${email})`;
    }

    const [resAr, resSolo] = await Promise.all([
        db.from('medicoes').select('*').eq('usuario_id', uid),
        db.from('medicoes_solo').select('*').eq('usuario_id', uid)
    ]);

    const tbody = document.getElementById("corpo-tabela");

    if (resAr.error || resSolo.error) {
        const erroMsg = (resAr.error || resSolo.error).message;
        tbody.innerHTML = `<tr><td colspan="7" class="tabela-aviso">Erro ao carregar dados: ${erroMsg}</td></tr>`;
        return;
    }

    const listaAr = (resAr.data || []).map(item => ({ ...item, modulo: 'ar' }));
    const listaSolo = (resSolo.data || []).map(item => ({ ...item, modulo: 'solo' }));

    registrosUsuario = [...listaAr, ...listaSolo].sort(
        (a, b) => new Date(b.created_at) - new Date(a.created_at)
    );

    aplicarFiltrosCombinados();
}

// =========================================================
// FILTROS COMBINADOS (MÓDULO PERMANENTE + QUALIDADE MARCAR/DESMARCAR)
// =========================================================

function selecionarModulo(modulo, botaoClicado) {
    filtroModuloAtual = modulo;
    document.querySelectorAll(".btn-modulo").forEach(btn => btn.classList.remove("ativo"));
    botaoClicado.classList.add("ativo");
    aplicarFiltrosCombinados();
}

function selecionarQualidade(qualidade, botaoClicado) {
    if (filtroQualidadeAtual === qualidade) {
        filtroQualidadeAtual = "todas";
        botaoClicado.classList.remove("ativo");
    } else {
        filtroQualidadeAtual = qualidade;
        document.querySelectorAll(".btn-qualidade").forEach(btn => btn.classList.remove("ativo"));
        botaoClicado.classList.add("ativo");
    }
    aplicarFiltrosCombinados();
}

function aplicarFiltrosCombinados() {
    let listaFiltrada = registrosUsuario;

    if (filtroModuloAtual === "ar") {
        listaFiltrada = listaFiltrada.filter(item => item.modulo === "ar");
    } else if (filtroModuloAtual === "solo") {
        listaFiltrada = listaFiltrada.filter(item => item.modulo === "solo");
    }

    if (filtroQualidadeAtual === "boa") {
        listaFiltrada = listaFiltrada.filter(item => item.pontuacao >= 5);
    } else if (filtroQualidadeAtual === "media") {
        listaFiltrada = listaFiltrada.filter(item => item.pontuacao >= 3 && item.pontuacao <= 4);
    } else if (filtroQualidadeAtual === "ruim") {
        listaFiltrada = listaFiltrada.filter(item => item.pontuacao < 3);
    }

    atualizarResumo(listaFiltrada);
    renderizarTabela(listaFiltrada);
}

function atualizarResumo(lista) {
    const totalEl = document.getElementById("total-registros");
    const mediaEl = document.getElementById("media-pontuacao");
    const condicaoEl = document.getElementById("condicao-predominante");

    if (!totalEl) return;
    totalEl.textContent = lista.length;

    if (lista.length === 0) {
        mediaEl.textContent = "--";
        condicaoEl.textContent = "--";
        return;
    }

    const somaPontos = lista.reduce((acc, item) => acc + Number(item.pontuacao), 0);
    const media = (somaPontos / lista.length).toFixed(1);
    mediaEl.textContent = `${media} pts`;

    if (media >= 5) condicaoEl.textContent = "Boa";
    else if (media >= 3) condicaoEl.textContent = "Média";
    else condicaoEl.textContent = "Ruim";
}

function renderizarTabela(lista) {
    const tbody = document.getElementById("corpo-tabela");
    const checkTodos = document.getElementById("check-todos");
    if (checkTodos) checkTodos.checked = false;

    if (lista.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="tabela-aviso">Nenhuma medição encontrada para esta combinação de filtros.</td></tr>`;
        atualizarSelecao();
        return;
    }

    tbody.innerHTML = lista.map((item) => {
        const dataObj = new Date(item.created_at);
        const dataDia = dataObj.toLocaleDateString("pt-BR");
        const dataHora = dataObj.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

        let classeCor = "";
        let textoBadge = "Boa";
        if (item.pontuacao >= 3 && item.pontuacao <= 4) {
            classeCor = "media";
            textoBadge = "Média";
        } else if (item.pontuacao < 3) {
            classeCor = "ruim";
            textoBadge = "Ruim";
        }

        const ehSolo = item.modulo === 'solo';
        const badgeModulo = ehSolo
            ? `<span class="badge-modulo solo">🌱 Solo</span>`
            : `<span class="badge-modulo">🌬️ Ar</span>`;

        const resumoParametros = ehSolo
            ? `pH: <strong>${item.ph}</strong> · Infiltração: <strong>${item.infiltracao}</strong> · Densidade: <strong>${item.densidade}</strong>`
            : `Temp: <strong>${item.temperatura}°C</strong> · Umi: <strong>${item.umidade}%</strong> · PM2.5: <strong>${item.particulas} µg/m³</strong>`;

        return `
            <tr>
                <td style="text-align: center;">
                    <input type="checkbox" class="check-tabela check-registro" data-id="${item.id}" data-modulo="${item.modulo}" onchange="atualizarSelecao()">
                </td>
                <td>
                    <div class="data-celula">
                        <strong>${dataDia} às ${dataHora}</strong>
                        <small>Medição #${item.id}</small>
                    </div>
                </td>
                <td>${badgeModulo}</td>
                <td>${resumoParametros}</td>
                <td><strong>${item.pontuacao} pts</strong></td>
                <td><span class="badge-qualidade ${classeCor}">${textoBadge}</span></td>
                <td style="text-align: center;">
                    <button type="button" class="btn-excluir" onclick="excluirMedicao(${item.id}, '${item.modulo}')">Excluir</button>
                </td>
            </tr>
        `;
    }).join("");

    atualizarSelecao();
}

// =========================================================
// SELEÇÃO E EXCLUSÃO EM LOTE NAS DUAS TABELAS
// =========================================================

function toggleSelecionarTodos(checkboxMestre) {
    document.querySelectorAll(".check-registro").forEach(cb => {
        cb.checked = checkboxMestre.checked;
    });
    atualizarSelecao();
}

function atualizarSelecao() {
    const todosCheckboxes = document.querySelectorAll(".check-registro");
    const selecionados = document.querySelectorAll(".check-registro:checked");
    const btnMassa = document.getElementById("btn-excluir-selecionados");
    const checkTodos = document.getElementById("check-todos");

    todosCheckboxes.forEach(cb => {
        const linha = cb.closest("tr");
        if (linha) linha.classList.toggle("linha-selecionada", cb.checked);
    });

    if (checkTodos) {
        checkTodos.checked = todosCheckboxes.length > 0 && selecionados.length === todosCheckboxes.length;
    }

    if (btnMassa) {
        if (selecionados.length > 0) {
            btnMassa.style.display = "inline-block";
            btnMassa.textContent = `Excluir selecionados (${selecionados.length})`;
        } else {
            btnMassa.style.display = "none";
        }
    }
}

async function excluirSelecionados() {
    const selecionados = Array.from(document.querySelectorAll(".check-registro:checked"));
    if (selecionados.length === 0) return;

    if (!confirm(`Deseja realmente excluir ${selecionados.length} ${selecionados.length === 1 ? 'medição selecionada' : 'medições selecionadas'}?`)) return;

    const idsAr = selecionados.filter(cb => cb.dataset.modulo === 'ar').map(cb => Number(cb.dataset.id));
    const idsSolo = selecionados.filter(cb => cb.dataset.modulo === 'solo').map(cb => Number(cb.dataset.id));

    const promessas = [];
    if (idsAr.length > 0) promessas.push(db.from('medicoes').delete().in('id', idsAr));
    if (idsSolo.length > 0) promessas.push(db.from('medicoes_solo').delete().in('id', idsSolo));

    const resultados = await Promise.all(promessas);
    const erroEncontrado = resultados.find(r => r.error);

    if (erroEncontrado) {
        alert(`Erro ao excluir: ${erroEncontrado.error.message}`);
        return;
    }

    carregarHistorico();
}

async function excluirMedicao(id, modulo) {
    if (!confirm("Deseja realmente excluir esta medição?")) return;

    const tabela = modulo === 'solo' ? 'medicoes_solo' : 'medicoes';
    const { error } = await db.from(tabela).delete().eq('id', id);

    if (error) {
        alert(`Erro ao excluir: ${error.message}`);
        return;
    }
    carregarHistorico();
}