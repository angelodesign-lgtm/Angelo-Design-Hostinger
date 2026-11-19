// CORREÇÃO: a coleção `documents` foi criada sem os campos de sistema `created`
// e `updated` (autodate). Sem eles, qualquer listagem com sort=-created (como a
// da página Documentos) responde 400 "Something went wrong while processing
// your request". Esta migration adiciona os dois campos como autodate e faz o
// backfill das linhas existentes (o autodate só preenche em CREATE/UPDATE via
// app.save de Records, não em ALTER TABLE — por isso o UPDATE explícito).
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('documents')

    if (!col.fields.getByName('created')) {
      col.fields.add(new AutodateField({ name: 'created', onCreate: true, onUpdate: false }))
    }
    if (!col.fields.getByName('updated')) {
      col.fields.add(new AutodateField({ name: 'updated', onCreate: true, onUpdate: true }))
    }
    app.save(col)

    // Backfill: registros criados antes da correção ficam com created/updated
    // vazios ("0001-01-01 00:00:00.000Z" como zero-value do DateTime no
    // PocketBase). Idempotente: só toca linhas com created no valor zerado.
    app
      .db()
      .newQuery(`
      UPDATE documents
      SET created = datetime('now'),
          updated = datetime('now')
      WHERE created IS NULL OR created <= '0001-01-02 00:00:00'
    `)
      .execute()
  },
  (app) => {
    // down: remove os campos adicionados (best-effort, sem quebrar se ausentes).
    const col = app.findCollectionByNameOrId('documents')
    if (col.fields.getByName('created')) col.fields.removeByName('created')
    if (col.fields.getByName('updated')) col.fields.removeByName('updated')
    app.save(col)
  },
)
