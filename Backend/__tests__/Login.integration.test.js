import { beforeAll, beforeEach, describe, expect, jest, test } from '@jest/globals';
import request from 'supertest';
import bcrypt from 'bcryptjs';

// 1. Simulamos el modelo de usuarios (el login solo usa findOne)
const mockModelUsuario = jest.fn();
mockModelUsuario.findOne = jest.fn();
mockModelUsuario.find = jest.fn();
mockModelUsuario.findById = jest.fn();
mockModelUsuario.findByIdAndDelete = jest.fn();

jest.unstable_mockModule('../src/models/modelUsuario.js', () => ({
    default: mockModelUsuario,
}));

// 2. Importamos dinámicamente el modelo, el servidor y el validador de tokens REAL
const { default: modelUsuario } = await import('../src/models/modelUsuario.js');
const { default: servidor } = await import('../src/server.js');
const { validarToken } = await import('../src/token/generate.js');

jest.spyOn(console, 'error').mockImplementation(() => {});

describe('PRUEBA DE INTEGRACION: Ruta /login (estilo Postman)', () => {
    let usuarioGuardado;

    beforeAll(async () => {
        usuarioGuardado = {
            _id: 'u1',
            nombre: 'Juan',
            correo: 'juan@mail.com',
            rol: 'user',
            password: await bcrypt.hash('Clave123*', 10),
        };
    });

    beforeEach(() => {
        jest.clearAllMocks();
    });

    // Prueba 1: login correcto
    test('POST /login con credenciales correctas debe devolver un token', async () => {
        // ARRANGE
        modelUsuario.findOne.mockResolvedValue(usuarioGuardado);
        // ACT
        const respuesta = await request(servidor)
            .post('/login')
            .send({ correo: 'JUAN@mail.com', password: 'Clave123*' });
        // ASSERT
        expect(respuesta.statusCode).toBe(200);
        expect(respuesta.body.resultado).toBe('bien');
        expect(respuesta.body.mensaje).toBe('Acceso permitido');
        const payload = await validarToken(respuesta.body.datos);
        expect(payload.rol).toBe('user');
    });

    // Prueba 2: el token del login sirve para entrar a una ruta protegida
    test('el token del login debe permitir entrar a una ruta protegida', async () => {
        // ARRANGE
        modelUsuario.findOne.mockResolvedValue(usuarioGuardado);
        const login = await request(servidor)
            .post('/login')
            .send({ correo: 'juan@mail.com', password: 'Clave123*' });
        modelUsuario.findById.mockResolvedValue({
            ...usuarioGuardado,
            toObject() {
                const { password, toObject, ...publico } = this;
                return publico;
            },
        });
        // ACT
        const perfil = await request(servidor)
            .get('/usuarios/perfil')
            .set('Authorization', `Bearer ${login.body.datos}`);
        // ASSERT
        expect(perfil.statusCode).toBe(200);
        expect(modelUsuario.findById).toHaveBeenCalledWith('u1');
        expect(perfil.body.datos.password).toBeUndefined();
    });

    // Prueba 3: contraseña incorrecta
    test('POST /login con contraseña incorrecta debe responder 401', async () => {
        // ARRANGE
        modelUsuario.findOne.mockResolvedValue(usuarioGuardado);
        // ACT
        const respuesta = await request(servidor)
            .post('/login')
            .send({ correo: 'juan@mail.com', password: 'Otra123*' });
        // ASSERT
        expect(respuesta.statusCode).toBe(401);
        expect(respuesta.body).toEqual({ resultado: 'mal', mensaje: 'Credenciales inválidas' });
    });

    // Prueba 4: correo no registrado
    test('POST /login con correo no registrado debe responder 401', async () => {
        // ARRANGE
        modelUsuario.findOne.mockResolvedValue(null);
        // ACT
        const respuesta = await request(servidor)
            .post('/login')
            .send({ correo: 'nadie@mail.com', password: 'Clave123*' });
        // ASSERT
        expect(respuesta.statusCode).toBe(401);
    });

    // Prueba 5: sin datos
    test('POST /login sin datos debe responder 401', async () => {
        // ACT
        const respuesta = await request(servidor).post('/login').send({});
        // ASSERT
        expect(respuesta.statusCode).toBe(401);
        expect(modelUsuario.findOne).not.toHaveBeenCalled();
    });

    // Prueba 6: error de BD
    test('POST /login debe responder 500 si falla la BD', async () => {
        // ARRANGE
        modelUsuario.findOne.mockRejectedValue(new Error('Mongo caido'));
        // ACT
        const respuesta = await request(servidor)
            .post('/login')
            .send({ correo: 'juan@mail.com', password: 'Clave123*' });
        // ASSERT
        expect(respuesta.statusCode).toBe(500);
        expect(respuesta.body.mensaje).toBe('Error en el servidor');
    });

    // Prueba 7: la raíz del servidor responde 404
    test('GET / debe responder 404 "Not Found"', async () => {
        // ACT
        const respuesta = await request(servidor).get('/');
        // ASSERT
        expect(respuesta.statusCode).toBe(404);
        expect(respuesta.text).toBe('Not Found');
    });
});
