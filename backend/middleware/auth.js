const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(64).toString('hex'); // En producción, usa una variable de entorno segura

function generarToken(usuario) {
  return jwt.sign(
    { 
      id: usuario.id, 
      correo: usuario.correo_electronico 
    }, 
    JWT_SECRET, 
    { expiresIn: '24h' }
  );
}

function verificarToken(req, res, next) {
  const token = req.header('Authorization')?.replace('Bearer ', '');

  if (!token) {
    return res.status(401).json({ message: 'No hay token de acceso' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.usuario = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Token inválido' });
  }
}

module.exports = {
  generarToken,
  verificarToken
};