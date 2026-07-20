# Relatório de Correções — PDV Travel Santur

**Data:** 2026-07-19
**Escopo:** Correção de bugs críticos, remoção de código morto, reforço de segurança (controle de acesso e XSS) e limpeza de arquivos soltos.

> Nenhuma alteração foi commitada ainda — todas as mudanças estão apenas no working tree (`git status` mostra tudo como modificado/deletado/renomeado, pronto para revisão).

---

## 1. Bug raiz que explicava a tela travada

### `script (1).js` → renomeado para `script.js`
Todas as páginas carregam `<script src="script.js">`, mas **esse arquivo nunca existiu** no repositório — só existia `script (1).js` (nome de download duplicado do Windows/Chrome, nunca corrigido). Resultado: em produção, `script.js` dava **404** e nenhuma página (exceto o login, que tinha um "plano B" embutido) conseguia usar `api()`, `verificarLogin()`, `abrir()`, `logout()` ou `getPermisos()`.

Isso é exatamente o que aparecia no seu print: cabeçalho travado em "Cargando..." e os cards de Ventas/Caja em "...".

**Ação:** `git mv "script (1).js" script.js`.

---

## 2. Bugs críticos de funcionalidade quebrada

| Arquivo | Função | Problema | Correção |
|---|---|---|---|
| `ventas.html` | `guardar()` | Chamava `api('guardarVenta', [d, usuario])` com variáveis **inexistentes** (`d`, `usuario`) → `ReferenceError` a cada tentativa de salvar venda. O botão travava em "Guardando..." para sempre. | Corrigido para `api('guardarVenta', [datos, user])`, as variáveis reais já montadas na função. |
| `servicos.html` | `salvarServico()` | Mesmo padrão de bug: `api(..., id ? [id, d, _user] : [d, _user])` com `d` inexistente. Cadastro/edição de serviço sempre quebrava. | Corrigido para usar `dados` (renomeado para `args`, já montado corretamente logo acima, mas nunca usado). |
| `dashboard.html` | `aplicarFiltro()` | `api('getDashboardData', [JSON.stringify(usuario), filtros])` — `usuario` e `filtros` não existiam no escopo. | Corrigido para `api('getDashboardData', [userStr, filtro])`. |
| `dashboardEmpresa.html` | `aplicarFiltro()` | Mesmo bug: `[JSON.stringify(usuario), filtros]` inexistentes. | Corrigido para `[userLocal, objFiltro]`. |
| `index.html` | `verificarLogin()` / `cargarDashboard()` | `user` era declarado dentro do escopo local de uma função e usado depois em outro bloco `<script>` onde não existia; `cargarDashboard()` era chamada antes de ser definida (bloco de script posterior). Duplo `ReferenceError`. | Reescrito como um único fluxo em `DOMContentLoaded`, com `user` corretamente escopado e ordem de definição/uso corrigida. |
| `fornecedores.html` | `verificarPermissaoLocal()` | Lia a sessão da chave `localStorage["pdv_usuario"]`, que **nunca é gravada** pelo sistema (o login salva em `"user"`). Resultado: `usuarioLocal` sempre `null`, e os botões de Adicionar/Editar/Apagar nunca apareciam — nem para ADMIN. | Trocado por `protegerPagina('fornecedores')`, que lê a chave correta (`"user"`). |
| `index.html` | Card "Funcionarios" | `onclick="abrir('funcionarios')"` apontava para `funcionarios.html`, arquivo que **não existe** (o real é `funcionario.html`, singular) → link morto/404. | Corrigido para `abrir('funcionario')`. |
| `ventas.html` | Fim do arquivo | Tag `</script>` duplicada sobrando (HTML inválido, sem tag de abertura correspondente). | Removida. |

---

## 3. Páginas que eram cópias erradas (reescritas do zero)

- **`caja.html`** — era uma cópia quase idêntica do `painel.html` (mesmo gráfico de ranking de vendedores). Clicar em "Caja" no menu **não abria uma tela de caixa**. Reescrita como tela real: cards de saldo ARS/USD/BRL (`getUltimoSaldo`) + formulário para registrar entrada/saída de caixa (`registrarMovimiento`), com proteção de acesso e escape de dados.
- **`fatura.html`** — era **byte a byte idêntica** a `fornecedores.html` (mesmo `<title>`). O link "🖨️ Abrir Fatura e Vouchers" exibido após uma venda levava para a tela de Fornecedores. Reescrita como comprovante real: lê os dados da venda salvos em `localStorage("fatura_data")` por `ventas.html`, monta o recibo (cliente, itens, totais, forma de pagamento) e tem botão de impressão (`window.print()`).
  - Em `ventas.html`, o objeto salvo em `fatura_data` passou a incluir `dataVenda` (timestamp da venda), usado para exibir a data no comprovante.

---

## 4. Código morto removido (herança do Google Apps Script)

Praticamente toda chamada de API no sistema tinha uma "cauda" sobrando do padrão antigo `google.script.run.withSuccessHandler(cb).nomeDaFuncao(args)`, que foi mecanicamente colado em cima do novo `api()` baseado em `fetch`/Promise — mas `Promise` não tem esses métodos, então cada chamada lançava um `TypeError` não tratado.

