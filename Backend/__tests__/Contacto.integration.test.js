import { beforeAll, beforeEach, describe, expect, jest, test } from '@jest/globals';
import request from 'supertest';

// 1. Simulamos el modelo de mensajes de contacto
const mockSort = jest.fn();
const mockMensajeContacto = {
    create: jest.fn(),
    find: jest.fn(() => ({ sort: mockSort })),
    findByIdAndUpdate: jest.fn(),
};
jest.unstable_mockModule('../src/models/modelMensajeContacto.js', () => ({
    default: mockMensajeContacto,
}));

// 2. Simulamos nodemailer para no enviar correos de verdad
const mockSendMail = jest.fn();
jest.unstable_mockModule('nodemailer', () => ({
    default: { createTransport: jest.fn(() => ({ sendMail: mockSendMail })) },
}));

// 3. Importamos dinámicamente el modelo, el servidor y el generador de tokens REAL
const { default: MensajeContacto } = await import('../src/models/modelMensajeContacto.js');
const { default: servidor } = await import('../src/server.js');
const { generarToken } = await import('../src/token/generate.js');

jest.spyOn(console, 'error').mockImplementation(() => {});

describe('PRUEBA DE INTEGRACION: Rutas /contacto (estilo Postman)', () => {
    let tokenAdmin;
    let tokenUser;

    beforeAll(async () => {
        tokenAdmin = await generarToken({ id: 'u1', rol: 'admin' });
        tokenUser = await generarToken({ id: 'u2', rol: 'user' });
    });

    beforeEach(() => {
        jest.clearAllMocks();
    });

    // Prueba 1: enviar mensaje (ruta pública, sin token)
    test('POST /contacto debe guardar el mensaje y responder 201', async () => {
        // ARRANGE
        MensajeContacto.create.mockResolvedValue({ _id: 'c1' });
        mockSendMail.mockResolvedValue({});
        // ACT
        const respuesta = await request(servidor)
            .post('/contacto')
            .send({ nombre: 'Juan', correo: 'juan@mail.com', asunto: 'Precio', mensaje: 'Hola' });
        // ASSERT
        expect(respuesta.statusCode).toBe(201);
        expect(respuesta.body.resultado).toBe('bien');
        expect(mockSendMail).toHaveBeenCalledTimes(1);
    });

    // Prueba 2: enviar mensaje incompleto
    test('POST /contacto sin todos los campos debe responder 400', async () => {
        // ACT
        const respuesta = await request(servidor)
            .post('/contacto')
            .send({ nombre: 'Juan', correo: 'juan@mail.com' });
        // ASSERT
        expect(respuesta.statusCode).toBe(400);
        expect(MensajeContacto.create).not.toHaveBeenCalled();
    });

    // Prueba 3: ver mensajes sin token
    test('GET /contacto sin token debe responder 401', async () => {
        // ACT
        const respuesta = await request(servidor).get('/contacto');
        // ASSERT
        expect(respuesta.statusCode).toBe(401);
    });

    // Prueba 4: ver mensajes como user
    test('GET /contacto como user debe responder 403', async () => {
        // ACT
        const respuesta = await request(servidor)
            .get('/contacto')
            .set('Authorization', `Bearer ${tokenUser}`);
        // ASSERT
        expect(respuesta.statusCode).toBe(403);
        expect(MensajeContacto.find).not.toHaveBeenCalled();
    });

    // Prueba 5: ver mensajes como admin
    test('GET /contacto como admin debe devolver los mensajes', async () => {
        // ARRANGE
        const mensajes = [{ _id: 'c1', nombre: 'Juan', asunto: 'Precio', estado: 'pendiente' }];
        mockSort.mockResolvedValue(mensajes);
        // ACT
        const respuesta = await request(servidor)
            .get('/contacto')
            .set('Authorization', `Bearer ${tokenAdmin}`);
        // ASSERT
        expect(respuesta.statusCode).toBe(200);
        expect(respuesta.body.datos).toEqual(mensajes);
    });

    // Prueba 6: responder mensaje como admin
    test('PUT /contacto/:id/responder como admin debe guardar la respuesta', async () => {
        // ARRANGE
        MensajeContacto.findByIdAndUpdate.mockResolvedValue({
            _id: 'c1', nombre: 'Juan', correo: 'juan@mail.com', asunto: 'Precio', mensaje: 'Hola',
        });
        mockSendMail.mockResolvedValue({});
        // ACT
        const respuesta = await request(servidor)
            .put('/contacto/c1/responder')
            .set('Authorization', `Bearer ${tokenAdmin}`)
            .send({ respuesta: 'Te esperamos en la tienda' });
        // ASSERT
        expect(respuesta.statusCode).toBe(200);
        expect(respuesta.body.mensaje).toBe('Respuesta guardada y correo enviado al remitente');
        expect(mockSendMail.mock.calls[0][0].subject).toBe('Re: Precio');
    });

    // Prueba 7: responder mensaje como user
    test('PUT /contacto/:id/responder como user debe responder 403', async () => {
        // ACT
        const respuesta = await request(servidor)
            .put('/contacto/c1/responder')
            .set('Authorization', `Bearer ${tokenUser}`)
            .send({ respuesta: 'Hola' });
        // ASSERT
        expect(respuesta.statusCode).toBe(403);
        expect(MensajeContacto.findByIdAndUpdate).not.toHaveBeenCalled();
    });

    // Prueba 8: responder mensaje que no existe
    test('PUT /contacto/:id/responder de un mensaje inexistente debe responder 404', async () => {
        // ARRANGE
        MensajeContacto.findByIdAndUpdate.mockResolvedValue(null);
        // ACT
        const respuesta = await request(servidor)
            .put('/contacto/noexiste/responder')
            .set('Authorization', `Bearer ${tokenAdmin}`)
            .send({ respuesta: 'Hola' });
        // ASSERT
        expect(respuesta.statusCode).toBe(404);
    });
});
