// utils.js - Funciones de utilidad para validaciones y limpieza
const { cloudinary } = require('./cloudinary');

/**
 * Valida el formato de un email
 * @param {string} email - Email a validar
 * @returns {boolean} - true si el formato es válido
 */
function validarEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}

/**
 * Valida la longitud mínima de la contraseña
 * @param {string} password - Contraseña a validar
 * @returns {boolean} - true si cumple con la longitud mínima
 */
function validarPassword(password) {
    return password && password.length >= 8;
}

/**
 * Verifica si un email ya está registrado en la base de datos
 * @param {string} email - Email a verificar
 * @param {object} db - Conexión a la base de datos
 * @param {number|null} excludeId - ID de usuario a excluir (para actualizaciones)
 * @returns {Promise<boolean>} - true si el email está disponible
 */
function verificarEmailUnico(email, db, excludeId = null) {
    return new Promise((resolve, reject) => {
        let sql = 'SELECT id FROM usuarios WHERE correo_electronico = ?';
        const params = [email];

        if (excludeId) {
            sql += ' AND id != ?';
            params.push(excludeId);
        }

        db.query(sql, params, (err, results) => {
            if (err) {
                reject(err);
            } else {
                resolve(results.length === 0);
            }
        });
    });
}

/**
 * Elimina una imagen de Cloudinary usando su URL
 * @param {string} imageUrl - URL de la imagen en Cloudinary
 * @returns {Promise<object>} - Resultado de la eliminación
 */
async function eliminarImagenCloudinary(imageUrl) {
    try {
        if (!imageUrl || !imageUrl.includes('cloudinary.com')) {
            return { success: false, message: 'URL no válida de Cloudinary' };
        }

        // Extraer el public_id de la URL
        // Ejemplo: https://res.cloudinary.com/dxaooh0kz/image/upload/v1234567890/avatars/abc123.jpg
        const urlParts = imageUrl.split('/');
        const uploadIndex = urlParts.indexOf('upload');

        if (uploadIndex === -1) {
            return { success: false, message: 'Formato de URL no reconocido' };
        }

        // Obtener la parte después de 'upload/vXXXXXXXXXX/'
        const pathParts = urlParts.slice(uploadIndex + 2); // Saltar 'upload' y la versión
        const publicIdWithExtension = pathParts.join('/');

        // Remover la extensión del archivo
        const publicId = publicIdWithExtension.replace(/\.[^/.]+$/, '');

        console.log('Eliminando imagen de Cloudinary:', publicId);

        const result = await cloudinary.uploader.destroy(publicId);

        if (result.result === 'ok') {
            return { success: true, message: 'Imagen eliminada correctamente' };
        } else {
            return { success: false, message: 'No se pudo eliminar la imagen', result };
        }
    } catch (error) {
        console.error('Error al eliminar imagen de Cloudinary:', error);
        return { success: false, message: error.message };
    }
}

module.exports = {
    validarEmail,
    validarPassword,
    verificarEmailUnico,
    eliminarImagenCloudinary
};
