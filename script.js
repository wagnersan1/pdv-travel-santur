// =======================================================================================
// ARQUIVO: script.js — Travel Santur PDV
// Chama o Cloudflare Worker que fala direto com o Google Sheets API v4.
// =======================================================================================

var WORKER_URL = 'https://pdv-travel-santur.wagnerbarrossantana.workers.dev';
var CATALOGO_WORKER_URL = 'https://catalogo-travel-santur.wagnerbarrossantana.workers.dev';
var BASE_URL = window.location.origin + '/';

/**
 * Busca os produtos publicados no catálogo (catalogo.travelsantur.com).
 * É um sistema separado (planilha e Worker próprios) — aqui só lemos os
 * itens com status "PUBLISHED" para exibição, sem misturar com a aba
 * SERVICOS do PDV (que tem preço por faixa etária, usado nas vendas).
 */
function getCatalogo() {
    return fetch(CATALOGO_WORKER_URL + '/items').then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
    }).then(function (lista) {
        var publicados = lista.filter(function (i) { return i.status === 'PUBLISHED'; });
        return Promise.all(publicados.map(function (i) {
            return fetch(CATALOGO_WORKER_URL + '/items/' + encodeURIComponent(i.destination_id))
                .then(function (r) { return r.ok ? r.json() : null; })
                .catch(function () { return null; });
        })).then(function (detalhes) { return detalhes.filter(Boolean); });
    });
}

/** Token de sessão guardado junto com o usuário no login. */
function getTokenSessao() {
    try {
        var u = JSON.parse(localStorage.getItem('user') || 'null');
        return u && u.token ? u.token : null;
    } catch (e) {
        return null;
    }
}

