# Changelog

All notable changes to **Thoth IDE** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.2] - 2026-12-15

### Fixed
- **Auto-Updater Execution & Electron Close (`@thoth/updater`):** Spawn the downloaded setup `.exe` directly with `/update` (`windowsHide: false`) instead of a delayed hidden PowerShell wrapper that was terminated by `process.exit(0)` in the backend, and call `window.close()` from the frontend modal so the Electron IDE closes cleanly as the installer takes over.

## [0.2.1] - 2026-12-15

### Fixed
- **Proprietary License Display (`@thoth/extension-manager`, `LICENSE`):** Bundled `THOTH-LICENSE` inside `resources/app/` and updated `getLicenseText()` so the License & About modals always show Abhishek Mitra (`indoctrinatedrecluse`) @ 2026 proprietary terms (including Licensor) instead of Electron's MIT `LICENSE`.
- **Problems Panel Toggle (`@thoth/ext-ui`):** Fixed `problems:toggle` → `problemsView:toggle` on the bottom status bar **Problems** toggle button.

## [0.2.0] - 2026-12-15

### Added
- **Web & Full-Stack Studio (`@thoth/web-studio`):** Live Reload / Hotwire (`chokidar` + `ws` + Maven/Gradle incremental Java compile), embedded Electron `<webview>` Internal Chromium Browser with Desktop/Tablet/Mobile viewports, programmatic Prettier formatting & TypeScript diagnostics, and Spring/Express/Next.js Endpoint & Java DTO → TypeScript Studio.
- **Thoth API Studio (`@thoth/api-studio`):** Postman/Insomnia-style HTTP client with persistent collections, `{{env}}` variable interpolation, Bearer/Basic/API-Key auth, Params/Headers/JSON/Form bodies, parsed `Set-Cookie` inspector, and cURL export.
- **Database & Docker Studios (`@thoth/infra-studio`):** SQLite (`node:sqlite`), PostgreSQL (`psql`), and MySQL (`mysql`) query/schema explorer plus live Docker container controls, logs, and `docker compose up/down`.
- **14 Java & JS Stack Extensions (`@thoth/lang-stacks`):** Spring Boot, Jakarta EE/JAX-RS, Quarkus/Micronaut, JSP/Thymeleaf, Maven/Gradle, React, Next.js, Vue 3, Angular, Svelte 5, Tailwind, Express/Fastify, NestJS, Prisma, and GraphQL with Monarch grammars, `Ctrl+Alt+S` Quick Stack Snippet Picker, Outline/Breadcrumbs `DocumentSymbolProvider`s, and `Ctrl+.` `CodeActionProvider` quick fixes.
- **Full Eclipse Theia Workbench Integrations (`@thoth/theia-integrations`):** Real `TaskProvider` (Maven/Gradle/npm), native `TestController` (`@theia/test`), `git log` File Timeline (`@theia/timeline`), Java/TS `TypeHierarchy` & `CallHierarchy`, live `ProblemManager` markers, `OutputChannel`s, `@theia/toolbar`, `@theia/secondary-window`, `@theia/memory-inspector`, `@theia/notebook`, `@theia/editor-preview`, and pre-bundled Open VSX Java & JS plugins (`redhat.java`, `vscjava.vscode-maven`, `vscjava.vscode-java-debug`, `ms-vscode.js-debug`).
- **Editor-Canvas Split Diff & Multi-File Review (`@thoth/ai-core`):** Clicking any AI write in BYOK AI Chat or Antigravity (`agy acp`, now with `beforeContent`/`afterContent` snapshots) opens Theia's Monaco Split Diff Editor on the main canvas; clicking **Review (N)** on the Run Summary opens a scrollable multi-file Split/Inline diff review widget.

### Fixed
- Upgraded CI GitHub Actions to Node 24-native versions (`checkout@v5`, `setup-node@v5`, `gh release create`).
- Fixed `ThothSetupUI.cs` locked-DLL handling, `thoth-icon.png`/`.ico` multi-size rendering, `rcedit` exe branding, `fileNavigator:activate` command, topological extension dependency activation, and dark Obsidian/Lapis notification toast & dialog CSS.

## [0.1.0] - 2026-12-14

### Added
- **Core Workbench & Branding:** Eclipse Theia + Electron shell with Obsidian & Gold mythological theming, interactive Thoth Sacred Canvas, Crane/Ibis SVG/PNG/ICO branding, and `Help -> About` with author links and minimizable License view.
- **Text Editor & QoL (`@thoth/editor-qol`):** Unified Command Palette, search & replace, Quick Open, live `Help -> Documentation...` and `Help -> Keyboard Shortcuts...` modals, Focused Scribe Mode, text transforms, and improved pane resize handles.
- **Extension Manager & Engines (`@thoth/extension-manager`):** Dynamic extension orchestrator with Subordinate **Conflict Resolution Engine**, **PATH Compiler Detection Engine**, and **Licensor** integration (`ADM-`, `DEV-`, `USER-` + 60-day Trial) persisted encrypted in Windows Registry (`HKCU\Software\ThothIDE\License`) with live, reload-free gating and status bar badges.
- **Language Support:** Built-in Monarch highlighting, snippets, and compiler probes for Java, JS/TS, C/C++, Python, Rust, Go, Markdown (with Live Preview), Kotlin, Scala, Zig, SQL, YAML/TOML, and Shell/PowerShell.
- **Java IDE & Visual Git Studio:** Java/Maven/Gradle project openers, Build/Run/Debug toolbar & JDWP/breakpoint support (`@thoth/java-ide`), plus Visual Git Studio (`@thoth/git-studio`) with `M`/`A`/`D`/`?` staging, diffs, SVG commit tree, branches, and workflow runs.
- **20 Functional & UI Extensions:** 10 functional developer tools (`@thoth/ext-functional`) and 10 UI extensions (`@thoth/ext-ui`).
- **Java & JS Pro Inspector (`@thoth/ext-ide-pro`):** Real `package.json` / `pom.xml` / `build.gradle(.kts)` dependency inspector with `npm outdated` / `mvn dependency:tree` runner, live JVM (`jps -l`) & Node process monitor with terminate controls, plus paid-gated Call/Import Constellation SVG graph and live 2.5s Memory Sparklines.
- **Notifications Engine (`@thoth/notifications`):** Status-bar bell queue with startup environment re-evaluation, direct error popups, and action buttons.
- **AI / LLM Extensions:** BYOK AI Chat (`@thoth/ai-chat`) powered by the Vercel AI SDK with AES-256-GCM Registry API key storage, model connection testing, reasoning/tool bubbles, click-to-diff, and YOLO mode; plus Antigravity `agy acp` client (`@thoth/ai-antigravity`) with remembered executable path validation/fallback notifications, minimizable CLI login guide, Turbo mode, and workspace-scoped chat history.
- **Auto-Updater & Release Pipeline:** `@thoth/updater` (`Help -> Check for Updates...` + startup check with Markdown release notes and download progress bar), NSIS Windows installer (`installer/thoth-installer.nsi`), and GitHub Actions release workflow (`.github/workflows/release.yml`).
