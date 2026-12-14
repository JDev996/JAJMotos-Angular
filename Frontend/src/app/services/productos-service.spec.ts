import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ProductosService } from './productos-service';

describe('ProductosService', () => {
  let service: ProductosService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ProductosService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  // PRUEBA 1: Creación
  it('debería crearse el servicio', () => {
    expect(service).toBeTruthy();
  });

  // PRUEBA 2: Listar productos (GET)
  it('debería obtener todos los productos y extraer resp.data (GET)', () => {
    const mockRespuestaApi = {
      result: 'fine',
      message: 'Productos consultados',
      data: [
        { _id: '1', modelo: 'Yamaha FZ 2.0', categoria: 'motos' },
        { _id: '2', modelo: 'Casco LS2', categoria: 'accesorios' },
      ],
    };
    let resultado: any;

    service.getAll().subscribe((productos) => {
      resultado = productos;
    });
    const req = httpMock.expectOne('http://localhost:8080/products');
    expect(req.request.method).toBe('GET');
    req.flush(mockRespuestaApi);

    expect(resultado.length).toBe(2);
    expect(resultado).toEqual(mockRespuestaApi.data);
  });

  // PRUEBA 3: Eliminar (DELETE)
  it('debería eliminar un producto por ID (DELETE)', () => {
    const mockRespuesta = { result: 'fine', message: 'Producto eliminado', data: null };
    let resultado: any;

    service.delete('123').subscribe((resp) => {
      resultado = resp;
    });
    const req = httpMock.expectOne('http://localhost:8080/products/123');
    expect(req.request.method).toBe('DELETE');
    req.flush(mockRespuesta);

    expect(resultado).toEqual(mockRespuesta);
  });

  // PRUEBA 4: Crear (POST)
  it('debería crear un producto enviando FormData (POST)', () => {
    const formData = new FormData();
    formData.append('modelo', 'Honda CB 190R');
    formData.append('categoria', 'motos');

    service.crear(formData).subscribe();
    const req = httpMock.expectOne('http://localhost:8080/products');
    expect(req.request.method).toBe('POST');
    expect(req.request.body instanceof FormData).toBe(true);
    expect(req.request.body.get('modelo')).toBe('Honda CB 190R');
    req.flush({ result: 'fine', message: 'Producto creado' });
  });

  // PRUEBA 5: Actualizar (PUT)
  it('debería actualizar un producto por ID enviando FormData (PUT)', () => {
    const formData = new FormData();
    formData.append('precio', '12900000');

    service.actualizar('123', formData).subscribe();
    const req = httpMock.expectOne('http://localhost:8080/products/123');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.get('precio')).toBe('12900000');
    req.flush({ result: 'fine', message: 'Producto actualizado' });
  });
});
