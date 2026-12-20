# KAOS HUB

Portal institucional em página única — https://kaoshub.com.br

- Estática: `index.html`, `styles.css`, `main.js` (HTML5 Canvas, zero dependências, sem build).
- Estética Retro Tech 2D: grade de pontos, scanlines CRT, tipografia monoespaçada VT323 (OFL, auto-hospedada).
- Símbolo KAOS original no centro, envolvido por 3 órbitas pontilhadas com satélites, disco de partículas em pixel e poeira ambiente.
- Interação: o ponteiro inclina as órbitas, desloca o símbolo (parallax) e repele partículas, que viram glifos perto do cursor.
- `prefers-reduced-motion`: quadro estático. Aba em segundo plano: loop suspenso (`visibilitychange`).

## Deploy

Vercel, projeto `kaos-hub`, branch de produção `main`. Deploy manual: `vercel deploy --prod`. Deploy automático: após conectar o GitHub à conta Vercel, `vercel git connect`.
Domínio canônico `kaoshub.com.br`; `www.kaoshub.com.br` → 308 para o apex.
DNS na KingHost: `A @ 216.198.79.1`, `CNAME www → *.vercel-dns-017.com`.

Independente de `wiki.kaoshub.com.br` (projeto `kaos-wiki-c6`) e `discord.kaoshub.com.br` (projeto `kaoshub-redirects`).

## Local

```
npx serve .
```