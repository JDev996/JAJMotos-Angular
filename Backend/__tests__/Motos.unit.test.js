import { beforeEach, describe, expect, jest, test } from '@jest/globals';

// 1. Simulamos Multer: uploadSingleImage ejecuta el callback sin exigir un archivo real
jest.unstable_mockModule('../src/middleware/upload.js', () => ({
    uploadSingleImage: jest.fn((req, res, callback) => callback(null)),
    uploadImage: jest.fn(),
    uploadProductImage: jest.fn(),
}));

// 2. Simulamos el modelo de Mongoose (soporta "new modelMotos()" y los métodos estáticos)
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

// 3. Simulamos fs para no borrar imágenes reales del disco
const mockExistsSync = jest.fn();
const mockUnlinkSync = jest.fn();
jest.unstable_mockModule('fs', () => ({
    default: { existsSync: mockExistsSync, unlinkSync: mockUnlinkSync },
    existsSync: mockExistsSync,
    unlinkSync: mockUnlinkSync,
}));

// 4. Importamos dinámicamente todo (después de los mocks)
const { uploadSingleImage } = await import('../src/middleware/upload.js');
const { default: modelMotos } = await import('../src/models/modelMotos.js');
const { default: controllerMotos } = await import('../src/controllers/controllerMotos.js');

// Respuesta falsa: los catch usan res.status(500).json(...), por eso status devuelve el mismo res
const crearRes = () => {
    const res = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    return res;
};

// Una moto de ejemplo con todos los campos del modelo
const datosMoto = {
    modelo: 'MT-09',
    marca: 'Yamaha',
    referencia: 'MT09-2026',
    categoria: 'Naked',
    cilindraje: 890,
    precio: 62000000,
    stock: 3,
};

