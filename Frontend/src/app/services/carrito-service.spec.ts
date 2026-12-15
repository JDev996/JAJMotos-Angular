import { TestBed } from '@angular/core/testing';
import { CarritoService } from './carrito-service';

describe('CarritoService', () => {
  let carrito: CarritoService;
  const casco = { id: 'a1', nombre: 'Casco', precio: 300_000, imagen: 'casco.jpg' };
  const llanta = { id: 'r1', nombre: 'Llanta', precio: 150_000, imagen: 'llanta.jpg' };
  const crearToken = (datos: object) => {
    const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = btoa(JSON.stringify(datos));
    return `${header}.${payload}.firma-falsa`;
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    carrito = TestBed.inject(CarritoService);
  });

  // PRUEBA 1: Agregar y sumar
  it('agrega productos y suma el total', () => {
    carrito.agregar(casco);
    carrito.agregar(llanta);
    carrito.agregar(llanta);
    expect(carrito.cantidadTotal()).toBe(3);
    expect(carrito.total()).toBe(600_000);
    expect(carrito.items().length).toBe(2);
  });

  // PRUEBA 2: Cambiar cantidades
  it('incrementa, decrementa y elimina al llegar a cero', () => {
    carrito.agregar(casco);
    carrito.incrementar('a1');
    expect(carrito.items()[0].cantidad).toBe(2);
    carrito.decrementar('a1');
    carrito.decrementar('a1');
    expect(carrito.items().length).toBe(0);
  });

  // PRUEBA 3: Cantidad máxima
  it('no pasa de la cantidad máxima', () => {
    carrito.agregar(casco);
    carrito.cambiarCantidad('a1', 50);
    expect(carrito.items()[0].cantidad).toBe(carrito.cantidadMaxima);
  });

  // PRUEBA 4: Guardar en localStorage
  it('guarda el carrito en localStorage', () => {
    carrito.agregar(casco);
    const guardado = JSON.parse(localStorage.getItem('jajmotos:carrito') ?? '[]');
    expect(guardado[0].id).toBe('a1');
  });

  // PRUEBA 5: Eliminar y vaciar
  it('elimina un producto y vacía el carrito', () => {
    carrito.agregar(casco);
    carrito.agregar(llanta);
    expect(carrito.estaEnCarrito('a1')).toBe(true);
    carrito.eliminar('a1');
    expect(carrito.estaEnCarrito('a1')).toBe(false);
    carrito.vaciar();
    expect(carrito.items().length).toBe(0);
  });

  // PRUEBA 6: Carrito por usuario
  it('carga el carrito del usuario que inicia sesión', () => {
    carrito.agregar(casco);
    localStorage.setItem('token', crearToken({ correo: 'ana@correo.com' }));
    localStorage.setItem(
      'jajmotos:carrito:ana@correo.com',
      JSON.stringify([{ ...llanta, cantidad: 2 }, { id: 'malo' }]),
    );

    carrito.sincronizarUsuario();

    expect(carrito.items().length).toBe(1);
    expect(carrito.items()[0].id).toBe('r1');
    expect(carrito.total()).toBe(300_000);
  });

  // PRUEBA 7: Datos dañados
  it('empieza vacío si los datos guardados están dañados', () => {
    localStorage.setItem('token', crearToken({ correo: 'luis@correo.com' }));
    localStorage.setItem('jajmotos:carrito:luis@correo.com', '{dañado');

    carrito.sincronizarUsuario();

    expect(carrito.items().length).toBe(0);
  });

  // PRUEBA 8: Token dañado y cantidades inválidas
  it('usa el carrito general si el token está dañado e ignora cantidades inválidas', () => {
    carrito.agregar(casco, 3);
    localStorage.setItem('token', 'token-dañado');

    carrito.sincronizarUsuario();
    carrito.cambiarCantidad('a1', Number.NaN);
    carrito.incrementar('no-existe');
    carrito.decrementar('no-existe');

    expect(carrito.items()[0].cantidad).toBe(3);
    expect(carrito.cantidadTotal()).toBe(3);
  });
});
