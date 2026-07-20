# PROMPT — PDV Travel Santur: Implementar Backend no Cloudflare Worker

## CONTEXTO

Sou dono da agência de turismo Travel Santur (Buenos Aires).
Tenho um sistema PDV já migrado para Cloudflare Pages com todas as correções de frontend aplicadas.
Agora preciso implementar o backend no Cloudflare Worker conectado ao Google Sheets API v4.

---

## ESTADO ATUAL DO PROJETO

### Frontend — Cloudflare Pages ✅ PRONTO
- URL: https://pdv-travel-santur.pages.dev
- Repositório: https://github.com/wagnersan1/pdv-travel-santur
- GitHub conectado ao Pages (deploy automático no push)
- Todos os bugs de frontend foram corrigidos (relatório em anexo)
- O frontend chama o backend via função `api(fn, args)` no `script.js`
- A função `api()` faz POST para o Worker em `/api/{rota}`

### Worker — Cloudflare ✅ PUBLICADO MAS SEM LÓGICA REAL
- URL: `https://pdv-travel-santur.cadastro-de-sevicio-santur.workers.dev`
- O Worker atual só faz ponte para o Apps Script (que tem problema de CORS)
- Precisa ser reescrito para acessar o Google Sheets API v4 diretamente

### Secrets já configurados no Worker ✅
- `GOOGLE_SA_EMAIL` = `catalogo-worker@travelsanturservicio.iam.gserviceaccount.com`
- `GOOGLE_SA_KEY` = chave privada RSA da Service Account (já configurada)
- `SHEET_ID` = `1xg3ArTwKnHsg9BJFLG7OqK4HrvmRyDvuWku-gojnbTw`

### Banco de dados — Google Sheets
- A planilha tem as seguintes abas (sheets):
  - `Usuarios` — login/senha/perfil dos funcionários
  - `Ventas` — registro de vendas
  - `Clientes` — cadastro de clientes
  - `Servicios` — catálogo de serviços/passeios com preços
  - `Funcionarios` — cadastro de funcionários com comissões
  - `Proveedores` (Fornecedores)
  - `Caja` — movimentos de caixa (entrada/saída)
  - `Cambio` — taxas de câmbio ARS/USD/BRL

### Backend legado — Google Apps Script (COM PROBLEMA DE CORS)
- URL: https://script.google.com/macros/s/AKfycbxtWNvozFcNOfbWPLja446dyG1hDqPTZykwXCibIBZp7DAJ_wrgA6p7yklWd4HNXo7A/exec
- Tem função `doPost()` com toda a lógica já implementada
- PROBLEMA: o Google bloqueia chamadas `fetch()` diretas do browser (CORS)
- SOLUÇÃO: o Worker faz a chamada ao Sheets API diretamente, sem passar pelo Apps Script

### Referência de padrão JWT ✅ JÁ FUNCIONANDO
- Tenho outro Worker (`catalogo-travel-santur`) que usa exatamente o mesmo padrão:
  JWT RS256 + Service Account + Google Sheets API v4
- Reutilizar o mesmo padrão de autenticação

---

## CORREÇÕES DE FRONTEND JÁ APLICADAS

As seguintes correções foram feitas no frontend (não precisam ser refeitas):

1. `script.js` renomeado de `script (1).js` — era o bug raiz (404 em produção)
2. Função `escapeHtml()` adicionada em `script.js` — previne XSS
3. Função `protegerPagina(pageKey)` adicionada — controle de acesso por papel
4. `getPermisos()` reescrita — inclui papéis CEO e CO além de ADMIN/GERENTE/VENDEDOR/CAJA
5. Bugs de variáveis inexistentes corrigidos em `ventas.html`, `servicos.html`, `dashboard.html`, `dashboardEmpresa.html`, `index.html`
6. `caja.html` reescrita do zero — era cópia do painel, agora tem saldo e movimentos reais
7. `fatura.html` reescrita do zero — era cópia de fornecedores, agora é comprovante real
8. Código morto `.withSuccessHandler()/.withFailureHandler()` removido de todos os HTMLs
9. Link "Funcionarios" corrigido de `funcionarios.html` → `funcionario.html`
10. `fornecedores.html` corrigido para ler localStorage key `"user"` (não `"pdv_usuario"`)

---

## O QUE PRECISA SER FEITO AGORA

### Entregar um novo `worker.js` completo que:

1. Receba chamadas POST do frontend nas rotas abaixo
2. Autentique com Google via JWT RS256 (Service Account) — mesmo padrão do catálogo
3. Leia e escreva na planilha via Google Sheets API v4
4. Retorne JSON `{ success: true/false, data: ... }` para o frontend
5. Tenha CORS configurado (`Access-Control-Allow-Origin: *`)