describe('PRUEBA UNITARIA: controllerMotos (JAJ Motos)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    // Prueba 1: readMotos (try)
    test('readMotos debe responder "bien" con la lista de motos', async () => {
        // ARRANGE
        const motosFalsas = [
            { _id: '1', ...datosMoto, Foto: 'mt09.jpg' },
            { _id: '2', modelo: 'Duke 390', marca: 'KTM', categoria: 'Naked', precio: 28000000, Foto: 'duke.jpg' },
        ];
        modelMotos.find.mockResolvedValue(motosFalsas);
        const res = crearRes();
        // ACT
        await controllerMotos.readMotos({}, res);
        // ASSERT
        expect(modelMotos.find).toHaveBeenCalledTimes(1);
        expect(res.json).toHaveBeenCalledWith({
            resultado: 'bien',
            mensaje: 'Motos consultadas',
            datos: motosFalsas,
        });
    });

    // Prueba 2: readMotos (catch)
    test('readMotos debe responder 500 y "mal" si falla la BD', async () => {
        // ARRANGE
        modelMotos.find.mockRejectedValue(new Error('Fallo de conexion a Mongo'));
        const res = crearRes();
        // ACT
        await controllerMotos.readMotos({}, res);
        // ASSERT
        expect(res.status).toHaveBeenCalledWith(500);
        expect(res.json).toHaveBeenCalledWith({
            resultado: 'mal',
            mensaje: 'Ocurrio un error al consultar las motos',
            datos: null,
        });
    });

    // Prueba 3: readMotoId (try)
    test('readMotoId debe devolver la moto buscada', async () => {
        // ARRANGE
        const moto = { _id: 'id123', ...datosMoto };
        modelMotos.findById.mockResolvedValue(moto);
        const res = crearRes();
        // ACT
        await controllerMotos.readMotoId({ params: { id: 'id123' } }, res);
        // ASSERT
        expect(modelMotos.findById).toHaveBeenCalledWith('id123');
        expect(res.json).toHaveBeenCalledWith({
            resultado: 'bien',
            mensaje: 'Moto consultada',
            datos: moto,
        });
    });

    // Prueba 4: readMotoId no encontrada
    test('readMotoId debe responder "mal" si la moto no existe', async () => {
        // ARRANGE
        modelMotos.findById.mockResolvedValue(null);
        const res = crearRes();
        // ACT
        await controllerMotos.readMotoId({ params: { id: 'noexiste' } }, res);
        // ASSERT
        expect(res.json).toHaveBeenCalledWith({
            resultado: 'mal',
            mensaje: 'Moto no encontrada',
            datos: null,
        });
    });

    // Prueba 5: readMotoId (catch)
    test('readMotoId debe responder 500 si falla la BD', async () => {
        // ARRANGE
        modelMotos.findById.mockRejectedValue(new Error('Fallo leyendo'));
        const res = crearRes();
        // ACT
        await controllerMotos.readMotoId({ params: { id: 'id1' } }, res);
        // ASSERT
        expect(res.status).toHaveBeenCalledWith(500);
        expect(res.json).toHaveBeenCalledWith({
            resultado: 'mal',
            mensaje: 'Ocurrio un error al consultar la moto por su identificador',
            datos: null,
        });
    });

    // Prueba 6: createMoto (try)
    test('createMoto debe crear la moto y responder "bien"', async () => {
        // ARRANGE
        const motoGuardada = { _id: 'm1', ...datosMoto, Foto: 'mt09.jpg' };
        mockSave.mockResolvedValue(motoGuardada);
        const req = { body: datosMoto, file: { filename: 'mt09.jpg' } };
        const res = crearRes();
        // ACT
        await controllerMotos.createMoto(req, res);
        // ASSERT
        expect(uploadSingleImage).toHaveBeenCalledTimes(1);
        expect(modelMotos).toHaveBeenCalledWith({ ...datosMoto, Foto: 'mt09.jpg' });
        expect(mockSave).toHaveBeenCalledTimes(1);
        expect(res.json).toHaveBeenCalledWith({
            resultado: 'bien',
            mensaje: 'Moto creada',
            datos: motoGuardada,
        });
    });

    // Prueba 7: createMoto sin imagen
    test('createMoto debe responder "mal" si no llega la imagen', async () => {
        // ARRANGE
        const res = crearRes();
        // ACT
        await controllerMotos.createMoto({ body: datosMoto }, res);
        // ASSERT
        expect(mockSave).not.toHaveBeenCalled();
        expect(res.json).toHaveBeenCalledWith({
            resultado: 'mal',
            mensaje: 'La imagen es obligatoria',
            datos: null,
        });
    });

    // Prueba 8: createMoto error al subir la imagen
    test('createMoto debe responder "mal" si falla la subida de la imagen', async () => {
        // ARRANGE
        uploadSingleImage.mockImplementationOnce((req, res, callback) => {
            callback('Archivo demasiado pesado');
        });
        const res = crearRes();
        // ACT
        await controllerMotos.createMoto({ body: {}, file: { filename: 'x.jpg' } }, res);
        // ASSERT
        expect(res.json).toHaveBeenCalledWith({
            resultado: 'mal',
            mensaje: 'Ocurrio un error al cargar la imagen',
            datos: null,
        });
    });

    // Prueba 9: createMoto (catch)
    test('createMoto debe responder "mal" si ocurre un error inesperado', async () => {
        // ARRANGE
        uploadSingleImage.mockImplementationOnce(() => {
            throw new Error('fallo al procesar la peticion');
        });
        const res = crearRes();
        // ACT
        await controllerMotos.createMoto({ body: {} }, res);
        // ASSERT
        expect(res.json).toHaveBeenCalledWith({
            resultado: 'mal',
            mensaje: 'Ocurrio un error al crear la moto',
            datos: null,
        });
    });

    // Prueba 10: updateMoto sin imagen nueva
    test('updateMoto debe actualizar y conservar la foto anterior', async () => {
        // ARRANGE
        const cambios = { ...datosMoto, precio: 60000000, stock: 2 };
        const motoActualizada = { _id: 'abc', ...cambios, Foto: 'mt09.jpg' };
        modelMotos.findById.mockResolvedValue({ _id: 'abc', Foto: 'mt09.jpg' });
        modelMotos.findByIdAndUpdate.mockResolvedValue(motoActualizada);
        const res = crearRes();
        // ACT
        await controllerMotos.updateMoto({ params: { id: 'abc' }, body: cambios }, res);
        // ASSERT
        expect(modelMotos.findByIdAndUpdate).toHaveBeenCalledWith(
            'abc',
            { ...cambios, Foto: 'mt09.jpg' },
            { new: true }
        );
        expect(mockUnlinkSync).not.toHaveBeenCalled();
        expect(res.json).toHaveBeenCalledWith({
            resultado: 'bien',
            mensaje: 'Moto actualizada correctamente',
            datos: motoActualizada,
        });
    });

    // Prueba 11: updateMoto con imagen nueva
    test('updateMoto con imagen nueva debe borrar la foto anterior', async () => {
        // ARRANGE
        modelMotos.findById.mockResolvedValue({ _id: 'abc', Foto: 'vieja.jpg' });
        modelMotos.findByIdAndUpdate.mockResolvedValue({ _id: 'abc', Foto: 'nueva.jpg' });
        mockExistsSync.mockReturnValue(true);
        const req = { params: { id: 'abc' }, body: {}, file: { filename: 'nueva.jpg' } };
        const res = crearRes();
        // ACT
        await controllerMotos.updateMoto(req, res);
        // ASSERT
        expect(modelMotos.findByIdAndUpdate.mock.calls[0][1].Foto).toBe('nueva.jpg');
        expect(mockUnlinkSync).toHaveBeenCalledTimes(1);
        expect(res.json.mock.calls[0][0].resultado).toBe('bien');
    });

    // Prueba 12: updateMoto no encontrada
    test('updateMoto debe responder "mal" si no existe y borrar la imagen subida', async () => {
        // ARRANGE
        modelMotos.findById.mockResolvedValue(null);
        const req = { params: { id: 'noexiste' }, body: {}, file: { filename: 'tmp.jpg', path: 'imagenes/tmp.jpg' } };
        const res = crearRes();
        // ACT
        await controllerMotos.updateMoto(req, res);
        // ASSERT
        expect(mockUnlinkSync).toHaveBeenCalledWith('imagenes/tmp.jpg');
        expect(modelMotos.findByIdAndUpdate).not.toHaveBeenCalled();
        expect(res.json).toHaveBeenCalledWith({
            resultado: 'mal',
            mensaje: 'Moto no encontrada',
            datos: null,
        });
    });

    // Prueba 13: updateMoto (catch)
    test('updateMoto debe responder 500 si falla la BD', async () => {
        // ARRANGE
        modelMotos.findById.mockRejectedValue(new Error('Fallo actualizando'));
        const res = crearRes();
        // ACT
        await controllerMotos.updateMoto({ params: { id: 'abc' }, body: {} }, res);
        // ASSERT
        expect(res.status).toHaveBeenCalledWith(500);
        expect(res.json).toHaveBeenCalledWith({
            resultado: 'mal',
            mensaje: 'Ocurrio un error al actualizar la moto',
            datos: null,
        });
    });

    // Prueba 14: deleteMoto (try)
    test('deleteMoto debe eliminar la moto y su foto', async () => {
        // ARRANGE
        modelMotos.findByIdAndDelete.mockResolvedValue({ _id: 'd1', Foto: 'borrar.jpg' });
        mockExistsSync.mockReturnValue(true);
        const res = crearRes();
        // ACT
        await controllerMotos.deleteMoto({ params: { id: 'd1' } }, res);
        // ASSERT
        expect(modelMotos.findByIdAndDelete).toHaveBeenCalledWith('d1');
        expect(mockUnlinkSync).toHaveBeenCalledTimes(1);
        expect(res.json).toHaveBeenCalledWith({
            resultado: 'bien',
            mensaje: 'Moto eliminada correctamente',
            datos: null,
        });
    });

    // Prueba 15: deleteMoto no encontrada
    test('deleteMoto debe responder "mal" si no existe', async () => {
        // ARRANGE
        modelMotos.findByIdAndDelete.mockResolvedValue(null);
        const res = crearRes();
        // ACT
        await controllerMotos.deleteMoto({ params: { id: 'nada' } }, res);
        // ASSERT
        expect(res.json).toHaveBeenCalledWith({
            resultado: 'mal',
            mensaje: 'Moto no encontrada para eliminar',
            datos: null,
        });
    });

    // Prueba 16: deleteMoto (catch)
    test('deleteMoto debe responder 500 si falla la BD', async () => {
        // ARRANGE
        modelMotos.findByIdAndDelete.mockRejectedValue(new Error('Fallo eliminando'));
        const res = crearRes();
        // ACT
        await controllerMotos.deleteMoto({ params: { id: 'd1' } }, res);
        // ASSERT
        expect(res.status).toHaveBeenCalledWith(500);
        expect(res.json).toHaveBeenCalledWith({
            resultado: 'mal',
            mensaje: 'Ocurrio un error al eliminar la moto',
            datos: null,
        });
    });
});
