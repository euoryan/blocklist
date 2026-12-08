# blocklist +18

Lista com mais de 11 mil domínios adultos para uso em políticas de bloqueio de rede corporativa.

Acesse o catálogo, pesquise e baixe no formato que precisar: **[euoryan.github.io/blocklist](https://euoryan.github.io/blocklist)**

---

## Formatos disponíveis

| Formato | Indicado para |
|---|---|
| `.txt` | `/etc/hosts`, Pi-hole, AdGuard Home, pfSense, Squid Proxy |
| `.csv` | Planilhas, relatórios e auditorias |
| `.json` | Scripts, automações e integrações |
| `.html` | Documentação interna e relatórios visuais |

---

## Dicas de uso

### /etc/hosts — Linux / macOS
```bash
awk '{print "0.0.0.0 " $1}' blocklist.txt | sudo tee -a /etc/hosts
```

### /etc/hosts — Windows
Abra `C:\Windows\System32\drivers\etc\hosts` como administrador e adicione uma linha `0.0.0.0 dominio.com` para cada domínio.

### Pi-hole / AdGuard Home
Nas configurações do servidor DNS, adicione o `.txt` como lista de bloqueio personalizada.

### Squid Proxy
```squid
acl blocklist dstdomain "/etc/squid/blocklist.txt"
http_access deny blocklist
```

### pfSense / OPNsense
No pfBlockerNG (ou equivalente), adicione o `.txt` como feed de domínios a bloquear na categoria DNSBL.

---

## Desenvolvimento

Página estática, sem build no deploy. A lista fica em `data/sites.txt` (um domínio por linha; linhas vazias e `#` são ignoradas) e o CSS compilado (`assets/css/app.css`) é comitado.

```bash
npm ci
npm run css                                      # gera assets/css/app.css (Tailwind 4); suba o ?v=N do index.html
python3 -m http.server 3331 --bind 127.0.0.1     # prévia em http://127.0.0.1:3331/
```

Conferências (precisam do Chrome e de `PLAYWRIGHT` apontando para o `playwright-core/index.mjs`): `node tools/paridade.mjs` (comportamento) e `node tools/medir-layout.mjs` (medidas do layout em 1280, 768 e 390, claro e escuro).
