# GRAB Jiu Jitsu — App da Academia (MVP PWA)

Aplicativo web instalável (PWA) sob medida para a **GRAB Jiu Jitsu — Vila Mariana (São Paulo)**, combinando gestão de alunos, check-in, progressão de faixas e graus, resultados em competições, rede social interna com fotos de treino, módulo Kids para pais e canais organizados de comunicação (substituindo grupos de WhatsApp).

## Identidade Visual Oficial Aplicada
Seguindo o manual da marca (`grab_jiu-jitsu-manual da marca.pdf`) e os logos oficiais da pasta da academia:
- **Cores Pantone:** `PANTONE Black 6 CP` (`#161F28`) e `PANTONE P1-1 U` (`#FCFAF1`).
- **Tipografia de Apoio:** `Bebas Neue` (títulos e métricas de destaque) + `Montserrat` (subtítulos e textos).
- **Logos:** aplicados em `/public/assets/brand/` (versões horizontal, vertical, ícone PWA `192x192` e `512x512`).

## Como Executar Localmente
Requisitos: apenas **Python 3** (sem dependências externas de Node/npm ou pip).

```bash
cd /Users/iapequino/.gemini/antigravity/scratch/grab-app
python3 server.py
```

Acesse no navegador: `http://127.0.0.1:8090`

> Para rodar em outra porta, use `PORT=8080 python3 server.py`.

## Contas de Demonstração (1 clique no app ou senha `grab123`)
- **Sócio / Head-Coach (`admin`):** `rodrigo@grabjiujitsu.com` — **Rodrigo Pardal** (Faixa Preta 4º grau)
- **Aluno Competidor (`student`):** `lucas@grabjiujitsu.com` — **Lucas Mendes** (Faixa Azul 3º grau)
- **Responsável Kids (`guardian`):** `fernanda@grabjiujitsu.com` — **Fernanda Costa** (mãe do Pedro e da Sofia)
- **Outros perfis cadastrados (`grab123`):** `marcelo@grabjiujitsu.com` (Prof. Marcelo), `rafael@grabjiujitsu.com` (aluno pronto p/ promoção), `camila@grabjiujitsu.com`, `bruna@grabjiujitsu.com` (Wellhub), `diego@grabjiujitsu.com` (alerta de ausência + atrasado).

## Principais Funcionalidades Implementadas
1. **Início & Check-in Rápido:** grade das aulas do dia com módulo semanal da GRAB, progresso de treinos para o próximo grau/faixa e check-in em 1 toque ou via **QR Code**.
2. **Treinos, Frequência & Ranking:** grade semanal completa (Gi, No-Gi, Wrestling, Kids, Competição), mapa de calor (heatmap) de frequência, divisão por modalidade e ranking mensal/geral com conquistas.
3. **Feed Social & Galeria de Fotos:** upload real de fotos (salvas em `uploads/`), filtros por modalidade, marcação de colegas, curtidas ("OSS") e comentários.
4. **Mural Oficial & Canais da Equipe:** comunicados fixados com confirmação de presença (RSVP) e canais organizados (`#geral`, `#gi-kimono`, `#no-gi-grappling`, `#wrestling`, `#competicao`, `#kids-pais`) com reações rápidas.
5. **Perfil Social do Atleta:** faixa e graus em SVG, metas de graduação, medalhas em competições (com validação do professor), linha do tempo de graduações e exploração de colegas da equipe.
6. **Módulo Kids:** visão dedicada para pais acompanharem frequência, progresso de faixas infantis e avaliações pedagógicas (Disciplina, Técnica e Trabalho em Equipe).
7. **Painel de Sócios / Professores (`Gestão`):**
   - **Alunos & Retenção:** Radar de Evasão (alunos ausentes há 7+ dias) com registro de contato.
   - **Graduações:** fila de alunos aptos (a decisão final é sempre do professor) com aprovação e publicação opcional de homenagem no Feed.
   - **Chamada & Totem QR:** chamada em 1 clique por aula e modo **Totem QR Code** em tela cheia para a recepção.
   - **Financeiro & Planos:** controle de status (`Em dia`, `Vencendo`, `Atrasado`, `Wellhub`) e baixa de pagamentos.

## Testes Automatizados
```bash
python3 -m unittest discover -s tests -v
```

## Próximos Passos para Produção (Nuvem)
- **Banco e Autenticação:** migrar o schema de `db.py` para **PostgreSQL / Supabase** com Row-Level Security (RLS) e autenticação por e-mail/OTP ou WhatsApp/Magic Link.
- **Storage de Fotos:** apontar o upload de `/api/posts` para Supabase Storage / S3.
- **Notificações Push:** ativar Web Push API no `sw.js` para alertas de avisos oficiais e mensagens nos canais.
- **Pagamentos Recorrentes:** conectar Pix/Cartão (Asaas, Pagar.me ou Stripe) via webhook para atualizar `payment_status` automaticamente.
