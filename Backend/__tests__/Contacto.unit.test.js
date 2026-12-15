import { beforeEach, describe, expect, jest, test } from '@jest/globals';

// 1. Simulamos el modelo de mensajes de contacto
const mockSort = jest.fn();
const mockMensajeContacto = {
    create: jest.fn(),
    find: jest.fn(() => ({ sort: mockSort })), // find().sort(...)
    findByIdAndUpdate: jest.fn(),
};
jest.unstable_mockModule('../src/models/modelMensajeContacto.js', () => ({
    default: mockMensajeContacto,
}));

// 2. Simulamos nodemailer: el transporter se crea al importar el controlador
const mockSendMail = jest.fn();
jest.unstable_mockModule('nodemailer', () => ({
    default: { createTransport: jest.fn(() => ({ sendMail: mockSendMail })) },
}));

// 3. Importamos dinámicamente (después de los mocks)
const { default: MensajeContacto } = await import('../src/models/modelMensajeContacto.js');
const { default: controllerContacto } = await import('../src/controllers/controllerContacto.js');

// Respuesta falsa con status encadenable
const crearRes = () => {
    const res = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    return res;
};

// El controlador hace console.error cuando algo falla: lo silenciamos
jest.spyOn(console, 'error').mockImplementation(() => {});

const datosContacto = {
    nombre: '  Juan  ',
    correo: ' juan@mail.com ',
    asunto: ' Precio MT-09 ',
    mensaje: ' ¿Tienen financiación? ',
};

