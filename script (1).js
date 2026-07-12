// =======================================================================================
// ARQUIVO: script.js — Travel Santur PDV
// Chama o Cloudflare Worker ponte (que repassa para o Apps Script)
// =======================================================================================

var WORKER_URL = 'https://pdv-travel-santur.cadastro-de-sevicio-santur.workers.dev';
var BASE_URL = window.location.origin + '/';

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
        'getTaxaCambio':          '/api/cambio'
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
        'addFuncionario':      ['data'],
        'editarFuncionario':   ['data'],
        'deletarFuncionario':  ['id'],
        'salvarFornecedor':    ['dados','usuario'],
        'editarFornecedor':    ['dados','usuario'],
        'apagarFornecedor':    ['id','usuario'],
        'registrarMovimiento': ['d'],
        'getTaxaCambio':       ['moedaDesejada']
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
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
    });
}

function getPermisos(funcao) {
    var permisos = {
        ADMIN:    { paginas: ['index','ventas','clientes','caja','funcionarios','dashboard','dashboardEmpresa','reportes','painel'], acciones: ['crear','editar','eliminar','ver'] },
        GERENTE:  { paginas: ['index','ventas','clientes','caja','dashboard','dashboardEmpresa','reportes','painel'], acciones: ['crear','editar','ver'] },
        VENDEDOR: { paginas: ['index','ventas','clientes'], acciones: ['crear','ver'] },
        CAJA:     { paginas: ['index','caja'], acciones: ['crear','ver'] }
    };
    return permisos[funcao] || { paginas: [], acciones: [] };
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

function mostrarUsuario() {
    var user = verificarLogin();
    if (user) {
        var el = document.querySelector('.user');
        if (el) el.innerHTML = '👤 ' + user.nome + ' (' + user.funcao + ')';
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
