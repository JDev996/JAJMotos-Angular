import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LoginResponse, LoginService } from './login-service';
import { Credential } from '../interfaces/credential';

describe('LoginService', () => {
  let service: LoginService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(LoginService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  // PRUEBA 1: Creación
  it('debería crearse el servicio', () => {
    expect(service).toBeTruthy();
  });

  // PRUEBA 2: Iniciar sesión (POST)
  it('debería enviar las credenciales por POST y devolver el token', () => {
    const mockCredenciales: Credential = { correo: 'profe@jajmotos.com', password: 'Clave123*' };
    const mockRespuesta: LoginResponse = { resultado: 'bien', datos: 'token-de-prueba' };
    let resultado: LoginResponse | undefined;

    service.login(mockCredenciales).subscribe((resp) => {
      resultado = resp;
    });
    const req = httpMock.expectOne('http://localhost:8080/login');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(mockCredenciales);
    req.flush(mockRespuesta);

    expect(resultado).toEqual(mockRespuesta);
  });
});
