// Remove a coleção carta_submissions (envios da antiga ferramenta "Papel de Carta").
// A ferramenta foi retirada do site; a coleção não é usada por nenhuma outra parte do sistema.
migrate(
  (app) => {
    let letters
    try {
      letters = app.findCollectionByNameOrId('carta_submissions')
    } catch (_) {
      // Já removida (ex.: banco criado sem a coleção): nada a fazer.
      return
    }
    app.delete(letters)
  },
  (app) => {
    // Remoção irreversível: os envios antigos não são restaurados.
  },
)
