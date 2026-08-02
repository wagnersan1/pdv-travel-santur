# Relatório de Modificações — PDV Travel Santur

Data: 2026-07-22
Escopo: mudanças feitas nesta sessão de trabalho, do commit `f47300a` até `4ac43c2`.

Componentes tocados:
- **Frontend**: `pdv-final/` (deploy no Cloudflare Pages, `pdv.travelsantur.com`)
- **Backend**: Worker `pdv-travel-santur` (código-fonte em `GooglosheetApi/worker-pdv.js`, deploy via `wrangler`)

---

## 1. Permissões por funcionário

**Problema:** o sistema só liberava páginas com base numa lista fixa por papel (função), sem
como personalizar por pessoa.

**O que foi feito:**
- Tela **Funcionarios**: campo "Función" virou um `<select>` com os papéis válidos do sistema
  (ADMIN, SEO, GERENTE, PROMOTOR, PROMOTOR EXTERNO, VENDEDOR, CAJA) — elimina erro de digitação.
- Novo painel de **permissões por página**, com um checkbox por página do sistema.
- Regra final: **só ADMIN e SEO têm acesso total fixo** (não editável). Todo o resto — inclusive
  GERENTE — começa só com o próprio painel (`index`, faturamento/desempenho pessoal) e só
  enxerga as demais páginas se um Admin/Gerente/SEO marcar explicitamente ali.
- ⚠️ Efeito colateral aceito: Gerentes que já usavam o sistema perderam acesso amplo até
  alguém (Admin/SEO) entrar e marcar as páginas de cada um manualmente.
- Corrigido bug crítico: o botão "Editar" não carregava os dados do funcionário no formulário —
  salvar uma edição apagava nome/telefone/comissão/salário. Agora pré-preenche tudo.
- Corrigido bug: o segundo parâmetro (`usuario`) não estava sendo enviado ao salvar/editar/apagar
  funcionário (faltava no mapa de rotas do `script.js`) — dava erro "Apenas Admin, Gerente ou SEO
  podem gerenciar funcionários" mesmo para quem tinha permissão, e a causa raiz era essa, não a
  regra em si.
- Reforço de segurança no backend: `addFuncionario` / `editarFuncionario` / `deletarFuncionario`
  não validavam quem chamava — qualquer usuário autenticado podia gerenciar funcionários direto
  pela API. Agora exigem Admin/Gerente/SEO, como as demais rotas administrativas.

**Arquivos:** `funcionario.html`, `script.js`, `index.html`, `worker-pdv.js`

---

## 2. Dashboard pessoal por comissão

**Pedido:** cada funcionário deveria ver só o próprio faturamento/desempenho, não o da empresa
toda.

**O que foi feito:**
- Para ADMIN/GERENTE/SEO: dashboard continua mostrando os números da empresa (comportamento
  original).
- Para os demais papéis (Vendedor, Promotor, Caja, Promotor Externo), os cartões do painel
  principal (`index.html`) passam a mostrar:
  - **Ventas Hoy / Ventas Mes** → só as vendas do próprio funcionário
  - **Comissão Hoje** (antes "Lucro Total") → comissão gerada nas vendas de hoje
  - **Comissão a Receber** (antes "Caja ARS") → total já gerado de comissão menos o que já
    foi pago
  - **Comissão Recebida** (antes "Caja USD") → total já pago em comissão
  - **Total Recebido** (antes "Caja BRL") → comissão + salário pagos
- Nova aba **PAGAMENTOS** no Worker (criada automaticamente na planilha na primeira vez que
  for usada), para registrar comissão/salário efetivamente pagos a um funcionário.
- Novo botão **💰 Pagamento** na tela de Funcionarios (Admin/Gerente/SEO), para registrar esses
  pagamentos.
- `agregarVendas`/`getVentas` no Worker: o filtro de "só vejo minhas vendas" (que antes só
  valia para VENDEDOR) passou a valer para qualquer papel que não seja gestão (ADMIN/GERENTE/SEO).

**Arquivos:** `index.html`, `worker-pdv.js`

---

## 3. IDs das tabelas

**Pedido:** trocar os IDs gigantes (UUID) por algo mais curto, no formato "abreviação da
tabela + número".

