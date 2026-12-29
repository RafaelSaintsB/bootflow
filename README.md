# BootFlow

Gerenciador inteligente de inicialização e rotinas de aplicativos para **Windows 10/11**, construído com **Tauri v2 (Rust)** + **React / TypeScript / Tailwind CSS**.

O **BootFlow** substitui o Startup simples do Windows por um gerenciador orientado a **rotinas, dias da semana e janelas de horário**, com fila de abertura sequencial, notificações interativas antes de abrir ou fechar apps, posicionamento multi-monitor e integração com **Microsoft PowerToys Workspaces**.

![Painel da Rotina — BootFlow](docs/screenshots/dashboard.png)

---

## Screenshots

### Regras & Fila Sequencial de Abertura
Organize todos os apps por ordem de inicialização (`#1`, `#2`, `#3`...), perfil, posicionamento multi-monitor e auto-fechamento:

![Regras e Aplicativos](docs/screenshots/rules.png)

### Criação / Edição de Regra (Desktop, Store, Web Apps e PowerToys)
Suporte nativo a `.exe`/`.lnk`, Microsoft Store (`Get-StartApps`), Sites/PWAs com perfis de navegador e PowerToys Workspaces, além de 4 modos de gatilho e modelos rápidos:

![Editor de Regra](docs/screenshots/rule-modal.png)

### Gatilhos por App (Companheiros)
Detecte automaticamente quando um jogo ou programa principal inicia (ex.: `cs2.exe`) e abra/encerre aplicativos auxiliares com linha de comando e atrasos personalizados:

![Gatilhos por App e Companheiros](docs/screenshots/companions.png)

### Perfis & Modo Isolamento (Gamer)
Crie perfis de isolamento (com predefinições prontas para jogos e foco) que encerram todos os aplicativos externos não permitidos, listando o que está rodando no PC para marcar/desmarcar:

![Perfis e Modo Isolamento Gamer](docs/screenshots/profiles-gamer.png)

### Scanner do Startup Nativo do Windows
Busque e filtre por status (*Ativos*, *Desativados*, *Requer Admin*, *No BootFlow*) e reinicie como Administrador em 1 clique para gerenciar entradas de sistema (`HKLM`):

![Startup Nativo do Windows](docs/screenshots/startup-scanner.png)

### Notificações Flutuantes (Abertura & Encerramento)
Popups discretos no canto inferior direito antes de abrir ou fechar um aplicativo, com opções para **Abrir agora**, **Adiar**, **Pular hoje** ou **Manter aberto**:

<p align="center">
  <img src="docs/screenshots/notifications.png" alt="Notificações flutuantes de abertura e encerramento" width="420" />
</p>

---

## Principais Recursos

- **4 Modos de Gatilho / Janela**
  - **Sempre ao iniciar o Windows**: abre no boot respeitando a fila ordenada (com filtro opcional de dias e horário de fim).
  - **Janela de horário**: define dias da semana + início/fim (inclusive turnos que cruzam a meia-noite). Se ligar o PC no meio da janela, abre automaticamente; fora da janela (ex.: fim de semana ou à noite), não abre. Inclui modelos rápidos de 1 clique.
  - **Horário pontual**: abre apenas no horário exato marcado, sem abrir retroativamente em boots tardios.
  - **Apenas manual**: sob demanda pelo Painel, Perfis ou Bandeja do Sistema.
- **Fila Sequencial Estrita & Notificações Individuais**
  - Numeração contínua (`#1`, `#2`, `#3`...) sem duplicatas ou saltos, com reajuste automático ao reordenar e intervalo configurável entre aplicativos.
  - Controle separado para ativar ou silenciar a notificação de **abertura** e de **encerramento** regra por regra, além de um **Modelo de Regra Padrão** configurável.
- **Modo Isolamento (Perfis Gamer / Foco)**
  - Encerra com segurança todos os aplicativos de desktop abertos que não estejam na lista permitida (protegendo automaticamente processos críticos do Windows, drivers e anti-cheat), com lista ao vivo dos apps em execução e predefinições prontas (*Gamer Competitivo*, *Gamer + Streaming*, *Foco Profundo*).
- **Gatilhos por Processo (Companheiros)**
  - Monitora um `.exe` principal (como um jogo) para abrir programas auxiliares com argumentos de linha de comando e delay de abertura, e encerrá-los automaticamente com delay configurável após o principal fechar.
- **Encerramento Automático Suave**
  - Envia `WM_CLOSE` para fechar as janelas sem perder trabalho (com opção de encerrar processo após *N* segundos).
  - **Popup flutuante antes de encerrar** com contagem regressiva e botões **+15m**, **+30m**, **Manter hoje** e **Fechar agora**.
- **Suporte Completo a Destinos do Windows**
  - **Apps Desktop** (`.exe`, `.lnk`, `.bat`, argumentos).
  - **Apps da Microsoft Store / Menu Iniciar** (descoberta automática via `Get-StartApps` — Outlook novo, WhatsApp, Teams, Spotify, etc.).
  - **Sites / Web Apps** com detecção automática de navegadores instalados (Edge, Chrome, Brave, Vivaldi, Firefox), seus **perfis reais** e modo janela dedicada (`--app` / PWA).
  - **Microsoft PowerToys Workspaces**: detecta seus Workspaces salvos e permite agendá-los por dia/horário/boot.
- **Posicionamento Nativo de Janelas (Multi-Monitor)**
  - Posicione cada app automaticamente ao abrir em qualquer monitor conectado (*Maximizado*, *Minimizado*, *Metade esquerda/direita*, *Superior/Inferior*, *4 cantos*, *Centralizado* ou coordenadas `X/Y/Largura/Altura`).
- **Perfis, Modo Feriado e Pausa Total**
  - **Modo Feriado**: pausa apenas os perfis marcados como *Pausa no Feriado* (ex.: *Trabalho*), mantendo *Pessoal* e *Estudos* ativos.
  - **Pausa Total**: pausa todos os perfis e automações (com data opcional de retorno automático).
- **Scanner do Startup Nativo do Windows**
  - Lê `HKCU\...\Run`, `HKLM\...\Run` e pastas `Startup`, permite migrar regras para o BootFlow e desativar/reativar com segurança (`StartupApproved` / backup de atalhos).
- **Instância Única + Bandeja do Sistema (System Tray)**
  - Garante apenas 1 instância rodando; abrir novamente traz a janela existente para a frente.

---

## Download

Baixe o executável ou instalador Windows na aba [**Releases**](https://github.com/RafaelSaintsB/bootflow/releases).

---

## Desenvolvimento Local

### Pré-requisitos
- **Windows 10/11** (WebView2 Runtime)
- **Node.js 20+** e **pnpm**
- **Rust** (toolchain `msvc`) + Visual Studio Build Tools (C++)

### Comandos
```powershell
# Instalar dependências
pnpm install

# Rodar em modo desenvolvimento
pnpm tauri dev

# Rodar testes unitários do motor Rust
cargo test --manifest-path src-tauri/Cargo.toml

# Gerar executável standalone (com UI embutida)
pnpm tauri build --no-bundle

# Gerar instalador Windows (NSIS)
pnpm tauri build
```

## Onde os dados ficam salvos?
Todas as configurações, perfis, regras e histórico ficam armazenados localmente em:
```
%APPDATA%\BootFlow\
```

## Licença
Distribuído sob a licença [MIT](LICENSE).
