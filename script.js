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
        'registrarPagamento':     '/api/pagamentos/registrar'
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
        'addFuncionario':      ['data','usuario'],
        'editarFuncionario':   ['data','usuario'],
        'deletarFuncionario':  ['id','usuario'],
        'salvarFornecedor':    ['dados','usuario'],
        'editarFornecedor':    ['dados','usuario'],
        'apagarFornecedor':    ['id','usuario'],
        'registrarMovimiento': ['d'],
        'getTaxaCambio':       ['moedaDesejada'],
        'registrarPagamento':  ['d','usuario']
    };
    
    var names = argNames[fn] || [];
    for (var i = 0; i < names.length; i++) {
        body[names[i]] = bodyArgs[i] !== undefined ? bodyArgs[i] : null;
    }

    return fetch(WORKER_URL + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    }).then(function(r) {
        return r.json().catch(function () { return {}; }).then(function (data) {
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
    { key: 'painel',           label: 'Painel Avançado' }
];

/** Papéis/funções válidos no sistema (usado no <select> de funcionario.html). */
var FUNCOES_SISTEMA = ['ADMIN', 'SEO', 'GERENTE', 'PROMOTOR', 'PROMOTOR EXTERNO', 'VENDEDOR', 'CAJA'];

/**
 * Permissões por papel (padrão do sistema) mescladas com permissões extras
 * concedidas individualmente a um funcionário (ex.: um VENDEDOR que também
 * pode acessar "caja"). `extra` vem de user.permissoes (gravado na aba
 * FUNCIONARIOS, coluna PERMISION, e devolvido pelo login/getFuncionarios).
 */
function getPermisos(funcao, extra) {
    var TUDO = PAGINAS_SISTEMA.map(function (p) { return p.key; });
    var permisos = {
        ADMIN:    { paginas: TUDO, acciones: ['crear', 'editar', 'eliminar', 'ver'] },
        SEO:      { paginas: TUDO, acciones: ['crear', 'editar', 'eliminar', 'ver'] },
        GERENTE:  { paginas: ['index', 'ventas', 'clientes', 'caja', 'fatura', 'servicos', 'fornecedores', 'funcionario', 'dashboard', 'dashboardEmpresa', 'listaVentas', 'painel'], acciones: ['crear', 'editar', 'ver'] },
        PROMOTOR: { paginas: ['index', 'ventas', 'clientes', 'fatura', 'listaVentas'], acciones: ['crear', 'ver'] },
        VENDEDOR: { paginas: ['index', 'ventas', 'clientes', 'fatura', 'listaVentas'], acciones: ['crear', 'ver'] },
        CAJA:     { paginas: ['index', 'caja'], acciones: ['crear', 'ver'] },
        'PROMOTOR EXTERNO': { paginas: ['index', 'ventas', 'clientes', 'listaVentas'], acciones: ['ver'] }

    };
    // Aceita "Esterno" e "Externo" como o mesmo papel (grafias variam na planilha).
    var chave = (funcao || '').toUpperCase().replace('ESTERNO', 'EXTERNO');
    var base = permisos[chave] || { paginas: [], acciones: [] };

    if (extra && extra.length) {
        var paginas = base.paginas.slice();
        extra.forEach(function (p) {
            if (paginas.indexOf(p) === -1) paginas.push(p);
        });
        return { paginas: paginas, acciones: base.acciones };
    }
    return base;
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