function api(fn, args) {
    var route = '/api/' + fn.replace(/([A-Z])/g, function(m) { return '-' + m.toLowerCase(); });
    
    // Mapa de rotas exatas
    var routeMap = {
        'login':                  '/api/login',
        'getDashboardData':       '/api/dashboard',
        'getDashboardEmpresa':    '/api/dashboard/empresa',
        'getDashboardVendedores': '/api/dashboard/vendedores',
        'guardarVenta':           '/api/ventas/guardar',
        'getVentas':              '/api/ventas/lista',
        'getClientes':            '/api/clientes',
        'buscarClientes':         '/api/clientes/buscar',
        'addCliente':             '/api/clientes/add',
        'editarCliente':          '/api/clientes/edit',
        'deletarCliente':         '/api/clientes/delete',
        'getServicos':            '/api/servicos',
        'buscarServicos':         '/api/servicos/buscar',
        'guardarNovoServico':     '/api/servicos/add',
        'editarServico':          '/api/servicos/edit',
        'apagarServico':          '/api/servicos/delete',
        'enviarWhatsapp':         '/api/whatsapp/enviar',
        'statusWhatsapp':         '/api/whatsapp/status',
        'criarModeloWhatsapp':    '/api/whatsapp/criar-modelo',
        'getFuncionarios':        '/api/funcionarios',
        'addFuncionario':         '/api/funcionarios/add',
        'editarFuncionario':      '/api/funcionarios/edit',
        'deletarFuncionario':     '/api/funcionarios/delete',
        'getFornecedores':        '/api/fornecedores',
        'salvarFornecedor':       '/api/fornecedores/add',
        'editarFornecedor':       '/api/fornecedores/edit',
        'apagarFornecedor':       '/api/fornecedores/delete',
        'getUltimoSaldo':         '/api/caja/saldo',
        'registrarMovimiento':    '/api/caja/movimiento',
        'getTaxaCambio':          '/api/cambio',
        'registrarPagamento':     '/api/pagamentos/registrar',
        'getLiquidacao':          '/api/comissoes/liquidacao',
        'pagarComissoes':         '/api/comissoes/pagar',
        'previaImportacao':       '/api/importar/vendas/previa',
        'executarImportacao':     '/api/importar/vendas/executar',
        'apagarVenda':            '/api/ventas/apagar',
        'getCadastros':           '/api/cadastros/lista',
        'salvarCadastro':         '/api/cadastros/salvar',
        'getOpcoesGastos':        '/api/gastos/opcoes',
        'getGastos':              '/api/gastos/lista',
        'salvarGasto':            '/api/gastos/salvar',
        'liquidarGastos':         '/api/gastos/liquidar',
        'apagarGasto':            '/api/gastos/apagar',
        'vincularVendaGasto':     '/api/gastos/vincular',
        'salvarPresenca':         '/api/equipe/presenca/salvar',
        'getPresencas':           '/api/equipe/presenca/lista',
        'calcularLiquidacaoSalario': '/api/equipe/liquidacao/calcular',
        'salvarLiquidacaoSalario':   '/api/equipe/liquidacao/salvar',
        'getLiquidacoesSalario':  '/api/equipe/liquidacao/lista',
        'salvarComissaoSemanal':  '/api/equipe/comissao/salvar',
        'getPagamentosEquipe':    '/api/equipe/pagamentos',
        'getFluxoCaixa':          '/api/fluxo',
        'previaImportacaoGastos': '/api/importar/gastos/previa',
        'executarImportacaoGastos': '/api/importar/gastos/executar'
    };

    var path = routeMap[fn] || ('/api/' + fn);
    
    // Monta o body com os argumentos nomeados conforme o Worker espera
    var bodyArgs = args || [];
    var body = {};
    
    var argNames = {
        'login':               ['user','password'],
        'getDashboardData':    ['usuarioStr','filtroDatas'],
        'getDashboardEmpresa': ['usuarioStr','filtroDatas'],
        'guardarVenta':        ['d','usuario'],
        'getVentas':           ['filtros','usuarioStr'],
        'buscarClientes':      ['texto'],
        'addCliente':          ['d'],
        'editarCliente':       ['d'],
        'deletarCliente':      ['id'],
        'buscarServicos':      ['texto'],
        'guardarNovoServico':  ['d','usuario'],
        'editarServico':       ['id','d','usuario'],
        'apagarServico':       ['id','usuario'],
        'enviarWhatsapp':      ['d'],
        'addFuncionario':      ['data','usuario'],
        'editarFuncionario':   ['data','usuario'],
        'deletarFuncionario':  ['id','usuario'],
        'salvarFornecedor':    ['dados','usuario'],
        'editarFornecedor':    ['dados','usuario'],
        'apagarFornecedor':    ['id','usuario'],
        'registrarMovimiento': ['d'],
        'getTaxaCambio':       ['moedaDesejada'],
        'registrarPagamento':  ['d','usuario'],
        'getLiquidacao':       ['filtro'],
        'pagarComissoes':      ['d'],
        'previaImportacao':    ['d'],
        'executarImportacao':  ['d'],
        'apagarVenda':         ['d'],
        'salvarCadastro':      ['d'],
        'getGastos':           ['filtro'],
        'salvarGasto':         ['d'],
        'liquidarGastos':      ['d'],
        'apagarGasto':         ['id'],
        'vincularVendaGasto':  ['d'],
        'salvarPresenca':      ['d'],
        'getPresencas':        ['filtro'],
        'calcularLiquidacaoSalario': ['d'],
        'salvarLiquidacaoSalario':   ['d'],
        'getLiquidacoesSalario': ['filtro'],
        'salvarComissaoSemanal': ['d'],
        'getPagamentosEquipe': ['filtro'],
        'previaImportacaoGastos': ['d'],
        'executarImportacaoGastos': ['d']
    };
    
    var names = argNames[fn] || [];
    for (var i = 0; i < names.length; i++) {
        body[names[i]] = bodyArgs[i] !== undefined ? bodyArgs[i] : null;
    }

    // Token de sessão devolvido pelo login (o Worker não confia mais no
    // usuário enviado no corpo: ele identifica quem chama pelo token).
    var headers = { 'Content-Type': 'application/json' };
    var token = getTokenSessao();
    if (token && fn !== 'login') headers['Authorization'] = 'Bearer ' + token;

    return fetch(WORKER_URL + path, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(body)
    }).then(function(r) {
        return r.json().catch(function () { return {}; }).then(function (data) {
            if (r.status === 401 && fn !== 'login' && !window.__sessaoExpirada) {
                // Sessão expirada, senha trocada ou funcionário desativado.
                window.__sessaoExpirada = true; // evita vários alertas com chamadas em paralelo
                localStorage.removeItem('user');
                alert('Sua sessão expirou. Faça login novamente.');
                window.location.href = BASE_URL + 'login.html';
            }
            if (!r.ok) throw new Error((data && (data.error || data.message)) || ('HTTP ' + r.status));
            return data;
        });
    });
}

/**
 * Lista única de páginas do sistema (chave usada em protegerPagina() e rótulo
 * amigável para a UI de permissões em funcionario.html).
 */
