import { beforeAll, beforeEach, describe, expect, jest, test } from '@jest/globals';
import bcrypt from 'bcryptjs';

// 1. Simulamos el modelo de usuarios (el login solo usa findOne)
const mockModelUsuario = { findOne: jest.fn() };
jest.unstable_mockModule('../src/models/modelUsuario.js', () => ({
    default: mockModelUsuario,
}));

// 2. Importamos dinámicamente (después del mock). El token se genera y valida de verdad.
const { default: modelUsuario } = await import('../src/models/modelUsuario.js');
const { default: loginController } = await import('../src/controllers/controllerLogin.js');
const { generarToken, validarToken } = await import('../src/token/generate.js');

// Respuesta falsa con status encadenable: res.status(401).json(...)
const crearRes = () => {
    const res = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    return res;
};

// El controlador hace console.error en el catch: lo silenciamos
jest.spyOn(console, 'error').mockImplementation(() => {});

describe('PRUEBA UNITARIA: controllerLogin (JAJ Motos)', () => {
    let usuarioGuardado;

    // Creamos un usuario "de la BD" con la contraseña encriptada de verdad
    beforeAll(async () => {
        usuarioGuardado = {
            _id: 'u1',
            nombre: 'Juan',
            correo: 'juan@mail.com',
            rol: 'admin',
            password: await bcrypt.hash('Clave123*', 10),
        };
    });

    beforeEach(() => {
        jest.clearAllMocks();
    });

    // ---------------- login ----------------
    describe('login', () => {
        test('debe responder 401 si el correo o la contraseña no son texto', async () => {
            // ARRANGE
            const res = crearRes();
            // ACT
            await loginController.login({ body: { correo: 'juan@mail.com' } }, res);
            // ASSERT
            expect(modelUsuario.findOne).not.toHaveBeenCalled();
            expect(res.status).toHaveBeenCalledWith(401);
            expect(res.json).toHaveBeenCalledWith({
                resultado: 'mal',
                mensaje: 'Credenciales inválidas',
            });
        });

        test('debe buscar el correo sin espacios y en minúsculas', async () => {
            // ARRANGE
            modelUsuario.findOne.mockResolvedValue(null);
            const res = crearRes();
            // ACT
            await loginController.login({ body: { correo: '  JUAN@Mail.com ', password: 'x' } }, res);
            // ASSERT
            expect(modelUsuario.findOne).toHaveBeenCalledWith({ correo: 'juan@mail.com' });
        });

        test('debe responder 401 si el usuario no existe', async () => {
            // ARRANGE
            modelUsuario.findOne.mockResolvedValue(null);
            const res = crearRes();
            // ACT
            await loginController.login({ body: { correo: 'nadie@mail.com', password: 'Clave123*' } }, res);
            // ASSERT
            expect(res.status).toHaveBeenCalledWith(401);
            expect(res.json.mock.calls[0][0].mensaje).toBe('Credenciales inválidas');
        });

        test('debe responder 401 si la contraseña es incorrecta', async () => {
            // ARRANGE
            modelUsuario.findOne.mockResolvedValue(usuarioGuardado);
            const res = crearRes();
            // ACT
            await loginController.login({ body: { correo: 'juan@mail.com', password: 'Incorrecta1*' } }, res);
            // ASSERT
            expect(res.status).toHaveBeenCalledWith(401);
            expect(res.json.mock.calls[0][0].resultado).toBe('mal');
        });

        test('debe responder "Acceso permitido" con un token válido', async () => {
            // ARRANGE
            modelUsuario.findOne.mockResolvedValue(usuarioGuardado);
            const res = crearRes();
            // ACT
            await loginController.login({ body: { correo: 'juan@mail.com', password: 'Clave123*' } }, res);
            // ASSERT
            const respuesta = res.json.mock.calls[0][0];
            expect(res.status).not.toHaveBeenCalled();
            expect(respuesta.resultado).toBe('bien');
            expect(respuesta.mensaje).toBe('Acceso permitido');
            // El token trae los datos del usuario (sin la contraseña)
            const payload = await validarToken(respuesta.datos);
            expect(payload).toMatchObject({ id: 'u1', nombre: 'Juan', correo: 'juan@mail.com', rol: 'admin' });
            expect(payload.password).toBeUndefined();
        });

        test('debe responder 500 si falla la BD', async () => {
            // ARRANGE
            modelUsuario.findOne.mockRejectedValue(new Error('Mongo caido'));
            const res = crearRes();
            // ACT
            await loginController.login({ body: { correo: 'juan@mail.com', password: 'Clave123*' } }, res);
            // ASSERT
            expect(res.status).toHaveBeenCalledWith(500);
            expect(res.json).toHaveBeenCalledWith({
                resultado: 'mal',
                mensaje: 'Error en el servidor',
            });
        });
    });

    // ---------------- validarToken ----------------
    describe('validarToken', () => {
        test('debe responder "El token es válido" con un token correcto', async () => {
            // ARRANGE
            const token = await generarToken({ id: 'u1', rol: 'user' });
            const res = crearRes();
            // ACT
            await loginController.validarToken({ params: { token } }, res);
            // ASSERT
            const respuesta = res.json.mock.calls[0][0];
            expect(respuesta.mensaje).toBe('El token es válido');
            expect(respuesta.datos).toMatchObject({ id: 'u1', rol: 'user' });
        });

        test('debe responder "Token no es válido" si el token no trae id', async () => {
            // ARRANGE
            const token = await generarToken({ rol: 'user' });
            const res = crearRes();
            // ACT
            await loginController.validarToken({ params: { token } }, res);
            // ASSERT
            expect(res.json).toHaveBeenCalledWith({
                mensaje: 'Token no es válido',
                datos: null,
            });
        });

        test('debe responder con error si el token es falso', async () => {
            // ARRANGE
            const res = crearRes();
            // ACT
            await loginController.validarToken({ params: { token: 'token_falso' } }, res);
            // ASSERT
            expect(res.json).toHaveBeenCalledWith({
                mensaje: 'Durante la validación del token se presentó un error',
                datos: 'jwt malformed',
            });
        });
    });
});
