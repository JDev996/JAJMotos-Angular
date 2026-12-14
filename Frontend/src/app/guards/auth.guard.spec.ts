import { TestBed } from '@angular/core/testing';
import { CanActivateFn, Router } from '@angular/router';
import { vi } from 'vitest';
import { authGuard } from './auth.guard';

describe('authGuard', () => {
  const executeGuard: CanActivateFn = (...guardParameters) =>
    TestBed.runInInjectionContext(() => authGuard(...guardParameters));

  const routerMock = { createUrlTree: vi.fn() };

  const crearToken = (datos: object) => {
    const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = btoa(JSON.stringify(datos));
    return `${header}.${payload}.firma-falsa`;
  };

  beforeEach(() => {
    localStorage.clear();
    routerMock.createUrlTree.mockClear();
    TestBed.configureTestingModule({
      providers: [{ provide: Router, useValue: routerMock }],
    });
  });

  afterEach(() => {
    localStorage.clear();
  });

  // PRUEBA 1: Creación
  it('debería crearse el guard', () => {
    expect(executeGuard).toBeTruthy();
  });

  // PRUEBA 2: Acceso con token
  it('debería permitir el acceso si existe un token válido', () => {
    localStorage.setItem('token', crearToken({ rol: 'user' }));

    const resultado = executeGuard({ data: {} } as any, {} as any);

    expect(resultado).toBe(true);
    expect(routerMock.createUrlTree).not.toHaveBeenCalled();
  });

  // PRUEBA 3: Sin token
  it('debería bloquear el acceso y redirigir al login si no hay token', () => {
    executeGuard({ data: {} } as any, {} as any);

    expect(routerMock.createUrlTree).toHaveBeenCalledWith(['/login']);
  });

  // PRUEBA 4: Usuario en ruta de administrador
  it('debería bloquear a un usuario normal en una ruta de administrador', () => {
    localStorage.setItem('token', crearToken({ rol: 'user' }));

    executeGuard({ data: { role: 'admin' } } as any, {} as any);

    expect(routerMock.createUrlTree).toHaveBeenCalledWith(['/productos']);
  });
});
