import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { Productos } from './productos';
import { MotosService } from '../../services/motos-service';
import { RespuestosService } from '../../services/respuestos-service';
import { AccesoriosService } from '../../services/accesorios-service';
import { ProductosService } from '../../services/productos-service';

describe('Productos', () => {
  let component: Productos;
  let fixture: ComponentFixture<Productos>;

  const mockMotos = [
    {
      _id: 'm1',
      modelo: 'NKD 125',
      marca: 'AKT',
      referencia: 'NKD',
      categoria: 'urbana',
      cilindraje: 125,
      precio: 5490000,
      stock: 3,
      Foto: 'nkd.jpg',
    },
  ];
  const mockProductos = [
    {
      _id: 'p1',
      modelo: 'Casco LS2',
      descripcion: 'Casco integral certificado',
      color: 'Negro',
      precio: 450000,
      imagen: 'casco.jpg',
      categoria: 'accesorios',
    },
  ];

  const motosServiceMock = { getAll: vi.fn() };
  const respuestosServiceMock = { getAll: vi.fn() };
  const accesoriosServiceMock = { getAll: vi.fn() };
  const productosServiceMock = { getAll: vi.fn() };

  beforeEach(async () => {
    localStorage.clear();
    motosServiceMock.getAll.mockReturnValue(of(mockMotos));
    respuestosServiceMock.getAll.mockReturnValue(of([]));
    accesoriosServiceMock.getAll.mockReturnValue(of([]));
    productosServiceMock.getAll.mockReturnValue(of(mockProductos));

    await TestBed.configureTestingModule({
      imports: [Productos],
      providers: [
        provideRouter([]),
        { provide: MotosService, useValue: motosServiceMock },
        { provide: RespuestosService, useValue: respuestosServiceMock },
        { provide: AccesoriosService, useValue: accesoriosServiceMock },
        { provide: ProductosService, useValue: productosServiceMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Productos);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  // PRUEBA 1: Creación
  it('debería crearse el componente', () => {
    expect(component).toBeTruthy();
  });

  // PRUEBA 2: Categorías y tarjetas
  it('debería separar los productos en categorías y mostrarlos en el HTML', () => {
    fixture.detectChanges();

    expect(productosServiceMock.getAll).toHaveBeenCalledTimes(1);
    expect(motosServiceMock.getAll).toHaveBeenCalledTimes(1);
    expect(component.cargando()).toBe(false);
    expect(component.categorias().length).toBe(4);
    expect(component.categorias()[0].productos.length).toBe(1);
    expect(component.categorias()[3].productos.length).toBe(1);

    const html = fixture.nativeElement as HTMLElement;
    const tarjetas = html.querySelectorAll('.card');
    expect(tarjetas.length).toBe(2);
    expect(html.textContent).toContain('NKD 125');
    expect(html.textContent).toContain('Casco LS2');
  });

  // PRUEBA 3: Agregar al carrito
  it('debería agregar un producto al carrito al hacer clic en el botón', () => {
    fixture.detectChanges();
    const html = fixture.nativeElement as HTMLElement;

    const botonAgregar = html.querySelector('.btn-carrito') as HTMLButtonElement;
    botonAgregar.click();
    fixture.detectChanges();

    expect(component.recienAgregado()).toBe('m1');
    expect(botonAgregar.textContent).toContain('Agregado');
    const carritoGuardado = JSON.parse(localStorage.getItem('jajmotos:carrito') ?? '[]');
    expect(carritoGuardado[0].nombre).toBe('NKD 125');
  });

  // PRUEBA 4: Filtros de precio
  it('debería filtrar por precio con los campos, los rangos y el botón de quitar filtro', () => {
    fixture.detectChanges();
    const html = fixture.nativeElement as HTMLElement;
    const minInput = html.querySelector('input[aria-label="Precio mínimo"]') as HTMLInputElement;
    const maxInput = html.querySelector('input[aria-label="Precio máximo"]') as HTMLInputElement;

    minInput.value = '5000000';
    maxInput.value = '6000000';
    (html.querySelector('.filtros__ir') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(html.querySelectorAll('.card').length).toBe(1);
    expect(html.textContent).toContain('NKD 125');

    minInput.value = '';
    minInput.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
    maxInput.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
    expect(component.precioMin).toBeNull();

    (html.querySelector('.filtros__limpiar') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(maxInput.value).toBe('');
    expect(html.querySelectorAll('.card').length).toBe(2);

    const rangos = html.querySelectorAll('.filtros__grupo')[1].querySelectorAll('.filtros__opcion');
    (rangos[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(rangos[0].classList).toContain('filtros__opcion--activa');
    expect(html.querySelectorAll('.card').length).toBe(1);
    expect(html.textContent).toContain('Casco LS2');
  });

  // PRUEBA 5: Filtros de categoría y marca
  it('debería filtrar por categoría con los botones y por marca', () => {
    fixture.detectChanges();
    const html = fixture.nativeElement as HTMLElement;
    const categorias = html.querySelectorAll('.filtros__grupo')[0].querySelectorAll('.filtros__opcion');

    (categorias[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(html.querySelectorAll('section.mb-5').length).toBe(1);

    (categorias[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(html.querySelectorAll('section.mb-5').length).toBe(4);

    const motos = component.categorias()[0];
    component.marcaFiltro = 'honda';
    expect(component.productosFiltrados(motos).length).toBe(0);
    component.marcaFiltro = 'akt';
    expect(component.productosFiltrados(motos).length).toBe(1);

    component.quitarFiltroMarca();
    expect(component.marcaFiltro).toBeNull();
    expect(component.categoriaFiltro).toBeNull();
  });

  // PRUEBA 6: Mostrar más
  it('debería mostrar los productos de a 4 con el botón Mostrar más', () => {
    const repuestos = Array.from({ length: 6 }, (_, i) => ({
      _id: `r${i}`,
      marca: 'Bosch',
      referencia: `REF-${i}`,
      precio: 20000,
      stock: 5,
      Foto: '',
    }));
    respuestosServiceMock.getAll.mockReturnValue(of({ resultado: 'bien', datos: repuestos }));
    fixture.detectChanges();
    const html = fixture.nativeElement as HTMLElement;
    expect(html.querySelectorAll('.card').length).toBe(6);

    (html.querySelector('.btn-outline-light') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(html.querySelectorAll('.card').length).toBe(8);
    expect(html.textContent).toContain('REF-5');
    expect(component.categorias()[1].productos[0].imagenes[0]).toBe(component.imagenPlaceholder);
  });

  // PRUEBA 7: Servicio con error y Reintentar
  it('debería mostrar el aviso de error y recargar con el botón Reintentar', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    motosServiceMock.getAll.mockReturnValue(throwError(() => new Error('Servidor caído')));
    accesoriosServiceMock.getAll.mockReturnValue(of({ resultado: 'mal', datos: null }));
    fixture.detectChanges();
    const html = fixture.nativeElement as HTMLElement;

    expect(component.categorias()[0].error).toBe(true);
    expect(component.categorias()[2].error).toBe(true);
    expect(html.querySelectorAll('.alert').length).toBe(2);

    motosServiceMock.getAll.mockReturnValue(of(mockMotos));
    (html.querySelector('.alert button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(component.categorias()[0].error).toBe(false);
    expect(html.textContent).toContain('NKD 125');
  });

  // PRUEBA 8: Imagen rota, especificaciones y galería
  it('debería reemplazar una imagen rota, abrir especificaciones y mover la galería', () => {
    fixture.detectChanges();
    const html = fixture.nativeElement as HTMLElement;

    const imagen = html.querySelector('img.card-img-top') as HTMLImageElement;
    imagen.dispatchEvent(new Event('error'));
    expect(imagen.src).toContain(component.imagenPlaceholder);

    component.toggleEspecificaciones('m1');
    expect(component.expandidas.has('m1')).toBe(true);
    component.toggleEspecificaciones('m1');
    expect(component.expandidas.has('m1')).toBe(false);

    const galeria = { clientWidth: 300, scrollBy: vi.fn() };
    component.deslizarGaleria(galeria as any, 1);
    expect(galeria.scrollBy).toHaveBeenCalledWith({ left: 300, behavior: 'smooth' });
  });

  // PRUEBA 9: Datos de cada servicio
  it('debería convertir los datos de cada servicio en tarjetas aunque lleguen incompletos', () => {
    motosServiceMock.getAll.mockReturnValue(of([
      { marca: 'Yamaha', referencia: 'FZ', modelo: '', categoria: 'sport', cilindraje: 150, precio: 9000000, stock: 2, Foto: '/img/fz.jpg' },
    ]));
    respuestosServiceMock.getAll.mockReturnValue(of('respuesta inesperada'));
    accesoriosServiceMock.getAll.mockReturnValue(of({
      result: 'fine',
      data: [
        { _id: 'a1', nombre: 'Guantes', marca: 'Alpinestars', referencia: 'G1', descripcion: 'Cuero', precio: 120000, stock: 4, Foto: 'http://cdn.com/g.jpg' },
        { marca: 'LS2', referencia: 'Visor', precio: 50000, stock: 1, Foto: 'visor.jpg' },
      ],
    }));
    productosServiceMock.getAll.mockReturnValue(of([{ modelo: 'Aceite', precio: 30000, imagen: 'aceite.jpg' }]));
    fixture.detectChanges();

    const [motos, repuestos, accesorios, catalogo] = component.categorias();
    expect(motos.productos[0].id).toBe('Yamaha-FZ');
    expect(motos.productos[0].nombre).toBe('FZ');
    expect(motos.productos[0].imagenes[0]).toBe('/img/fz.jpg');
    expect(repuestos.error).toBe(true);
    expect(accesorios.productos[0].descripcion).toBe('Cuero');
    expect(accesorios.productos[0].imagenes[0]).toBe('http://cdn.com/g.jpg');
    expect(accesorios.productos[1].id).toBe('accesorio-LS2-Visor');
    expect(accesorios.productos[1].nombre).toBe('Visor');
    expect(accesorios.productos[1].imagenes[0]).toBe('http://localhost:8080/imagenes/visor.jpg');
    expect(catalogo.productos[0].id).toBe('producto-Aceite');
    expect(catalogo.productos[0].marca).toBe('');
    expect(catalogo.productos[0].especificaciones).toBeUndefined();
  });
});
