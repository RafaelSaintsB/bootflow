# BootFlow

Gerenciador inteligente de inicialização e rotinas de aplicativos para **Windows 10/11**, construído com **Tauri v2 (Rust)** + **React / TypeScript / Tailwind CSS**.

O **BootFlow** substitui o Startup simples do Windows por uma bancada operacional orientada a **rotinas, dias da semana e janelas de horário**, com ordenação cronológica automática, arraste entre regras do mesmo horário, notificações interativas antes de abrir ou fechar apps, posicionamento visual multi-monitor e integração com **Microsoft PowerToys Workspaces**.

![Bancada Tátil — BootFlow](docs/screenshots/dashboard.png)

---

## Screenshots

### Bancada Mestre-Detalhe, Fila Cronológica e Grade Visual de Monitor
Edição direta sem modais: barra lateral expansível, filtros **Todos · Ativos · Agendados**, ordenação estritamente cronológica pelo horário de disparo (com drag-and-drop entre aplicativos que abrem no mesmo horário) e grade visual interativa de posicionamento por monitor:

![Bancada Principal e Inspetor ao Vivo](docs/screenshots/dashboard.png)

### Linha do Tempo 24h do Dia
Visualize todas as janelas ativas de hoje com marcador em tempo real da hora atual e clique em qualquer barra para ajustar a regra no inspetor:

![Linha do Tempo 24h](docs/screenshots/timeline.png)

### Gatilhos por App (Companheiros)
Detecte automaticamente quando um jogo ou programa principal inicia (ex.: `cs2.exe`) e abra/encerre aplicativos auxiliares com argumentos de linha de comando e atrasos personalizados:

![Gatilhos por App e Companheiros](docs/screenshots/companions.png)

### Perfis & Modo Isolamento (Gamer)
Crie perfis de isolamento (com predefinições prontas para jogos e foco) que encerram todos os aplicativos externos não permitidos, listando o que está rodando no PC para marcar/desmarcar:

![Perfis e Modo Isolamento Gamer](docs/screenshots/profiles-gamer.png)

### Scanner do Startup Nativo do Windows
Busque e filtre por status (*Ativos*, *Desativados*, *Requer Admin*, *No BootFlow*) e reinicie como Administrador em 1 clique para gerenciar entradas de sistema (`HKLM`):

![Startup Nativo do Windows](docs/screenshots/startup-scanner.png)

### Notificações Flutuantes (Abertura & Encerramento)
Popups discretos no canto inferior direito antes de abrir ou fechar um aplicativo, com opções para **Abrir**, **Adiar**, **Pular** ou **Manter aberto**:

<p align="center">
  <img src="docs/screenshots/notifications.png" alt="Notificações flutuantes de abertura e encerramento" width="400" />
</p>

---

## Principais Recursos

- **Interface Mestre-Detalhe (Bancada Tátil)**
  - Edição inline sem modais, barra lateral expansível/recolhível, filtros rápidos (**Todos**, **Ativos**, **Agendados**), tema grafite anodizado (e opção clara em Configurações) e fontes locais **Figtree + JetBrains Mono**.
- **4 Modos de Gatilho / Janela**
  - **Sempre ao iniciar o Windows**: abre no boot respeitando a fila ordenada (com filtro opcional de dias e horário de fim).
  - **Janela de horário**: define dias da semana + início/fim (inclusive turnos que cruzam a meia-noite). Se ligar o PC no meio da janela, abre automaticamente; fora da janela, não abre. Inclui modelos rápidos de 1 clique.
  - **Horário pontual**: abre apenas no horário exato marcado, sem abrir retroativamente em boots tardios.
  - **Apenas manual**: sob demanda pela Bancada, Perfis ou Bandeja do Sistema.
- **Fila Cronológica & Reordenação por Mesmo Horário**
  - A sequência (`#1`, `#2`, `#3`...) segue automaticamente a ordem dos horários (**Sempre ao iniciar** → **Horário de início** → **Manual**), verificando se cada app já está em execução antes de abrir.
  - Drag-and-drop e setas de reordenação operam entre aplicativos que disparam no mesmo horário, com intervalo configurável entre lançamentos.
  - Controle individual de notificação de **abertura** e de **encerramento** regra por regra, além de **Modelo de Regra Padrão** configurável.
- **Modo Isolamento (Perfis Gamer / Foco)**
  - Encerra com segurança todos os aplicativos de desktop abertos que não estejam na lista permitida (protegendo automaticamente processos críticos do Windows, drivers e anti-cheat), com lista ao vivo dos apps em execução e predefinições prontas (*Gamer Competitivo*, *Gamer + Streaming*, *Foco Profundo*).
- **Gatilhos por Processo (Companheiros)**
  - Monitora um `.exe` principal (como um jogo) para abrir programas auxiliares com argumentos de linha de comando e delay de abertura, e encerrá-los automaticamente com delay configurável após o principal fechar.
- **Encerramento Automático Suave**
  - Envia `WM_CLOSE` para fechar as janelas sem perder trabalho (com opção de encerrar processo após *N* segundos).
  - **Popup flutuante antes de encerrar** com contagem regressiva e botões **+15m**, **+30m**, **Manter** e **Fechar**.
- **Suporte Completo a Destinos do Windows**
  - **Apps Desktop** (`.exe`, `.lnk`, `.bat`, argumentos).
  - **Apps da Microsoft Store / Menu Iniciar** (descoberta automática via `Get-StartApps` — Outlook novo, WhatsApp, Teams, Spotify, etc.).
  - **Sites / Web Apps** com detecção automática de navegadores instalados (Edge, Chrome, Brave, Vivaldi, Firefox), seus **perfis reais** e modo janela dedicada (`--app` / PWA).
  - **Microsoft PowerToys Workspaces**: detecta seus Workspaces salvos e permite agendá-los por dia/horário/boot.
- **Posicionamento Visual de Janelas (Multi-Monitor)**
  - Grade interativa para posicionar cada app automaticamente ao abrir em qualquer monitor conectado (*Maximizado*, *Minimizado*, *Metade esquerda/direita*, *Superior/Inferior*, *4 cantos*, *Centralizado* ou coordenadas `X/Y/Largura/Altura`).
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