**O que foi feito:**
- Todo cadastro novo passa a gerar ID no formato `PREFIXO-N` (sequencial por tabela):

  | Tabela | Prefixo | Exemplo |
  |---|---|---|
  | Funcionarios | FUNC | FUNC-1 |
  | Clientes | CLI | CLI-1 |
  | Serviços | SERV | SERV-1 |
  | Fornecedores | FORN | FORN-1 |
  | Vendas | VEN | VEN-1 |
  | Caixa (movimentos) | CAI | CAI-1 |
  | Pagamentos | PAG | PAG-1 |

- O número é calculado olhando o maior já usado com aquele prefixo na coluna A — os registros
  antigos (UUID) continuam existindo normalmente, sem precisar migrar nada na planilha.
- Ajustada a tela de confirmação da venda (`ventas.html`), que cortava o ID em 8 caracteres
  (fazia sentido para UUID, não para o número curto novo).

**Arquivos:** `worker-pdv.js`, `ventas.html`

---

## 4. Correção de cache do `script.js`

**Problema:** depois de um deploy, o navegador/CDN continuava servindo uma versão antiga do
`script.js`, causando erros que pareciam bugs de permissão mas eram só cache desatualizado.

**O que foi feito:**
- Todas as páginas passaram a referenciar `script.js?v=4` (query string de cache-busting).
- Ao mudar o `script.js` de novo no futuro, **lembrar de subir esse número** em todas as páginas
  para forçar atualização.

**Arquivos:** todas as páginas HTML

---

## 5. Correção no cálculo de comissão

**Pedido:** a comissão deveria ser calculada sobre o valor líquido de cada item vendido, não
sobre o valor bruto cobrado do cliente.

**O que foi feito:**
- `guardarVenta` no Worker: comissão agora é `lucro do item × percentual de comissão`
  (lucro = valor cobrado − custo), em vez de `valor cobrado × percentual`.

**Arquivos:** `worker-pdv.js`

---

## 6. Melhorias na tela de Ventas

- **Funcionário/Vendedor**: por padrão trava na pessoa logada (Vendedor/Promotor/Caja/Promotor
  Externo só vê e usa o próprio nome). Admin/Gerente/SEO continuam vendo a lista completa, para
  lançar venda em nome de qualquer vendedor.
- **Closer**: passou a incluir Vendedor e Promotor Externo, além de Admin/Gerente/Coordenador/SEO.
- **Cliente**: se a busca não encontrar ninguém, aparece a opção "➕ cadastrar novo cliente" —
  abre um formulário rápido com os mesmos campos da tela de Clientes e já seleciona o cliente
  recém-criado.
- **Serviço avulso**: se o serviço digitado não estiver no catálogo, aparece a opção de usá-lo
  como **item avulso** (ex.: "venda de chip de celular", "câmbio de dinheiro") sem precisar
  cadastrar em Serviços. Admin/Gerente/SEO têm a opção extra de já salvar no catálogo, para
  reaproveitar depois.
  - Corrigido bug: o Worker rejeitava qualquer item avulso com "Serviço não encontrado no
    banco". Agora, itens marcados como avulso são gravados com o preço informado na hora e
    o nome ganha o sufixo "(Avulso)" na venda, para ficar rastreável.
- **Desconto manual**: corrigido bug em que o campo não aparecia para o papel SEO (a checagem,
  tanto na tela quanto no Worker, esquecia esse papel).

**Arquivos:** `ventas.html`, `worker-pdv.js`

---

## Observações para continuidade

- O código-fonte do Worker vive fora deste repositório, em
  `GooglosheetApi/worker-pdv.js` (deploy via `wrangler deploy --config wrangler-pdv.toml`).
  Toda mudança de backend precisa ser feita lá e reimplantada — não é Google Apps Script.
- Gerentes existentes podem ter perdido acesso a páginas por causa da mudança #1 — vale
  conferir com um login de Admin/SEO se todos os Gerentes ativos têm as permissões que
  precisam em Funcionarios.
- A planilha do Google Sheets ganhou uma aba nova (PAGAMENTOS), criada automaticamente pelo
  Worker na primeira vez que um pagamento for registrado.
