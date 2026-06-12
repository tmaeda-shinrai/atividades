/* db.js — camada de acesso ao SQLite (sql.js / WebAssembly)
   Persistência: o arquivo SQLite é salvo como bytes no IndexedDB a cada alteração. */
const DB = (() => {
  let SQL = null;     // módulo sql.js
  let db = null;      // instância do banco
  const IDB_NAME = 'atividades-store';
  const IDB_STORE = 'kv';
  const IDB_KEY = 'sqlite-db';

  const SCHEMA = `
    CREATE TABLE IF NOT EXISTS atividades (
      id    INTEGER PRIMARY KEY AUTOINCREMENT,
      nome  TEXT NOT NULL UNIQUE,
      cor   TEXT NOT NULL DEFAULT '#2563eb',
      ativo INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS registros (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      atividade_id INTEGER NOT NULL REFERENCES atividades(id),
      data         TEXT NOT NULL,         -- YYYY-MM-DD
      hora_inicio  TEXT NOT NULL,         -- HH:MM
      hora_fim     TEXT NOT NULL,         -- HH:MM
      minutos      INTEGER NOT NULL,
      observacao   TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_reg_data ON registros(data);
    CREATE INDEX IF NOT EXISTS idx_reg_ativ ON registros(atividade_id);
  `;

  /* ---------- IndexedDB ---------- */
  function idb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function idbGet() {
    const d = await idb();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(IDB_KEY);
      tx.onsuccess = () => resolve(tx.result || null);
      tx.onerror = () => reject(tx.error);
    });
  }
  async function idbSet(bytes) {
    const d = await idb();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(IDB_STORE, 'readwrite').objectStore(IDB_STORE).put(bytes, IDB_KEY);
      tx.onsuccess = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function persist() {
    await idbSet(db.export());
  }

  /* ---------- Inicialização ---------- */
  async function init() {
    SQL = await initSqlJs({ locateFile: f => `vendor/${f}` });
    const saved = await idbGet();
    if (saved) {
      db = new SQL.Database(new Uint8Array(saved));
    } else {
      db = new SQL.Database();
    }
    db.run(SCHEMA);                  // garante o schema
    if (!saved) {
      seedAtividades();
      await persist();
    }
  }

  function seedAtividades() {
    const exemplos = [
      ['Desenvolvimento', '#2563eb'],
      ['Reunião', '#16a34a'],
      ['Suporte', '#f59e0b'],
      ['Estudo', '#8b5cf6'],
    ];
    const stmt = db.prepare('INSERT OR IGNORE INTO atividades (nome, cor) VALUES (?, ?)');
    exemplos.forEach(([n, c]) => stmt.run([n, c]));
    stmt.free();
  }

  /* ---------- Helpers ---------- */
  function rows(sql, params = []) {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    const out = [];
    while (stmt.step()) out.push(stmt.getAsObject());
    stmt.free();
    return out;
  }
  function one(sql, params = []) {
    const r = rows(sql, params);
    return r.length ? r[0] : null;
  }

  /* ---------- Atividades ---------- */
  function listAtividades(incluirInativas = true) {
    const where = incluirInativas ? '' : 'WHERE ativo = 1';
    return rows(`SELECT * FROM atividades ${where} ORDER BY ativo DESC, nome COLLATE NOCASE`);
  }
  async function addAtividade(nome, cor) {
    db.run('INSERT INTO atividades (nome, cor) VALUES (?, ?)', [nome, cor]);
    await persist();
  }
  async function updateAtividade(id, nome, cor) {
    db.run('UPDATE atividades SET nome = ?, cor = ? WHERE id = ?', [nome, cor, id]);
    await persist();
  }
  async function toggleAtividade(id) {
    db.run('UPDATE atividades SET ativo = 1 - ativo WHERE id = ?', [id]);
    await persist();
  }
  async function deleteAtividade(id) {
    const usados = one('SELECT COUNT(*) AS n FROM registros WHERE atividade_id = ?', [id]).n;
    if (usados > 0) {
      const e = new Error('EM_USO');
      e.code = 'EM_USO';
      e.count = usados;
      throw e;
    }
    db.run('DELETE FROM atividades WHERE id = ?', [id]);
    await persist();
  }

  /* ---------- Registros ---------- */
  async function addRegistro(r) {
    db.run(
      'INSERT INTO registros (atividade_id, data, hora_inicio, hora_fim, minutos, observacao) VALUES (?,?,?,?,?,?)',
      [r.atividade_id, r.data, r.hora_inicio, r.hora_fim, r.minutos, r.observacao || null]
    );
    await persist();
  }
  async function updateRegistro(id, r) {
    db.run(
      'UPDATE registros SET atividade_id=?, data=?, hora_inicio=?, hora_fim=?, minutos=?, observacao=? WHERE id=?',
      [r.atividade_id, r.data, r.hora_inicio, r.hora_fim, r.minutos, r.observacao || null, id]
    );
    await persist();
  }
  async function deleteRegistro(id) {
    db.run('DELETE FROM registros WHERE id = ?', [id]);
    await persist();
  }
  function getRegistro(id) {
    return one('SELECT * FROM registros WHERE id = ?', [id]);
  }
  function ultimosRegistros(limit = 15) {
    return rows(
      `SELECT r.*, a.nome AS atividade_nome, a.cor AS atividade_cor
       FROM registros r JOIN atividades a ON a.id = r.atividade_id
       ORDER BY r.data DESC, r.hora_inicio DESC, r.id DESC LIMIT ?`,
      [limit]
    );
  }
  function registrosDoMes(mes /* YYYY-MM */) {
    return rows(
      `SELECT r.*, a.nome AS atividade_nome, a.cor AS atividade_cor
       FROM registros r JOIN atividades a ON a.id = r.atividade_id
       WHERE substr(r.data,1,7) = ?
       ORDER BY r.data DESC, r.hora_inicio ASC, r.id ASC`,
      [mes]
    );
  }
  function resumoDoMes(mes) {
    return rows(
      `SELECT a.nome AS atividade_nome, a.cor AS atividade_cor, SUM(r.minutos) AS total_min, COUNT(*) AS qtd
       FROM registros r JOIN atividades a ON a.id = r.atividade_id
       WHERE substr(r.data,1,7) = ?
       GROUP BY r.atividade_id
       ORDER BY total_min DESC`,
      [mes]
    );
  }
  function historicoMeses() {
    return rows(
      `SELECT substr(data,1,7) AS mes, SUM(minutos) AS total_min, COUNT(*) AS qtd
       FROM registros GROUP BY mes ORDER BY mes DESC`
    );
  }
  function stats() {
    return {
      registros: one('SELECT COUNT(*) AS n FROM registros').n,
      atividades: one('SELECT COUNT(*) AS n FROM atividades').n,
      totalMin: one('SELECT COALESCE(SUM(minutos),0) AS n FROM registros').n,
      meses: one('SELECT COUNT(DISTINCT substr(data,1,7)) AS n FROM registros').n,
    };
  }

  /* ---------- Exportar / Importar ---------- */
  function exportBytes() {
    return db.export();
  }
  async function importBytes(bytes) {
    const candidate = new SQL.Database(new Uint8Array(bytes));
    // valida estrutura mínima
    candidate.exec('SELECT 1 FROM atividades LIMIT 1');
    candidate.exec('SELECT 1 FROM registros LIMIT 1');
    if (db) db.close();
    db = candidate;
    db.run(SCHEMA);
    await persist();
  }
  async function wipe() {
    db.run('DELETE FROM registros; DELETE FROM atividades; DELETE FROM sqlite_sequence;');
    seedAtividades();
    await persist();
  }

  return {
    init,
    listAtividades, addAtividade, updateAtividade, toggleAtividade, deleteAtividade,
    addRegistro, updateRegistro, deleteRegistro, getRegistro,
    ultimosRegistros, registrosDoMes, resumoDoMes, historicoMeses, stats,
    exportBytes, importBytes, wipe,
  };
})();
