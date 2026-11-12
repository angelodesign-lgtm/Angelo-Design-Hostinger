migrate(
  (app) => {
    const products = app.findCollectionByNameOrId('products')

    if (!products.fields.getByName('novelty')) {
      products.fields.add(
        new BoolField({
          name: 'novelty',
        }),
      )
    }

    app.save(products)
  },
  (app) => {
    try {
      const products = app.findCollectionByNameOrId('products')
      try {
        products.fields.removeByName('novelty')
      } catch (_) {}
      app.save(products)
    } catch (_) {}
  },
)
