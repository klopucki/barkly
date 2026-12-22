import { Routes } from '@angular/router';
import { adminGuard, authGuard } from './features/auth/auth.guard';

export const routes: Routes = [
  {
    path: 'me/subscriptions',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/subscriptions/subscriptions').then((m) => m.Subscriptions),
  },
  {
    path: 'me/access',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/shared-access/shared-access').then((m) => m.SharedAccess),
  },
  {
    path: 'admin/users',
    canActivate: [adminGuard],
    loadComponent: () => import('./pages/admin-users/admin-users').then((m) => m.AdminUsers),
  },
  {
    path: 'me/notifications',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/notifications/notifications').then((m) => m.Notifications),
  },
  {
    path: '',
    loadComponent: () => import('./pages/home/home').then((m) => m.Home),
  },

  {
    path: 'schools',
    loadComponent: () => import('./pages/schools/schools').then((m) => m.Schools),
  },
  {
    path: 'schools/:slug',
    loadComponent: () =>
      import('./pages/school-details/school-details').then((m) => m.SchoolDetails),
  },
  {
    path: 'account',
    loadComponent: () => import('./pages/account/account').then((m) => m.Account),
  },
  {
    path: 'me/calendar',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/training-calendar/training-calendar').then((m) => m.TrainingCalendar),
  },
  {
    path: 'me',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/me/me').then((m) => m.Me),
  },
  {
    path: 'saved',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/me/me').then((m) => m.Me),
  },
  {
    path: 'school-dashboard',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/school-dashboard/school-dashboard').then((m) => m.SchoolDashboard),
  },
  {
    path: 'my-school',
    loadComponent: () => import('./pages/my-school/my-school').then((m) => m.MySchool),
  },
  {
    path: 'community',
    loadComponent: () => import('./pages/home/home').then((m) => m.Home),
  },
  { path: 'dogs', loadComponent: () => import('./pages/dogs/dogs').then((m) => m.Dogs) },
  {
    path: 'dogs/:id',
    loadComponent: () => import('./pages/dog-details/dog-details').then((m) => m.DogDetails),
  },
  {
    path: 'my-dogs',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/my-dogs/my-dogs').then((m) => m.MyDogs),
  },

  {
    path: 'trainings',
    loadComponent: () => import('./pages/trainings/trainings').then((m) => m.Trainings),
  },
  {
    path: 'trainings/:id',
    loadComponent: () =>
      import('./pages/training-details/training-details').then((m) => m.TrainingDetails),
  },

  {
    path: 'news',
    loadComponent: () => import('./pages/news/news').then((m) => m.News),
  },
  {
    path: 'news/:id',
    loadComponent: () =>
      import('./pages/article-details/article-details').then((m) => m.ArticleDetails),
  },

  {
    path: '**',
    loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFound),
  },
];
