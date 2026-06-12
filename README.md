# Controle de Atividades (PWA)

Aplicação **offline-first** para registrar atividades por período (ex.: 8:30 às 10:30) e gerar
relatórios mensais com o total de horas por atividade. Banco de dados **SQLite** rodando no
navegador (sql.js / WebAssembly), com **exportação e importação** para trocar de dispositivo.

## Funcionalidades

- **Lançar** atividade informando dia, hora de início e fim (duração calculada automaticamente).
- **Cadastro de atividades** reutilizáveis — aparecem na lista de seleção, sem redigitar texto.
- **Editar e excluir** lançamentos e atividades com facilidade.
- **Relatórios** do mês atual e **histórico** de meses anteriores, com horas por atividade.
- **Exportar / importar** o banco SQLite (`.sqlite`) e exportar relatório em **CSV**.
- **PWA**: instalável no celular/desktop e funciona **offline** (Service Worker).

## Como executar

Um Service Worker e o WASM exigem servir por HTTP (não abra via `file://`).

```bash
node serve.js
```

Depois acesse **http://localhost:8080**. Para instalar, use a opção
"Instalar app" / "Adicionar à tela inicial" do navegador.

> Qualquer servidor estático serve. Ex.: `npx serve` ou estender a um host (Netlify, GitHub Pages…).

## Onde os dados ficam

O banco é mantido no **IndexedDB** do navegador e regravado a cada alteração. Para mudar de
dispositivo: aba **Dados → Exportar banco (.sqlite)** e, no novo aparelho, **Importar**.
Faça backups periódicos — limpar os dados do navegador apaga o banco local.

## Estrutura

```
index.html            Estrutura da interface
css/styles.css        Estilos (tema claro/escuro automático)
js/db.js              Camada SQLite (sql.js) + persistência IndexedDB
js/app.js             Lógica da interface (lançamentos, relatórios, backup)
manifest.webmanifest  Manifesto PWA
service-worker.js     Cache offline
vendor/               sql.js (sql-wasm.js + sql-wasm.wasm)
icons/                Ícones do app
serve.js              Servidor estático local (Node, sem dependências)
```
