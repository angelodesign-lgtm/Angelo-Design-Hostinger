# Angelo Design — Migração Supabase — Etapa 01 (autenticação)

Esta etapa substitui somente a camada de autenticação do frontend PocketBase pelo Supabase Auth e a tabela `public.profiles`. O visual das páginas é mantido. O restante do projeto ainda contém chamadas PocketBase e NÃO deve ter a dependência removida.

## Arquivos incluídos

- `src/lib/supabase/client.ts` — cliente Supabase e persistência híbrida da sessão.
- `src/contexts/AuthContext.tsx` — login, cadastro, logout, perfil, senha, e-mail e recuperação.
- `src/pages/AuthPage.tsx` — tratamento do cadastro que aguarda confirmação de e-mail.
- `src/pages/ResetPasswordPage.tsx` — aceita retorno de recuperação do Supabase (PKCE/hash).
- `src/pages/AccountPage.tsx` e `src/pages/admin/SettingsPage.tsx` — texto correto para confirmação de alteração de e-mail.
- `package.json` — adiciona `@supabase/supabase-js`.
- `.env.example.supabase` — nomes das variáveis necessárias.

## Aplicação na cópia do StackBlitz

1. Faça uma cópia/branch de segurança antes de substituir qualquer arquivo.
2. Copie os arquivos desta etapa para os mesmos caminhos do projeto, substituindo os arquivos existentes.
3. No terminal do StackBlitz, execute:

   ```bash
   pnpm add @supabase/supabase-js
   ```

   Se o projeto estiver usando npm, use `npm install @supabase/supabase-js`.

4. Nas variáveis de ambiente do StackBlitz, configure:

   ```env
   VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
   VITE_SUPABASE_ANON_KEY=SUA_CHAVE_PUBLICAVEL_OU_ANON
   ```

   Obtenha os valores em Supabase → Project Settings → API. Use somente a chave publicável/anon no navegador. NUNCA coloque `service_role` no frontend.

5. No Supabase, abra Authentication → URL Configuration e inclua os endereços de desenvolvimento e produção em **Redirect URLs**, incluindo:
   - `http://localhost:5173/**` (se usar localmente)
   - URL de preview do StackBlitz
   - domínio definitivo do site, por exemplo `https://angelodesign.com.br/**`

6. Confirme em Authentication → Providers → Email se a confirmação de e-mail está habilitada. O código suporta os dois cenários: com confirmação, informa que o cadastro foi criado e direciona para o login; sem confirmação, autentica imediatamente.
7. Configure também o SMTP de produção do Supabase antes de testar recuperação/alteração de e-mail com usuários reais. O serviço de e-mail padrão pode ter limites.
8. Execute o build e teste primeiro com uma conta de cliente e depois com uma conta administrativa já existente.

## O que esta etapa usa do banco atual

- `profiles.id` ligado a `auth.users.id` pelo trigger `on_auth_user_created`.
- Campos existentes: `name`, `avatar`, `role`, `phone`, `cashback_balance`, `address`, `created_at`, `updated_at`.
- O trigger atual define `role = 'cliente'`. O frontend não permite escolher ou promover para `admin`.
- A leitura/atualização do próprio perfil depende das políticas RLS já existentes.

Nenhuma migration ou SQL deve ser executada para esta etapa.

## Limites conhecidos / validação necessária

- A sessão PocketBase antiga não é convertida automaticamente em sessão Supabase. Usuários precisarão autenticar no Supabase; a migração de credenciais/dados de usuários será tratada separadamente.
- A opção "Permanecer conectado" continua controlando `localStorage` versus `sessionStorage`.
- A recuperação de senha usa o fluxo de link do Supabase e precisa do Redirect URL permitido.
- A alteração de e-mail pode exigir confirmação no endereço antigo e/ou no novo, conforme as configurações do Supabase.
- As demais páginas e serviços ainda usam PocketBase para produtos, carrinho, pedidos, configurações, documentos, portfólio e endpoints de pagamento/frete. Portanto, esta etapa isolada NÃO representa a migração completa nem deve ser publicada como versão final.
- O build ainda precisa ser executado no StackBlitz após instalar a dependência; não foi possível validar a compilação neste ambiente sem instalar as dependências do projeto.