var PAGINAS_SISTEMA = [
    { key: 'index',            label: 'Dashboard (Início)' },
    { key: 'ventas',           label: 'Ventas' },
    { key: 'clientes',         label: 'Clientes' },
    { key: 'caja',             label: 'Caja' },
    { key: 'fatura',           label: 'Fatura' },
    { key: 'servicos',         label: 'Serviços' },
    { key: 'fornecedores',     label: 'Fornecedores' },
    { key: 'funcionario',      label: 'Funcionarios' },
    { key: 'dashboard',        label: 'Dashboard Vendedor' },
    { key: 'dashboardEmpresa', label: 'Dashboard Empresa' },
    { key: 'listaVentas',      label: 'Reportes (Histórico)' },
    { key: 'painel',           label: 'Painel Avançado' },
    { key: 'comissoes',        label: 'Comissões (Liquidação)' },
    { key: 'gastos',           label: 'Gastos' },
    { key: 'equipe',           label: 'Equipe (Assistência e Salários)' },
    { key: 'fluxo',            label: 'Fluxo de Caixa' }
];

/** Páginas que todo funcionário vê: o próprio painel e as próprias comissões. */
var PAGINAS_PADRAO = ['index', 'comissoes'];

/** Papéis/funções válidos no sistema (usado no <select> de funcionario.html). */
var FUNCOES_SISTEMA = ['ADMIN', 'SEO', 'GERENTE', 'PROMOTOR', 'PROMOTOR EXTERNO', 'VENDEDOR', 'CAJA'];

/**
 * ADMIN e SEO têm acesso total fixo (não editável). Todo o resto — inclusive
 * GERENTE — começa só com "index" (o próprio dashboard: seu faturamento e
 * desempenho) e só ganha as demais páginas se um Admin/Gerente/SEO marcar
 * explicitamente em Funcionarios > Permissões extras (`extra`, vindo de
 * user.permissoes, gravado na aba FUNCIONARIOS/coluna PERMISION).
 */
function getPermisos(funcao, extra) {
    var TUDO = PAGINAS_SISTEMA.map(function (p) { return p.key; });
    var chave = (funcao || '').toUpperCase().replace('ESTERNO', 'EXTERNO'); // aceita "Esterno"/"Externo"

    if (chave === 'ADMIN' || chave === 'SEO') {
        return { paginas: TUDO, acciones: ['crear', 'editar', 'eliminar', 'ver'] };
    }

    var accionesPorFuncao = {
        GERENTE: ['crear', 'editar', 'ver'],
        PROMOTOR: ['crear', 'ver'],
        VENDEDOR: ['crear', 'ver'],
        CAJA: ['crear', 'ver'],
        'PROMOTOR EXTERNO': ['ver']
    };
    var acciones = accionesPorFuncao[chave] || ['ver'];

    var paginas = PAGINAS_PADRAO.slice();
    (extra || []).forEach(function (p) {
        if (paginas.indexOf(p) === -1) paginas.push(p);
    });
    return { paginas: paginas, acciones: acciones };
}

function logout() {
    localStorage.removeItem('user');
    window.location.href = BASE_URL + 'login.html';
}

function abrir(page) {
    window.location.href = BASE_URL + page + '.html';
}

function verificarLogin() {
    var user = JSON.parse(localStorage.getItem('user') || 'null');
    if (!user || !user.id) {
        window.location.href = BASE_URL + 'login.html';
        return null;
    }
    return user;
}

/**
 * Guarda de acesso por página: exige login e confere se o papel do usuário
 * pode abrir "pageKey" (conforme getPermisos). Redireciona ao index se negado.
 * Isso evita que um usuário comum navegue por engano/URL direta para telas que
 * não deveria ver — não substitui a validação de permissões no backend.
 */
function protegerPagina(pageKey) {
    var user = verificarLogin();
    if (!user) return null;

    var permisos = getPermisos(user.funcao, user.permissoes);
    if (permisos.paginas.indexOf(pageKey) === -1) {
        alert('⛔ Acesso Negado\n\nVocê não tem permissão para acessar esta página.');
        window.location.href = BASE_URL + 'index.html';
        return null;
    }
    return user;
}

function mostrarUsuario() {
    var user = verificarLogin();
    if (user) {
        var el = document.querySelector('.user');
        if (el) el.innerHTML = '👤 ' + escapeHtml(user.nome) + ' (' + escapeHtml(user.funcao) + ')';
    }
}

function formatMoney(valor) {
    return Number(valor).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function formatDate(data) {
    return new Date(data).toLocaleDateString('es-AR');
}
function alerta(msg)    { alert(msg); }
function confirmar(msg) { return confirm(msg); }

/**
 * Escapa texto antes de injetar em innerHTML, prevenindo XSS armazenado
 * (ex.: nome de cliente/serviço contendo "<script>" ou aspas).
 */
function escapeHtml(str) {
    if (str === undefined || str === null) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
