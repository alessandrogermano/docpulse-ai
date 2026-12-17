---
trigger: always_on
description: Padrões obrigatórios de arquitetura, segurança, testes e UI/UX para projetos complexos
---

# Padrões Permanentes de Engenharia

## 1. Segurança (Zero Trust no Cliente)
- Toda validação de negócio, limite de tamanho, isolamento de sessão/usuário, autenticação e cálculo ocorre no backend.
- Nunca expor segredos no frontend (`NEXT_PUBLIC_*` apenas para URL pública da API).
- Uploads exigem validação de extensão, tamanho máximo em chunks e assinatura binária (magic bytes), além de rate limiting e headers HTTP defensivos (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`).
- Arquivos enviados ficam em armazenamento privado e só podem ser baixados via endpoint autorizado da API (Valet Key / verificação de dono), nunca por pasta estática pública.
- Prompts enviados a LLMs devem delimitar explicitamente o conteúdo externo como dado bruto para mitigar prompt injection.

## 2. Integridade de Dados, Idempotência e Concorrência
- Operações críticas de escrita/upload devem ser idempotentes (usando chaves únicas ou hash SHA-256 por sessão/usuário) e protegidas contra race condition via `UniqueConstraint` no banco de dados.
- Transações de banco devem ter rollback explícito e limpeza de arquivos órfãos em caso de falha.

## 3. Arquitetura em "Gavetas" (Separação de Responsabilidades)
- Backend separado em `api/` (rotas HTTP), `services/` (regras de negócio e IA), `models/` + `schemas/` (persistência e contratos Pydantic) e `core/` (configuração, observabilidade e segurança).
- Frontend separado em `app/` (páginas/rotas), `components/` (UI pura), `services/` (cliente HTTP tipado), `types/` (interfaces TypeScript) e `i18n/` (dicionários de idioma).

## 4. Testes e CI
- Todo fluxo crítico e regra de segurança deve possuir teste de integração automatizado rodando contra banco/mocks isolados (nunca em produção).
- Proibido apagar, pular (`skip`) ou afrouxar asserções de testes para forçar aprovação.

## 5. Design de Interface (Anti-Genérico de IA)
- Evitar clichês visuais de templates gerados por IA (degradês roxos saturados, brilhos excessivos e animações sem função).
- Priorizar tipografia limpa, hierarquia visual clara, paleta corporativa sóbria com contraste acessível (WCAG AA), estados de carregamento com Skeleton Loaders, micro-transições sutis e responsividade total (mobile-first).

## 6. Design Intencional & Signal Discipline (Anti-AI Slop)
- **PropÃ³sito antes da estÃ©tica:** Defina usuÃ¡rio, aÃ§Ã£o principal/urgente, escopo e regras de negÃ³cio antes de desenhar telas.
- **Evitar clichÃªs de IA:** NÃ£o usar gradientes roxo/Ã­ndigo/azul genÃ©ricos, painÃ©is arco-Ã­ris, emojis ou frases motivacionais dentro de ferramentas de trabalho, cards aninhados sem clicabilidade, pontos pulsando sem significado ou animaÃ§Ãµes lentas decorativas. Evitar tambÃ©m a sobrecorreÃ§Ã£o "creme amarelado + fonte serifada" em apps tÃ©cnicos/SaaS.
- **Signal Discipline:** SuperfÃ­cies neutras e silenciosas; reservar cor de destaque, luz e movimento exclusivamente para aÃ§Ãµes primÃ¡rias e estados reais do sistema/IA (ex.: processando, sucesso, erro). Preferir uma Ãºnica cor dominante em aÃ§Ãµes e Ã­cones, e vermelho apenas para erro/exclusÃ£o.
- **SuperfÃ­cies confortÃ¡veis:** No tema claro, preferir off-white neutro/pedra (`#F3F2EF` / `#FBFAF8`) a branco puro `#FFFFFF` em toda a tela; no escuro, preferir grafite neutro (`#0E0F11` / `#15171A`) em vez de azul-marinho saturado.
- **AÃ§Ãµes claras e microcopy enxuta:** NÃ£o repetir o mesmo texto entre tÃ­tulo, subtÃ­tulo e placeholder. Remover Ã­cones ambÃ­guos/redundantes sem rÃ³tulo â€” preferir aÃ§Ãµes autoexplicativas com `aria-label` e padrÃµes seguros (menos destrutivos por padrÃ£o).
- **Dados reais e tipografia:** Usar `tabular-nums` para valores financeiros e testar layouts com nomes brasileiros longos, acentos e valores altos. Em projetos web futuros, considerar `Google Sans Flex` (Open Font License) como alternativa a Inter/Roboto, partindo sempre de referÃªncias reais antes de codar.