Removido e substituído por `.catch()` de verdade em:
- `index.html` (`.getDashboardData()`)
- `clientes.html` (`.getClientes()`, `.editarCliente()`, `.addCliente()`)
- `servicos.html` (`.withFailureHandler()` + `.getServicos()`, e o `[funcaoBackend].apply(...)` dinâmico em `salvarServico()`)
- `funcionario.html` (`.getFuncionarios()`, `.editarFuncionario()`, `.addFuncionario()`)
- `fornecedores.html` (`.getFornecedores()`, `.editarFornecedor()`, `.salvarFornecedor()`)
- `ventas.html` (`.getFuncionarios()`, `.buscarClientes()`, `.buscarServicos()`, `.withFailureHandler()` + `.guardarVenta()`)
- `dashboard.html` / `dashboardEmpresa.html` (`.getDashboardEmpresa(...)` sobrando no fim da cadeia)

---

## 5. Segurança

### 5.1 XSS armazenado
Nomes de clientes, serviços, fornecedores e funcionários (dados editáveis pelos próprios usuários do sistema) eram jogados direto em `innerHTML` e dentro de atributos `onclick="...('${valor}')"` sem qualquer escape — uma aspa simples ou uma tag `<script>` no nome de um cliente bastava para executar JS na sessão de quem visualizasse o registro.

**Correções:**
- Nova função `escapeHtml()` em `script.js`, aplicada em todo texto dinâmico inserido via `innerHTML` em `index`, `clientes`, `servicos`, `funcionario`, `fornecedores`, `ventas`, `painel`, `caja`, `fatura`.
- Todos os `onclick="funcao('${valor}')"` com dados dinâmicos foram substituídos por atributos `data-*` + **delegação de evento** (um único `addEventListener` no container, lendo `dataset`), eliminando de vez o risco de quebra de string dentro do atributo — abordagem mais robusta do que apenas escapar aspas.
  - Aplicado em: `clientes.html` (editar/eliminar), `servicos.html` (editar/excluir), `funcionario.html` (editar/eliminar), `fornecedores.html` (editar/apagar), `ventas.html` (seleção de cliente/serviço no autocomplete).

### 5.2 Controle de acesso
Antes, só a tela de Reportes (`index.html`) checava o papel do usuário antes de liberar acesso; todas as outras páginas eram abertas por qualquer um com uma sessão válida, e `clientes.html` nem checava se havia sessão.

**Correções:**
- Nova função `protegerPagina(pageKey)` em `script.js`: exige login e confere, via `getPermisos()`, se o papel do usuário pode abrir aquela página — senão mostra alerta e redireciona ao dashboard.
- `getPermisos()` foi reescrita: incluía só `ADMIN/GERENTE/VENDEDOR/CAJA`, mas o sistema já usava papéis `CEO` e `CO` (Coordenador) em várias telas sem que a função soubesse disso. Adicionada matriz completa cobrindo todos os papéis e todas as páginas.
- `protegerPagina(...)` chamada no carregamento de: `index`, `ventas`, `clientes`, `servicos`, `funcionario`, `fornecedores`, `caja`, `fatura`, `dashboard`, `dashboardEmpresa`, `painel`.
- `index.html` agora **esconde os cards do menu** que o papel do usuário não pode acessar (antes, o card aparecia para todos e só barrava depois do clique).

> **Importante:** isso é um reforço no lado do cliente — evita que um usuário comum navegue por engano/URL direta para telas que não deveria ver. **Não substitui** validação de permissão no backend (Cloudflare Worker / Google Apps Script), que não está neste repositório. Um usuário com conhecimento técnico ainda pode chamar a API diretamente sem passar pela interface.

---

## 6. Limpeza de arquivos soltos

- Removido o lixo colado na linha 1 de `login.html`: um comando de shell (`$(curl -s ... | sed ...)`) que aparecia como texto visível no topo da tela de login.
- Removido o "plano B" de `api()` embutido em `login.html` — ficou redundante depois que `script.js` passou a existir de verdade.
- Apagados: `login (1).html`, `teste.html` (cópias/backups esquecidos na raiz, publicados junto com o site).
- Corrigido comentário de cabeçalho em `funcionario.html` (dizia `funcionarios.html`).

---

## 7. Arquivos alterados (resumo do `git status`)

```
 M caja.html              (reescrito)
 M clientes.html
 M dashboard.html
 M dashboardEmpresa.html
 M fatura.html             (reescrito)
 M fornecedores.html
 M funcionario.html
 M index.html
 D "login (1).html"
 M login.html
 M painel.html
 R "script (1).js" -> script.js
 M servicos.html
 D teste.html
 M ventas.html
```

---

## 8. Verificação feita

- Todos os blocos `<script>` inline de todas as páginas foram extraídos e checados com `node --check` / `vm.Script` — sintaxe válida em 100% dos arquivos.
- Contagem de tags `<script>`/`</script>` balanceada em todos os arquivos `.html`.
- Confirmado, via grep, que não restou nenhuma chamada morta (`.withFailureHandler`, `.then().nomeDaFuncao()`) nem referência às chaves/arquivos removidos (`pdv_usuario`, `funcionarios.html`, `script (1).js`).

## 9. O que ainda vale a pena fazer

- **Teste ponta a ponta em produção** (fluxo de login → venda → fatura → caixa) — o código foi revisado e validado sintaticamente, mas não executado contra o Worker/Apps Script real.
- **Validar o contrato de `getUltimoSaldo`/`registrarMovimiento`** — o backend (Worker/Apps Script) não está neste repositório, então o formato de resposta/payload assumido em `caja.html` é uma suposição razoável baseada nos outros endpoints; pode precisar de ajuste fino nos nomes de campo.
- **Reforçar a validação de papéis no backend**, já que o controle de acesso implementado aqui é só client-side.
- Considerar mover os estilos inline (`style="..."`) para `style.css`, sinalizado pelo linter do editor em vários arquivos — não afeta funcionamento, é só organização.
