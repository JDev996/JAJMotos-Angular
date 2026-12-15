import { afterAll, beforeEach, describe, expect, jest, test } from '@jest/globals';
import request from 'supertest';

// 1. Simulamos el modelo de productos: find().select().limit().lean() y db.readyState
const mockLean = jest.fn();
const mockModelProducto = {
    db: { readyState: 1 },
    find: jest.fn(() => ({
        select: () => ({ limit: () => ({ lean: mockLean }) }),
    })),
};
jest.unstable_mockModule('../src/models/modelProducto.js', () => ({
    default: mockModelProducto,
}));

// 2. Importamos dinámicamente el servidor
const { default: servidor } = await import('../src/server.js');

// 3. Simulamos fetch SOLO para las llamadas a Groq.
//    Supertest también usa la red local, así que las demás llamadas pasan normal.
const fetchReal = globalThis.fetch;
const mockGroq = jest.fn();
const mockFetch = jest.spyOn(globalThis, 'fetch').mockImplementation((url, opciones) =>
    String(url).includes('api.groq.com') ? mockGroq(url, opciones) : fetchReal(url, opciones)
);

jest.spyOn(console, 'error').mockImplementation(() => {});

const claveOriginal = process.env.GROQ_API_KEY;

describe('PRUEBA DE INTEGRACION: Ruta /asesor (estilo Postman)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        process.env.GROQ_API_KEY = 'clave_de_prueba';
        mockLean.mockResolvedValue([
            { modelo: 'MT-09', categoria: 'naked', precio: 62000000, color: 'azul', descripcion: 'Motor de 890 cc' },
        ]);
    });

    afterAll(() => {
        process.env.GROQ_API_KEY = claveOriginal;
        mockFetch.mockRestore();
    });

    // Prueba 1: conversación correcta (ruta pública, sin token)
    test('POST /asesor debe responder 200 con la recomendación', async () => {
        // ARRANGE
        mockGroq.mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({ choices: [{ message: { content: 'Te recomiendo la MT-09.' } }] }),
        });
        // ACT
        const respuesta = await request(servidor)
            .post('/asesor')
            .send({ mensaje: 'Busco una moto deportiva', historial: [] });
        // ASSERT
        expect(respuesta.statusCode).toBe(200);
        expect(respuesta.body).toEqual({
            resultado: 'bien',
            mensaje: 'Respuesta generada',
            datos: { respuesta: 'Te recomiendo la MT-09.' },
        });
        expect(mockGroq).toHaveBeenCalledTimes(1);
    });

    // Prueba 2: mensaje vacío
    test('POST /asesor sin mensaje debe responder 400', async () => {
        // ACT
        const respuesta = await request(servidor).post('/asesor').send({});
        // ASSERT
        expect(respuesta.statusCode).toBe(400);
        expect(mockGroq).not.toHaveBeenCalled();
    });

    // Prueba 3: sin clave de Groq
    test('POST /asesor sin GROQ_API_KEY debe responder 503', async () => {
        // ARRANGE
        delete process.env.GROQ_API_KEY;
        // ACT
        const respuesta = await request(servidor).post('/asesor').send({ mensaje: 'Hola' });
        // ASSERT
        expect(respuesta.statusCode).toBe(503);
    });

    // Prueba 4: Groq saturado
    test('POST /asesor debe responder 429 si Groq está saturado', async () => {
        // ARRANGE
        mockGroq.mockResolvedValue({
            ok: false,
            status: 429,
            json: async () => ({ error: { code: 'rate_limit_exceeded' } }),
        });
        // ACT
        const respuesta = await request(servidor).post('/asesor').send({ mensaje: 'Hola' });
        // ASSERT
        expect(respuesta.statusCode).toBe(429);
        expect(respuesta.body.resultado).toBe('mal');
    });

    // Prueba 5: Groq caído
    test('POST /asesor debe responder 502 si no hay conexión con Groq', async () => {
        // ARRANGE
        mockGroq.mockRejectedValue(new Error('fetch failed'));
        // ACT
        const respuesta = await request(servidor).post('/asesor').send({ mensaje: 'Hola' });
        // ASSERT
        expect(respuesta.statusCode).toBe(502);
    });
});
