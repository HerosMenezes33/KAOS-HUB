<p align="center">
  <a href="https://kaoshub.com.br" target="_blank" rel="noopener noreferrer">
    <img src="./assets/branding/kaos-hub-exploit.gif" alt="KAOS HUB — V06 Exploit Animated Banner" width="100%" />
  </a>
</p>

<p align="center">
  <img src="./assets/branding/header-title.svg" alt="KAOS HUB — Private Ecosystem Gateway V3.1" width="100%" />
</p>

<p align="center">
  <a href="https://kaoshub.com.br" target="_blank" rel="noopener noreferrer">
    <img src="https://img.shields.io/badge/PRODU%C3%87%C3%83O-kaoshub.com.br-FEDD02?style=for-the-badge&logo=vercel&logoColor=070B12&labelColor=070B12" alt="Produção kaoshub.com.br" />
  </a>
  <img src="https://img.shields.io/badge/VERS%C3%83O-V3.1_EXPLOIT-FEDD02?style=for-the-badge&labelColor=070B12" alt="Versão V3.1 Exploit" />
  <img src="https://img.shields.io/badge/DEPLOY-VERCEL_AUTO-F8FAFC?style=for-the-badge&logo=vercel&logoColor=F8FAFC&labelColor=070B12" alt="Vercel Auto Deploy" />
  <img src="https://img.shields.io/badge/DATABASE-NEON_POSTGRESQL-34D399?style=for-the-badge&logo=postgresql&logoColor=34D399&labelColor=070B12" alt="Neon PostgreSQL" />
  <img src="https://img.shields.io/badge/AUTH-GOOGLE_OAUTH_2.0-38BDF8?style=for-the-badge&logo=google&logoColor=38BDF8&labelColor=070B12" alt="Google OAuth 2.0" />
  <img src="https://img.shields.io/badge/ACESSO-OWNER_RBAC-F43F5E?style=for-the-badge&labelColor=070B12" alt="OWNER RBAC" />
</p>

<p align="center">
  <img src="./assets/branding/divider.svg" alt="KAOS HUB Divider" width="100%" />
</p>

## Visão Institucional

