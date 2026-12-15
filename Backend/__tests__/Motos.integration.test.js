import { beforeAll, beforeEach, describe, expect, jest, test } from '@jest/globals';
import request from 'supertest';

// 1. Simulamos el modelo de Mongoose (soporta "new modelMotos()" y métodos estáticos)
const mockSave = jest.fn();
const mockModelMotos = jest.fn().mockImplementation((datos) => ({
    ...datos,
    save: mockSave,
}));
mockModelMotos.find = jest.fn();
mockModelMotos.findById = jest.fn();
mockModelMotos.findByIdAndUpdate = jest.fn();
mockModelMotos.findByIdAndDelete = jest.fn();

jest.unstable_mockModule('../src/models/modelMotos.js', () => ({
    default: mockModelMotos,
}));

// 2. Simulamos Multer: sirve como middleware de ruta (PUT) y como función con callback (POST)
const mockUpload = jest.fn((req, res, next) => {
    req.body = req.body || {};
    req.file = { filename: 'imagen_prueba.jpg' };
    next();
});

jest.unstable_mockModule('../src/middleware/upload.js', () => ({
    uploadSingleImage: mockUpload,
    uploadImage: mockUpload,
    uploadProductImage: mockUpload,
}));

// 3. Importamos dinámicamente el modelo, el servidor y el generador de tokens REAL
const { default: modelMotos } = await import('../src/models/modelMotos.js');
const { default: servidor } = await import('../src/server.js');
const { generarToken } = await import('../src/token/generate.js');

describe('PRUEBA DE INTEGRACION: Rutas /motos (estilo Postman)', () => {
    let tokenAdmin;
    let tokenUser;

    beforeAll(async () => {
        tokenAdmin = await generarToken({ id: 'u1', rol: 'admin' });
        tokenUser = await generarToken({ id: 'u2', rol: 'user' });
    });

    beforeEach(() => {
        jest.clearAllMocks();
    });

    // Prueba 1: sin token
    test('GET /motos sin token debe responder 401', async () => {
        // ACT
        const respuesta = await request(servidor).get('/motos');
        // ASSERT
        expect(respuesta.statusCode).toBe(401);
        expect(respuesta.body.mensaje).toBe('Token no proporcionado');
        expect(modelMotos.find).not.toHaveBeenCalled();
    });

    // Prueba 2: GET /motos con token
    test('GET /motos con token debe responder 200 con la lista', async () => {
        // ARRANGE
        const motosMock = [{ _id: '1', modelo: 'MT-09', marca: 'Yamaha', categoria: 'Naked', precio: 62000000, Foto: 'mt09.jpg' }];
        modelMotos.find.mockResolvedValue(motosMock);
        // ACT
        const respuesta = await request(servidor)
            .get('/motos')
            .set('Authorization', `Bearer ${tokenUser}`);
        // ASSERT
        expect(respuesta.statusCode).toBe(200);
        expect(respuesta.body).toEqual({
            resultado: 'bien',
            mensaje: 'Motos consultadas',
            datos: motosMock,
        });
    });

    // Prueba 3: GET /motos/:id
    test('GET /motos/:id debe devolver la moto', async () => {
        // ARRANGE
        modelMotos.findById.mockResolvedValue({ _id: '555', modelo: 'Duke 390', marca: 'KTM' });
        // ACT
        const respuesta = await request(servidor)
            .get('/motos/555')
            .set('Authorization', `Bearer ${tokenUser}`);
        // ASSERT
        expect(respuesta.statusCode).toBe(200);
        expect(respuesta.body.datos.modelo).toBe('Duke 390');
    });

    // Prueba 4: GET con error de BD
    test('GET /motos debe responder 500 si falla la BD', async () => {
        // ARRANGE
        modelMotos.find.mockRejectedValue(new Error('Mongo caido'));
        // ACT
        const respuesta = await request(servidor)
            .get('/motos')
            .set('Authorization', `Bearer ${tokenUser}`);
        // ASSERT
        expect(respuesta.statusCode).toBe(500);
        expect(respuesta.body.resultado).toBe('mal');
    });

    // Prueba 5: POST como user (sin permisos)
    test('POST /motos como user debe responder 403', async () => {
        // ACT
        const respuesta = await request(servidor)
            .post('/motos')
            .set('Authorization', `Bearer ${tokenUser}`)
            .send({ modelo: 'MT-09' });
        // ASSERT
        expect(respuesta.statusCode).toBe(403);
        expect(mockSave).not.toHaveBeenCalled();
    });

    // Prueba 6: POST como admin
    test('POST /motos como admin debe crear la moto', async () => {
        // ARRANGE
        const nueva = { modelo: 'MT-09', marca: 'Yamaha', referencia: 'MT09-2026', categoria: 'Naked', cilindraje: 890, precio: 62000000, stock: 3 };
        mockSave.mockResolvedValue({ _id: 'm1', ...nueva, Foto: 'imagen_prueba.jpg' });
        // ACT
        const respuesta = await request(servidor)
            .post('/motos')
            .set('Authorization', `Bearer ${tokenAdmin}`)
            .send(nueva);
        // ASSERT
        expect(respuesta.statusCode).toBe(200);
        expect(mockUpload).toHaveBeenCalledTimes(1);
        expect(respuesta.body.resultado).toBe('bien');
        expect(respuesta.body.datos.Foto).toBe('imagen_prueba.jpg');
    });

    // Prueba 7: PUT como admin
    test('PUT /motos/:id como admin debe actualizar', async () => {
        // ARRANGE
        const actualizada = { _id: '789', modelo: 'MT-09', precio: 60000000, Foto: 'imagen_prueba.jpg' };
        modelMotos.findById.mockResolvedValue({ _id: '789', Foto: 'mt09.jpg' });
        modelMotos.findByIdAndUpdate.mockResolvedValue(actualizada);
        // ACT
        const respuesta = await request(servidor)
            .put('/motos/789')
            .set('Authorization', `Bearer ${tokenAdmin}`)
            .send({ modelo: 'MT-09', precio: 60000000 });
        // ASSERT
        expect(respuesta.statusCode).toBe(200);
        expect(respuesta.body).toEqual({
            resultado: 'bien',
            mensaje: 'Moto actualizada correctamente',
            datos: actualizada,
        });
    });

    // Prueba 8: DELETE como admin
    test('DELETE /motos/:id como admin debe responder 200', async () => {
        // ARRANGE (sin Foto para no tocar el disco)
        modelMotos.findByIdAndDelete.mockResolvedValue({ _id: '789', modelo: 'MT-09' });
        // ACT
        const respuesta = await request(servidor)
            .delete('/motos/789')
            .set('Authorization', `Bearer ${tokenAdmin}`);
        // ASSERT
        expect(respuesta.statusCode).toBe(200);
        expect(respuesta.body.mensaje).toBe('Moto eliminada correctamente');
    });

    // Prueba 9: DELETE como user
    test('DELETE /motos/:id como user debe responder 403', async () => {
        // ACT
        const respuesta = await request(servidor)
            .delete('/motos/789')
            .set('Authorization', `Bearer ${tokenUser}`);
        // ASSERT
        expect(respuesta.statusCode).toBe(403);
        expect(modelMotos.findByIdAndDelete).not.toHaveBeenCalled();
    });
});