describe('PRUEBA UNITARIA: controllerContacto (JAJ Motos)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    // ---------------- crearMensaje ----------------
    describe('crearMensaje', () => {
        test('debe responder 400 si falta algún campo', async () => {
            // ARRANGE
            const res = crearRes();
            // ACT
            await controllerContacto.crearMensaje({ body: { ...datosContacto, asunto: '   ' } }, res);
            // ASSERT
            expect(MensajeContacto.create).not.toHaveBeenCalled();
            expect(res.status).toHaveBeenCalledWith(400);
            expect(res.json).toHaveBeenCalledWith({
                resultado: 'mal',
                mensaje: 'Todos los campos son obligatorios',
                datos: null,
            });
        });

        test('debe guardar el mensaje sin espacios, enviar confirmación y responder 201', async () => {
            // ARRANGE
            MensajeContacto.create.mockResolvedValue({ _id: 'c1' });
            mockSendMail.mockResolvedValue({});
            const res = crearRes();
            // ACT
            await controllerContacto.crearMensaje({ body: datosContacto }, res);
            // ASSERT
            expect(MensajeContacto.create).toHaveBeenCalledWith({
                nombre: 'Juan',
                correo: 'juan@mail.com',
                asunto: 'Precio MT-09',
                mensaje: '¿Tienen financiación?',
            });
            const correo = mockSendMail.mock.calls[0][0];
            expect(correo.to).toBe('juan@mail.com');
            expect(correo.subject).toBe('Confirmación de recepción - JAJ Motos');
            expect(correo.html).toContain('Hola Juan,');
            expect(correo.html).toContain('Precio MT-09');
            expect(res.status).toHaveBeenCalledWith(201);
            expect(res.json.mock.calls[0][0].resultado).toBe('bien');
        });

        test('debe escapar el HTML del nombre en el correo', async () => {
            // ARRANGE
            MensajeContacto.create.mockResolvedValue({ _id: 'c1' });
            mockSendMail.mockResolvedValue({});
            const res = crearRes();
            // ACT
            await controllerContacto.crearMensaje({ body: { ...datosContacto, nombre: '<b>Juan</b>' } }, res);
            // ASSERT
            const html = mockSendMail.mock.calls[0][0].html;
            expect(html).toContain('&lt;b&gt;Juan&lt;/b&gt;');
            expect(html).not.toContain('<b>Juan</b>');
        });

        test('debe responder 202 si se guarda pero falla el correo', async () => {
            // ARRANGE
            MensajeContacto.create.mockResolvedValue({ _id: 'c1' });
            mockSendMail.mockRejectedValue(new Error('SMTP caido'));
            const res = crearRes();
            // ACT
            await controllerContacto.crearMensaje({ body: datosContacto }, res);
            // ASSERT
            expect(res.status).toHaveBeenCalledWith(202);
            expect(res.json.mock.calls[0][0].mensaje).toContain('no pudimos enviar el correo de confirmación');
        });

        test('debe responder 400 si Mongoose rechaza los datos (ValidationError)', async () => {
            // ARRANGE
            const errorValidacion = new Error('correo invalido');
            errorValidacion.name = 'ValidationError';
            MensajeContacto.create.mockRejectedValue(errorValidacion);
            const res = crearRes();
            // ACT
            await controllerContacto.crearMensaje({ body: { ...datosContacto, correo: 'no-es-correo' } }, res);
            // ASSERT
            expect(mockSendMail).not.toHaveBeenCalled();
            expect(res.status).toHaveBeenCalledWith(400);
            expect(res.json.mock.calls[0][0].mensaje).toBe('Los datos del mensaje no son válidos');
        });

        test('debe responder 500 si falla la BD', async () => {
            // ARRANGE
            MensajeContacto.create.mockRejectedValue(new Error('Mongo caido'));
            const res = crearRes();
            // ACT
            await controllerContacto.crearMensaje({ body: datosContacto }, res);
            // ASSERT
            expect(res.status).toHaveBeenCalledWith(500);
            expect(res.json.mock.calls[0][0].mensaje).toBe('No fue posible enviar el mensaje');
        });
    });

    // ---------------- obtenerMensajes ----------------
    describe('obtenerMensajes', () => {
        test('debe devolver los mensajes del más reciente al más antiguo', async () => {
            // ARRANGE
            const mensajes = [{ _id: '2', asunto: 'Nuevo' }, { _id: '1', asunto: 'Viejo' }];
            mockSort.mockResolvedValue(mensajes);
            const res = crearRes();
            // ACT
            await controllerContacto.obtenerMensajes({}, res);
            // ASSERT
            expect(MensajeContacto.find).toHaveBeenCalledTimes(1);
            expect(mockSort).toHaveBeenCalledWith({ fecha: -1 });
            expect(res.json).toHaveBeenCalledWith({
                resultado: 'bien',
                mensaje: 'Mensajes consultados',
                datos: mensajes,
            });
        });

        test('debe responder 500 si falla la BD', async () => {
            // ARRANGE
            mockSort.mockRejectedValue(new Error('Mongo caido'));
            const res = crearRes();
            // ACT
            await controllerContacto.obtenerMensajes({}, res);
            // ASSERT
            expect(res.status).toHaveBeenCalledWith(500);
            expect(res.json.mock.calls[0][0].mensaje).toBe('No fue posible consultar los mensajes');
        });
    });

    // ---------------- responderMensaje ----------------
    describe('responderMensaje', () => {
        const mensajeGuardado = {
            _id: 'c1',
            nombre: 'Juan',
            correo: 'juan@mail.com',
            asunto: 'Precio MT-09',
            mensaje: '¿Tienen financiación?',
        };

        test('debe responder 400 si la respuesta está vacía', async () => {
            // ARRANGE
            const res = crearRes();
            // ACT
            await controllerContacto.responderMensaje({ params: { id: 'c1' }, body: { respuesta: '   ' } }, res);
            // ASSERT
            expect(MensajeContacto.findByIdAndUpdate).not.toHaveBeenCalled();
            expect(res.status).toHaveBeenCalledWith(400);
            expect(res.json.mock.calls[0][0].mensaje).toBe('La respuesta es obligatoria');
        });

        test('debe guardar la respuesta, marcar "respondido" y enviar el correo con "Re:"', async () => {
            // ARRANGE
            MensajeContacto.findByIdAndUpdate.mockResolvedValue(mensajeGuardado);
            mockSendMail.mockResolvedValue({});
            const res = crearRes();
            // ACT
            await controllerContacto.responderMensaje(
                { params: { id: 'c1' }, body: { respuesta: ' Sí, a 36 meses.\nTe esperamos. ' } },
                res
            );
            // ASSERT
            expect(MensajeContacto.findByIdAndUpdate).toHaveBeenCalledWith(
                'c1',
                { respuesta: 'Sí, a 36 meses.\nTe esperamos.', estado: 'respondido' },
                { new: true, runValidators: true }
            );
            const correo = mockSendMail.mock.calls[0][0];
            expect(correo.to).toBe('juan@mail.com');
            expect(correo.subject).toBe('Re: Precio MT-09');
            expect(correo.html).toContain('Sí, a 36 meses.<br>Te esperamos.'); // saltos de línea → <br>
            expect(res.json).toHaveBeenCalledWith({
                resultado: 'bien',
                mensaje: 'Respuesta guardada y correo enviado al remitente',
            });
        });

        test('no debe repetir "Re:" si el asunto ya lo tiene', async () => {
            // ARRANGE
            MensajeContacto.findByIdAndUpdate.mockResolvedValue({ ...mensajeGuardado, asunto: 'RE: Precio MT-09' });
            mockSendMail.mockResolvedValue({});
            const res = crearRes();
            // ACT
            await controllerContacto.responderMensaje({ params: { id: 'c1' }, body: { respuesta: 'Sí' } }, res);
            // ASSERT
            expect(mockSendMail.mock.calls[0][0].subject).toBe('RE: Precio MT-09');
        });

        test('debe avisar si se guardó pero no se pudo enviar el correo', async () => {
            // ARRANGE
            MensajeContacto.findByIdAndUpdate.mockResolvedValue(mensajeGuardado);
            mockSendMail.mockRejectedValue(new Error('SMTP caido'));
            const res = crearRes();
            // ACT
            await controllerContacto.responderMensaje({ params: { id: 'c1' }, body: { respuesta: 'Sí' } }, res);
            // ASSERT
            expect(res.status).not.toHaveBeenCalled();
            expect(res.json).toHaveBeenCalledWith({
                resultado: 'bien',
                mensaje: 'Respuesta guardada, pero no se pudo enviar el correo al remitente',
            });
        });

        test('debe responder 404 si el mensaje no existe', async () => {
            // ARRANGE
            MensajeContacto.findByIdAndUpdate.mockResolvedValue(null);
            const res = crearRes();
            // ACT
            await controllerContacto.responderMensaje({ params: { id: 'nada' }, body: { respuesta: 'Sí' } }, res);
            // ASSERT
            expect(mockSendMail).not.toHaveBeenCalled();
            expect(res.status).toHaveBeenCalledWith(404);
        });

        test('debe responder 400 si el id no es válido (CastError)', async () => {
            // ARRANGE
            const errorId = new Error('Cast to ObjectId failed');
            errorId.name = 'CastError';
            MensajeContacto.findByIdAndUpdate.mockRejectedValue(errorId);
            const res = crearRes();
            // ACT
            await controllerContacto.responderMensaje({ params: { id: 'abc' }, body: { respuesta: 'Sí' } }, res);
            // ASSERT
            expect(res.status).toHaveBeenCalledWith(400);
            expect(res.json.mock.calls[0][0].mensaje).toBe('El identificador del mensaje no es válido');
        });

        test('debe responder 500 si falla la BD', async () => {
            // ARRANGE
            MensajeContacto.findByIdAndUpdate.mockRejectedValue(new Error('Mongo caido'));
            const res = crearRes();
            // ACT
            await controllerContacto.responderMensaje({ params: { id: 'c1' }, body: { respuesta: 'Sí' } }, res);
            // ASSERT
            expect(res.status).toHaveBeenCalledWith(500);
            expect(res.json.mock.calls[0][0].mensaje).toBe('No fue posible responder el mensaje');
        });
    });
});
