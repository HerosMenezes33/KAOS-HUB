<p align="center">
  <a href="https://kaoshub.com.br" target="_blank" rel="noopener noreferrer">
    <img src="https://raw.githubusercontent.com/HerosMenezes33/HerosMenezes33/main/assets/banners/banner-kaos-hub-official.jpg" alt="KAOS HUB — Independent Technology Lab" width="100%" />
  </a>
</p>

# KAOS HUB

Portal privado e base de acesso do ecossistema KAOS — **https://kaoshub.com.br**

- **Motion Branding (V06 — Exploit):** logotipo oficial `KA/OS.` vetorizado em 13 peças originais (`brand/kaos-logo-parts.svg`) com animação contínua automática em GSAP associada ao wordmark `HUB`.
- **Interface Access V3.1:** selo `ACCESS RESTRICTED | EXPLOIT GUARD` com caveira Exploit vetorial, botões **Sign in with Google** e **Request Access** (modal `<dialog>` nativo acessível), controle de pausa/reprodução (WCAG 2.2.2) e fallback estático para `prefers-reduced-motion`.
- **Autenticação, OWNER RBAC & Gestão de Acessos:** proxy same-origin `api/auth.mjs` + `api/db.mjs` integrados ao **Neon Auth** e **Neon PostgreSQL** (`hub_users`, `hub_access_requests`, `hub_audit_logs`). E-mails em `KAOS_HUB_ALLOWED_EMAILS` são registrados automaticamente como **`OWNER`** (protegidos contra revogação/rebaixamento); operadores aprovados permanecem no painel interno do KAOS HUB com gestão completa de solicitações, permissões e auditoria.
- **Pacote Standalone do Logo:** disponível em `brand/kaos-logo-exploit-standalone/` (HTML offline autocontido, SVG, PNG 1024px e GIFs 30 FPS).

## Variáveis de Ambiente (Vercel)

- `NEON_AUTH_BASE_URL` — endpoint Neon Auth do projeto.
- `KAOS_HUB_ALLOWED_EMAILS` — lista de e-mails Google autorizados (separados por vírgula). Se vazia ou ausente, o acesso permanece bloqueado (fail-closed).

## Deploy

Vercel, projeto `kaos-hub`, branch de produção `main`. Domínio canônico `https://kaoshub.com.br`.
Independente de `wiki.kaoshub.com.br` (`kaos-wiki-c6`) e `discord.kaoshub.com.br` (`kaoshub-redirects`).

## Local

```powershell
node tools/dev-server.mjs
```
