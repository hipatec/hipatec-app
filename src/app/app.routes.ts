import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { authGuard, restrictedGuard } from './services/auth.guard';
import { guestGuard } from './guards/guest.guard';
import { AREAS_ADMIN } from './pages/admin/admin-areas';
import { CodigoErro, ESTADOS_ERRO } from './pages/erro/erro-estados';

export const routes: Routes = [
  { path: 'conta-restrita', title: 'Acesso restrito', canActivate: [restrictedGuard], loadComponent: () => import('./pages/conta-restrita/conta-restrita.page').then(m => m.ContaRestritaPage) },
  { path: 'explorar/cursos/:id', title: 'Apresentação do curso', canActivate: [authGuard], loadComponent: () => import('./pages/curso-apresentacao/curso-apresentacao.page').then(m => m.CursoApresentacaoPage) },
  { path: 'aprendizado/mentorias/:id', title: 'Acessar mentoria', canActivate: [authGuard], loadComponent: () => import('./pages/mentoria-conteudo/mentoria-conteudo.page').then(m => m.MentoriaConteudoPage) },
  { path: 'explorar/mentorias/:id', title: 'Apresentação da mentoria', canActivate: [authGuard], loadComponent: () => import('./pages/mentoria-detalhe/mentoria-detalhe.page').then(m => m.MentoriaDetalhePage) },
  { path: 'explorar', title: 'Explorar', canActivate: [authGuard], loadComponent: () => import('./pages/explorar/explorar.page').then(m => m.ExplorarPage) },
  { path: 'aprendizado/cursos/:id/editar', redirectTo: 'gestao-mentorias/cursos/:id/editar', pathMatch: 'full' },

  {
    path: 'configuracoes', title: 'Configurações',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/configuracoes/configuracoes.page').then(m => m.ConfiguracoesPage)
  },
  { path: 'aprendizado/cursos/novo', pathMatch: 'full', redirectTo: ({ queryParams, fragment }) => inject(Router).createUrlTree(['/gestao-mentorias'], { queryParams: { ...queryParams, criar: 'course' }, fragment: fragment ?? undefined }) },
  {
    path: 'gestao-mentorias/cursos/:id/editar', title: 'Editar curso',
    canActivate: [authGuard],
    data: { editar: true, roles: ['mentoras'] },
    canDeactivate: [(page: { canLeave(): Promise<boolean> }) => page.canLeave()],
    loadComponent: () => import('./pages/curso/curso.page').then(m => m.CursoPage)
  },
  {
    path: 'aprendizado/cursos/:id', title: 'Estudar curso', canActivate: [authGuard],
    canDeactivate: [(page: { canLeave(): Promise<boolean> }) => page.canLeave()],
    loadComponent: () => import('./pages/curso/curso.page').then(m => m.CursoPage)
  },
  { path: 'mentorias/novo', pathMatch: 'full', redirectTo: ({ queryParams, fragment }) => inject(Router).createUrlTree(['/gestao-mentorias'], { queryParams: { ...queryParams, criar: 'mentoring' }, fragment: fragment ?? undefined }) },
  { path: 'mentorias/:id/editar', pathMatch: 'full', redirectTo: 'gestao-mentorias/mentorias/:id/editar' },
  { path: 'gestao-mentorias/mentorias/:id/editar', title: 'Editar mentoria', canActivate: [authGuard], data: { editarMentoria: true, roles: ['mentoras'] },
    canDeactivate: [(page: { canLeave(): Promise<boolean> }) => page.canLeave()],
    loadComponent: () => import('./pages/gestao-mentorias/gestao-mentorias.page').then(m => m.GestaoMentoriasPage) },
  {
    path: 'vagas/nova', title: 'Adicionar vaga',
    canActivate: [authGuard],
    data: { mode: 'job', roles: ['mentoras', 'administradores', 'administrador'] },
    loadComponent: () => import('./pages/workspace-form/workspace-form.page').then(m => m.WorkspaceFormPage)
  },
  {
    path: 'vagas/:id/editar', title: 'Editar vaga',
    canActivate: [authGuard],
    data: { mode: 'job', roles: ['mentoras', 'administradores', 'administrador'] },
    loadComponent: () => import('./pages/workspace-form/workspace-form.page').then(m => m.WorkspaceFormPage)
  },
  {
    // Evento novo abre sobre o painel, preservando os demais parâmetros e o fragmento.
    path: 'calendario/eventos/novo',
    redirectTo: ({ queryParams, fragment }) => inject(Router).createUrlTree(['/painel'], {
      queryParams: { ...queryParams, evento: 'novo' }, fragment: fragment ?? undefined
    }),
    pathMatch: 'full'
  },
  {
    path: 'calendario/eventos/:id/editar',
    pathMatch: 'full',
    redirectTo: ({ params, queryParams, fragment }) => inject(Router).createUrlTree(['/painel'], {
      queryParams: { ...queryParams, evento: null, editarEvento: params['id'] }, fragment: fragment ?? undefined
    })
  },
  {
    path: 'home', title: 'Comunidade',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/home/home.page').then((m) => m.HomePage),
  },
  {
    path: '', title: 'Início',
    loadComponent: () => import('./pages/apresentacao/apresentacao.page').then((m) => m.ApresentacaoPage),
    pathMatch: 'full',
  },
  {
    path: 'login', title: 'Login',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/login/login.page').then( m => m.LoginPage)
  },
  {
    path: 'excluir-conta',
    pathMatch: 'full',
    redirectTo: 'configuracoes'
  },
  {
    path: 'redefinir-senha', title: 'Redefinir senha',
    data: { redefinir: true },
    loadComponent: () => import('./pages/forgot-password/forgot-password.page').then(m => m.ForgotPasswordPage)
  },
  {
    path: 'vagas', title: 'Vagas',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/vagas/vagas.page').then(m => m.VagasPage)
  },
  {
    path: 'aprendizado', title: 'Meu aprendizado',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/aprendizado/aprendizado.page').then(m => m.AprendizadoPage)
  },
  {
    path: 'gestao-mentorias', title: 'Gestão de mentorias',
    canActivate: [authGuard],
    canDeactivate: [(page: { canLeave(): Promise<boolean> }) => page.canLeave()],
    data: { roles: ['mentoras'] },
    loadComponent: () => import('./pages/gestao-mentorias/gestao-mentorias.page').then(m => m.GestaoMentoriasPage)
  },
  // Cada área administrativa tem URL própria; a autorização real é do backend (/admin/** exige ROLE_ADMIN).
  {
    path: 'admin',
    title: 'Administração',
    canActivate: [authGuard],
    data: { roles: ['administradores', 'administrador'] },
    loadComponent: () => import('./pages/admin/admin.page').then(m => m.AdminPage)
  },
  ...(['perfis', 'denuncias', 'conteudos'] as const).map(area => ({
    path: `admin/${area}`,
    title: `Administração · ${AREAS_ADMIN[area].titulo}`,
    canActivate: [authGuard],
    data: { area, roles: ['administradores', 'administrador'] },
    loadComponent: {
      perfis: () => import('./pages/admin-perfis/admin-perfis.page').then(m => m.AdminPerfisPage),
      denuncias: () => import('./pages/admin-denuncias/admin-denuncias.page').then(m => m.AdminDenunciasPage),
      conteudos: () => import('./pages/admin-conteudos/admin-conteudos.page').then(m => m.AdminConteudosPage)
    }[area]
  })),
  {
    path: 'mentorias',
    pathMatch: 'full',
    redirectTo: ({ queryParams, fragment }) => inject(Router).createUrlTree(['/painel'], { queryParams, fragment: fragment ?? undefined })
  },
  {
    path: 'painel',
    title: 'Painel e agenda',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/mentorias/mentorias.page').then( m => m.MentoriasPage)
  },
  {
    path: 'onboarding', title: 'Primeiros passos',
    data: { roles: ['estudantes'] },
    canActivate: [authGuard],
    loadComponent: () => import('./pages/onboarding/onboarding.page').then(m => m.OnboardingPage)
  },
  {
    path: 'cadastro', title: 'Cadastro',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/cadastro/cadastro.page').then( m => m.CadastroPage)
  },
  {
    path: 'post/:id', title: 'Publicação',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/post-detail/post-detail.page').then(m => m.PostDetailPage)
  },
  {
    path: 'profile/:role/:id', title: 'Perfil',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/profile/profile.page').then(m => m.ProfilePage)
  },
  {
    path: 'profile', title: 'Meu perfil',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/profile/profile.page').then( m => m.ProfilePage)
  },
  {
    path: 'mentorias/cadastro',
    redirectTo: '/mentorias/novo', pathMatch: 'full'
  },
  {
    path: 'forgot-password', title: 'Recuperar senha',
    loadComponent: () => import('./pages/forgot-password/forgot-password.page').then( m => m.ForgotPasswordPage)
  },
  ...([401, 403, 404, 500] as const).map(codigo => ({
    path: `erro/${codigo}`,
    title: `${codigo} · ${ESTADOS_ERRO[codigo].titulo}`,
    data: { codigo } satisfies { codigo: CodigoErro },
    loadComponent: () => import('./pages/erro/erro.page').then(m => m.ErroPage),
  })),
  {
    path: '**',
    title: `404 · ${ESTADOS_ERRO[404].titulo}`,
    data: { codigo: 404 } satisfies { codigo: CodigoErro },
    loadComponent: () => import('./pages/erro/erro.page').then(m => m.ErroPage),
  },
];
