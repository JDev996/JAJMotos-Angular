import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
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
});
