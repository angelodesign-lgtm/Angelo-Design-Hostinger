# Alteração: unidade de cobrança por opção de variação

## O que foi alterado

- O cadastro não apresenta mais o seletor global de tipo de unidade.
- Cada opção de variação possui seu próprio tipo: Unidade ou m².
- Para opções em m², o cadastro permite definir a área mínima faturada.
- A página do produto solicita largura e altura quando uma opção em m² é selecionada.
- O total é calculado por largura × altura × preço por m².
- Carrinho e checkout enviam as dimensões e os servidores recalculam a cobrança usando a configuração salva no produto.
- A validação do checkout Mercado Pago e InfinitePay considera a unidade da opção escolhida.
- Produtos antigos continuam usando os campos legados do produto quando as opções ainda não têm unidade própria.

## Banco de dados

Não é necessária migração: as configurações novas são gravadas no campo JSON `variant_options`, que já existe na coleção `products`.

## Testes recomendados

1. Cadastrar um produto com variação Tamanho e opções P e M.
2. Configurar P como Unidade, preço R$ 20,00.
3. Configurar M como m², preço R$ 50,00 por m² e área mínima 0,10.
4. Na loja, selecionar P e confirmar que não aparecem campos de dimensão e o valor é R$ 20,00.
5. Selecionar M, informar largura 2 m e altura 3 m e confirmar área de 6 m² e total de R$ 300,00.
6. Adicionar os dois casos ao carrinho separadamente e conferir o resumo.
7. Testar o checkout com Mercado Pago e InfinitePay em ambiente de teste.

## Observação

A instalação das dependências não pôde ser concluída neste ambiente por indisponibilidade de acesso ao registro npm. Os arquivos TypeScript/TSX passaram pela verificação de sintaxe e os hooks JavaScript passaram por `node --check`, mas o build completo precisa ser executado no Skip ou em ambiente com as dependências instaladas.
