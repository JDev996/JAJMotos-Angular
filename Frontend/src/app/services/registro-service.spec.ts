import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { RegistroResponse, RegistroService } from './registro-service';
import { NuevoUsuario } from '../interfaces/nuevo-usuario';

describe('RegistroService', () => {
  let service: RegistroService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(RegistroService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  // PRUEBA 1: Creación
  it('debería crearse el servicio', () => {
    expect(service).toBeTruthy();
  });

  // PRUEBA 2: Registrar usuario (POST)
  it('debería registrar un usuario nuevo (POST)', () => {
    const nuevoUsuario: NuevoUsuario = {
      nombre: 'Ana',
      apellido: 'Gómez',
      nombreUsuario: 'anagomez',
      correo: 'ana@correo.com',
      password: 'Clave123*',
    };
    const mockRespuesta: RegistroResponse = {
      resultado: 'bien',
      mensaje: 'Usuario registrado',
      datos: { nombre: 'Ana' },
    };
    let resultado: RegistroResponse | undefined;

    service.registrar(nuevoUsuario).subscribe((resp) => {
      resultado = resp;
    });
    const req = httpMock.expectOne('http://localhost:8080/register');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.correo).toBe('ana@correo.com');
    req.flush(mockRespuesta);

    expect(resultado).toEqual(mockRespuesta);
    expect(resultado?.mensaje).toBe('Usuario registrado');
  });
});
