# Hipatec - frontend

Aplicação web da Hipatec em Angular 20, Ionic 8 e Capacitor 8. A [interface de produção](https://hipatec.app/) está no Cloudflare Pages. A [API Spring Boot](https://github.com/hipatec/hipatec) roda separadamente no Railway.

## Executar localmente

Use Node.js da linha 22 a partir de 22.12 e npm. Na raiz deste repositório, instale as dependências do lockfile e inicie o servidor Angular. Não é preciso instalar Angular CLI ou Ionic CLI globalmente.

```bash
npm ci
npm start -- --port 8100
```

Abra [a interface local](http://localhost:8100/). A página inicial pública funciona sem a API. Para cadastro, login e áreas autenticadas, inicie também o backend seguindo o [README da API](https://github.com/hipatec/hipatec#readme). Use `localhost` nos dois serviços e mantenha `HIPATEC_FRONTEND_ORIGIN=http://localhost:8100` no backend local.

## Configuração da API

- **Desenvolvimento**: [environment.ts](src/environments/environment.ts) usa `http://localhost:8080/` ao abrir em `localhost`. Em outro hostname, usa o protocolo e hostname da página com a porta `8080`. Isso não configura automaticamente o CORS do backend.
- **Produção**: o bundle servido em [hipatec.app](https://hipatec.app/) usa `https://hipatec-production-15819412.up.railway.app/`. O build de produção troca o arquivo de desenvolvimento por [environment.prod.ts](src/environments/environment.prod.ts), conforme [angular.json](angular.json).

Se o clone estiver atrás de `origin/main`, confira o arquivo antes de compilar: clones anteriores a `96f24c8` ainda podem apontar para o Railway antigo. Mantenha a barra final na URL e não coloque segredos nos arquivos de ambiente do Angular: seus valores entram no bundle público.

## Rotas e sessão

A [configuração de rotas](src/app/app.routes.ts) separa a apresentação pública do feed autenticado. A API controla sessão por cookie `HttpOnly`, proteção contra falsificação de requisições (CSRF) e permissões. Os guards do Angular não substituem a autorização no servidor.

| Rota | Finalidade |
| --- | --- |
| `/`, `/cadastro`, `/login` | Apresentação, cadastro e entrada de estudante ou mentora |
| `/forgot-password`, `/redefinir-senha` | Solicitar recuperação e usar o link recebido |
| `/home`, `/profile`, `/configuracoes` | Comunidade, perfil e configurações da conta |
| `/painel`, `/vagas` | Agenda, oportunidades e vagas |
| `/explorar`, `/aprendizado` | Catálogo e conteúdos em que a pessoa está inscrita |
| `/gestao-mentorias` | Gestão de conteúdos por mentoras autorizadas |
| `/login?retorno=%2Fadmin`, `/admin` | Entrada administrativa e painel com perfis, denúncias e conteúdos |

Cadastro e login são fluxos separados. A mentora precisa de aprovação para acesso pleno. A recuperação não inicia sessão nem confirma entrega do e-mail: a solicitação aceita é diferente de uma mensagem recebida.

As telas ficam em `src/app/pages/`, os componentes compartilhados em `src/app/components/` e a integração HTTP e os guards de sessão em `src/app/services/` e `src/app/guards/`.

## Build, testes e limites do QA

Use Chrome ou Chromium para os testes Jasmine/Karma. Defina `CHROME_BIN` com o caminho do navegador se o Karma não o localizar.

```bash
npm run build
npm run build -- --configuration development
npm test -- --watch=false --browsers=ChromeHeadless
npm run lint
```

O build gera `www/`. O comando sem configuração explícita usa produção. Para testar só a apresentação pública, rode:

```bash
npm test -- --watch=false --browsers=ChromeHeadless \
  --include=src/app/pages/apresentacao/apresentacao.page.spec.ts
```

Para QA integrado, registre a versão, o ambiente, o papel e o resultado de cada jornada. Use dados sintéticos: confira cadastro, entrada e destino por papel, e se ações autorizadas persistem após recarregar. Testes com a API simulada não comprovam persistência. Um smoke de login, perfil e feed também não cobre todas as áreas autenticadas.

A correção de limpeza do formulário após cadastro foi publicada em `89fed8c`. A presença desse ajuste e a resposta da página pública não comprovam homologação integral de produção. Não publique credenciais, dados de participantes ou detalhes de contas de QA.