O **KAOS HUB** é o portal oficial de entrada e gateway privado do **KAOS HUB — Independent Technology Lab**, publicado em **[kaoshub.com.br](https://kaoshub.com.br)**.

Projetado com identidade **Retro-Tech Dark (`#050608` + `#FEDD02`)** e animação exclusiva **V06 — Exploit** sobre o logotipo original `KA/OS.` vetorizado em 13 peças independentes, o KAOS HUB combina autenticação **Google OAuth 2.0** via **Neon Auth**, controle de acesso **fail-closed** (`KAOS_HUB_ALLOWED_EMAILS`), fluxo de **Request Access** e um **Painel de Gerenciamento de Acessos (`OWNER` / `ADMIN` / `OPERATOR`)** persistido em **Neon PostgreSQL**.

- **Estágio atual:** Produção ativa (`V3.1`) com deploy automático contínuo (`main` → Vercel).
- **Exclusividade visual:** único componente do ecossistema KAOS com banner institucional animado (`V06 Exploit`).
- **Privacidade & Isolamento:** sem redirecionamento automático para o KAOS Atlas ou outros projetos; contas fora da allowlist/DB são bloqueadas no backend.

<p align="center">
  <img src="./assets/branding/divider.svg" alt="Infraestrutura" width="100%" />
</p>

## Infraestrutura & Integrações — Vercel + Neon

<table>
  <tr>
    <td width="50%" valign="top">
      <p align="center">
        <img src="https://img.shields.io/badge/VERCEL-EDGE_%26_SERVERLESS-F8FAFC?style=for-the-badge&logo=vercel&logoColor=F8FAFC&labelColor=070B12" alt="Vercel" />
      </p>
      <ul>
        <li><strong>Aplicação pública:</strong> <a href="https://kaoshub.com.br">https://kaoshub.com.br</a></li>
        <li><strong>Ambiente:</strong> Production (<code>main</code> com deploy automático via GitHub)</li>
        <li><strong>Runtime:</strong> Serverless Functions ESM (<code>api/auth.mjs</code> + <code>api/db.mjs</code>) com rewrite <code>/api/auth/*</code></li>
        <li><strong>Segurança HTTP:</strong> <code>nosniff</code>, <code>X-Frame-Options: DENY</code>, <code>Referrer-Policy</code>, <code>Permissions-Policy</code>, TLS 1.3</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <p align="center">
        <img src="https://img.shields.io/badge/NEON-POSTGRESQL_%2B_AUTH-34D399?style=for-the-badge&logo=postgresql&logoColor=34D399&labelColor=070B12" alt="Neon PostgreSQL + Auth" />
      </p>
      <ul>
        <li><strong>Autenticação:</strong> Neon Auth (BetterAuth) + Google OAuth 2.0 (PKCE, cookies <code>HttpOnly</code> same-origin)</li>
        <li><strong>Banco de dados:</strong> Neon PostgreSQL serverless (<code>@neondatabase/serverless</code>)</li>
        <li><strong>Tabelas RBAC:</strong> <code>hub_users</code>, <code>hub_access_requests</code> e <code>hub_audit_logs</code></li>
        <li><strong>Política:</strong> <em>fail-closed</em> — <code>OWNER</code> protegido contra revogação ou rebaixamento</li>
      </ul>
    </td>
  </tr>
</table>

<p align="center">
  <img src="./assets/documentation/architecture.svg" alt="KAOS HUB Architecture Diagram" width="100%" />
</p>

```mermaid
flowchart LR
  U["Operador (Browser)"] -->|"Sign in with Google / Request Access"| V["Vercel Edge &amp; Serverless<br/>kaoshub.com.br/api/auth/*"]
  V -->|"OAuth 2.0 + PKCE"| NA["Neon Auth<br/>Google Identity"]
  V -->|"SQL Serverless"| DB[("Neon PostgreSQL<br/>hub_users · requests · audit")]
  V -->|"OWNER / ADMIN"| P["Painel Interno KAOS HUB<br/>Gestão de Acessos"]
  V -->|"Não Autorizado"| B["403 ACCESS DENIED<br/>Exploit Guard"]
```

<p align="center">
  <img src="./assets/branding/divider.svg" alt="Stack" width="100%" />
</p>

## Tecnologias Utilizadas

<p align="center">
  <img src="https://img.shields.io/badge/Vercel-070B12?style=for-the-badge&logo=vercel&logoColor=F8FAFC" alt="Vercel" />
  <img src="https://img.shields.io/badge/Neon_PostgreSQL-070B12?style=for-the-badge&logo=postgresql&logoColor=34D399" alt="Neon PostgreSQL" />
  <img src="https://img.shields.io/badge/Google_OAuth_2.0-070B12?style=for-the-badge&logo=google&logoColor=38BDF8" alt="Google OAuth 2.0" />
  <img src="https://img.shields.io/badge/Node.js_ESM-070B12?style=for-the-badge&logo=nodedotjs&logoColor=10B981" alt="Node.js" />
  <img src="https://img.shields.io/badge/JavaScript-070B12?style=for-the-badge&logo=javascript&logoColor=FEDD02" alt="JavaScript" />
  <img src="https://img.shields.io/badge/HTML5-070B12?style=for-the-badge&logo=html5&logoColor=F97316" alt="HTML5" />
  <img src="https://img.shields.io/badge/CSS3-070B12?style=for-the-badge&logo=css&logoColor=38BDF8" alt="CSS3" />
  <img src="https://img.shields.io/badge/GSAP_Motion-070B12?style=for-the-badge&logo=greensock&logoColor=FEDD02" alt="GSAP" />
  <img src="https://img.shields.io/badge/SVG_Vector-070B12?style=for-the-badge&logo=svg&logoColor=FEDD02" alt="SVG" />
  <img src="https://img.shields.io/badge/Playwright_QA-070B12?style=for-the-badge&logo=playwright&logoColor=10B981" alt="Playwright" />
  <img src="https://img.shields.io/badge/GitHub-070B12?style=for-the-badge&logo=github&logoColor=F8FAFC" alt="GitHub" />
  <img src="https://img.shields.io/badge/Obsidian-070B12?style=for-the-badge&logo=obsidian&logoColor=A78BFA" alt="Obsidian" />
</p>

## Recursos Implementados

- **Motion Branding V06 Exploit:** coreografia automática e contínua em GSAP das 13 peças originais de `brand/kaos-logo-parts.svg`, controle acessível de pausa/reprodução (WCAG 2.2.2), pausa em `visibilitychange` e fallback estático para `prefers-reduced-motion`.
- **Gateway Privado (`Sign in with Google` + `Request Access`):** selo `ACCESS RESTRICTED | EXPLOIT GUARD` com caveira vetorial Exploit e modal `<dialog>` nativo acessível conectado ao Neon PostgreSQL.
- **Painel de Gerenciamento de Acessos (`OWNER` / `ADMIN`):** KPIs, concessão direta por e-mail/papel, aprovação/recusa de solicitações pendentes, promoção/revogação de usuários e trilha de auditoria.
- **Kit Standalone do Logo:** disponível em `brand/kaos-logo-exploit-standalone/` (HTML offline autocontido, SVG puro, PNG 1024px e GIFs 30 FPS).

## Estrutura & Assets Institucionais

```text
KAOS-HUB/
├── index.html & styles.css            # Entrada de produção (V06 Exploit + Access Control V3.1)
├── api/
│   ├── auth.mjs                       # Proxy OAuth 2.0, RBAC e endpoints /api/auth/*
│   └── db.mjs                         # Schema e operações Neon PostgreSQL
├── access-v3/                         # Interface, motion engine (V01–V06) e galeria local
├── assets/
│   ├── branding/
│   │   ├── kaos-hub-exploit.gif       # Banner animado oficial exclusivo (V06 Exploit)
│   │   ├── kaos-hub-exploit-static.webp
│   │   ├── social-preview.png         # Preview social 1280×640
│   │   ├── logo.svg                   # Logotipo vetorial original KA/OS.
│   │   ├── header-title.svg           # Cabeçalho tipográfico SVG
│   │   └── divider.svg                # Separador visual temático
│   └── documentation/
│       └── architecture.svg           # Diagrama vetorial da arquitetura
├── brand/kaos-logo-exploit-standalone/ # Pacote reutilizável do logo V06 Exploit
└── tools/dev-server.mjs               # Servidor local de avaliação
```

## Execução Local & Variáveis

```powershell
npm install
node tools/dev-server.mjs
```

Variáveis configuradas apenas no ambiente seguro da Vercel (nunca versionadas):
- `NEON_AUTH_BASE_URL` — provedor Neon Auth
- `DATABASE_URL` — banco Neon PostgreSQL
- `KAOS_HUB_ALLOWED_EMAILS` — e-mails `OWNER` autorizados (*fail-closed* se ausente)

<p align="center">
  <sub><strong>KAOS HUB — Independent Technology Lab</strong> · <a href="https://kaoshub.com.br">kaoshub.com.br</a> · <a href="https://github.com/HerosMenezes33">Perfil Institucional</a></sub>
</p>