---

## ROTAS DO WORKER (22 funções)

### Autenticação
```
POST /api/login
body: { user, password }
→ Busca na aba "Usuarios", compara senha, retorna dados do usuário se válido
→ { success: true, id, nome, funcao, email } ou { success: false }
```

### Dashboard
```
POST /api/dashboard
body: { usuarioStr, filtroDatas }
→ KPIs: total de vendas do período, nº de clientes, nº de vendas, top serviços

POST /api/dashboard/empresa
body: { usuarioStr, filtroDatas }
→ KPIs da empresa (igual ao dashboard mas sem filtro por vendedor)

POST /api/dashboard/vendedores
body: {}
→ Ranking de vendedores com total de vendas e comissões
```

### Vendas
```
POST /api/ventas/guardar
body: { d, usuario }
→ Salva nova venda na aba "Ventas", retorna { success: true, id: idGerado }

POST /api/ventas/lista
body: { filtros, usuarioStr }
→ Lista vendas com filtros de data/vendedor/cliente
```

### Clientes
```
POST /api/clientes          body: {}           → Lista todos
POST /api/clientes/buscar   body: { texto }    → Busca por nome/email/telefone
POST /api/clientes/add      body: { d }        → Cadastra novo
POST /api/clientes/edit     body: { d }        → Atualiza (d.id identifica o registro)
POST /api/clientes/delete   body: { id }       → Remove por ID
```

### Serviços
```
POST /api/servicos          body: {}                      → Lista todos
POST /api/servicos/buscar   body: { texto }               → Busca por nome
POST /api/servicos/add      body: { d, usuario }          → Cadastra novo
POST /api/servicos/edit     body: { id, d, usuario }      → Atualiza
POST /api/servicos/delete   body: { id, usuario }         → Remove
```

### Funcionários
```
POST /api/funcionarios          body: {}        → Lista todos
POST /api/funcionarios/add      body: { data }  → Cadastra novo
POST /api/funcionarios/edit     body: { data }  → Atualiza (data.id identifica)
POST /api/funcionarios/delete   body: { id }    → Remove
```

### Fornecedores
```
POST /api/fornecedores          body: {}                  → Lista todos
POST /api/fornecedores/add      body: { dados, usuario }  → Cadastra novo
POST /api/fornecedores/edit     body: { dados, usuario }  → Atualiza
POST /api/fornecedores/delete   body: { id, usuario }     → Remove
```

### Caixa
```
POST /api/caja/saldo
body: {}
→ Retorna saldo atual em ARS, USD e BRL
→ { ARS: 0, USD: 0, BRL: 0 }

POST /api/caja/movimiento
body: { d }
→ d = { tipo: 'entrada'|'saida', valor, moeda, descricao, usuario }
→ Registra movimento e retorna novo saldo
```

### Câmbio
```
POST /api/cambio
body: { moedaDesejada }
→ Retorna taxa de câmbio da moeda (ARS, USD ou BRL)
→ { moeda: 'USD', taxa: 1200.50 }
```

---

## ENTREGÁVEIS ESPERADOS

1. **`worker.js`** — Worker completo com todas as 22 rotas via Sheets API v4
2. **`wrangler.toml`** — configuração do Worker PDV
3. **`script.js`** atualizado — se precisar de algum ajuste no mapeamento de rotas

---

## COMO FAZER O DEPLOY APÓS RECEBER OS ARQUIVOS

```bash
# 1. Substituir worker.js na pasta GooglosheetApi
# 2. Fazer deploy do Worker
cd ~/Desktop/GooglosheetApi
wrangler deploy --config wrangler-pdv.toml

# 3. Se script.js foi atualizado, fazer push no GitHub
cd ~/Desktop/pdv-final
git add script.js
git commit -m "update script.js"
git push origin main
# → Cloudflare Pages atualiza automaticamente
```

---

## OBSERVAÇÕES IMPORTANTES

- Usar `env.GOOGLE_SA_EMAIL`, `env.GOOGLE_SA_KEY`, `env.SHEET_ID` (já configurados)
- A autenticação JWT RS256 já foi validada em produção em outro Worker — reutilizar exatamente o mesmo padrão
- O backend no Apps Script pode ser consultado como referência da lógica de negócio (estrutura das abas, campos, etc.), mas não deve ser chamado diretamente
- O controle de acesso no frontend já está implementado — mas o backend também deve validar o papel do usuário nas operações de escrita (add/edit/delete)
