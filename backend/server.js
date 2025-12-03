// server.js
// Cargar variables de entorno lo antes posible
require('dotenv').config();
const express = require('express');
const bcrypt = require('bcryptjs');
const cors = require('cors');
const db = require('./db');
const { generarToken, verificarToken } = require('./middleware/auth');
const { validarEmail, validarPassword, verificarEmailUnico, eliminarImagenCloudinary } = require('./utils');


const app = express();
app.use(cors());
app.use(express.json());

// Middleware para loggear todas las peticiones
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  if (req.header('Authorization')) {
    console.log('Token presente en la petición');
  }
  next();
});

// 📍 LOGIN
app.post('/login', async (req, res) => {
  try {
    console.log('Intento de login:', req.body);
    const { correo_electronico, password } = req.body;

    if (!correo_electronico || !password) {
      return res.status(400).json({ message: 'Correo y contraseña son requeridos' });
    }

    const sql = 'SELECT * FROM usuarios WHERE correo_electronico = ?';
    db.query(sql, [correo_electronico], async (err, results) => {
      if (err) {
        console.error('Error en la consulta:', err);
        return res.status(500).json({ message: 'Error al iniciar sesión' });
      }

      if (results.length === 0) {
        return res.status(401).json({ message: 'Credenciales incorrectas' });
      }

      const user = results[0];
      const passwordValid = await bcrypt.compare(password, user.password);

      if (!passwordValid) {
        return res.status(401).json({ message: 'Credenciales incorrectas' });
      }

      // No enviar la contraseña al cliente
      delete user.password;

      // Generar token JWT
      const token = generarToken(user);

      console.log('Login exitoso para:', user);
      res.json({
        user,
        token
      });
    });
  } catch (error) {
    console.error('Error en login:', error);
    res.status(500).json({ message: 'Error en el servidor' });
  }
});

// Ruta protegida de prueba
app.get('/perfil', verificarToken, (req, res) => {
  try {
    console.log('Usuario accediendo a perfil:', req.usuario);
    res.json({
      mensaje: 'Acceso permitido al perfil',
      usuario: req.usuario
    });
  } catch (error) {
    console.error('Error en el servidor:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
});



// 📍 VERIFICAR USUARIOS (ruta de prueba)
app.get('/check-users', (req, res) => {
  const sql = 'SELECT id, nombre, correo_electronico, avatar FROM usuarios';
  db.query(sql, (err, results) => {
    if (err) {
      console.error('Error al obtener usuarios:', err);
      return res.status(500).json({ message: 'Error al obtener usuarios' });
    }
    console.log('Usuarios registrados:', results);
    res.json(results);
  });
});

// 📍 REGISTRO DE USUARIO CON IMAGEN
app.post('/register', async (req, res) => {
  try {
    console.log('Datos recibidos:', req.body);
    const { nombre, correo_electronico, password, verificar_password, avatar } = req.body;

    // Validar campos requeridos
    if (!nombre || !correo_electronico || !password || !verificar_password) {
      return res.status(400).json({ message: 'Todos los campos son obligatorios' });
    }

    // Validar formato de email
    if (!validarEmail(correo_electronico)) {
      return res.status(400).json({ message: 'Formato de email inválido' });
    }

    // Validar longitud de contraseña
    if (!validarPassword(password)) {
      return res.status(400).json({ message: 'La contraseña debe tener al menos 8 caracteres' });
    }

    // Validar que las contraseñas coincidan
    if (password !== verificar_password) {
      return res.status(400).json({ message: 'Las contraseñas no coinciden' });
    }

    // Verificar que el email no esté registrado
    const emailDisponible = await verificarEmailUnico(correo_electronico, db);
    if (!emailDisponible) {
      return res.status(409).json({ message: 'El correo electrónico ya está registrado' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const sql = 'INSERT INTO usuarios (nombre, correo_electronico, password, avatar) VALUES (?, ?, ?, ?)';
    db.query(sql, [nombre, correo_electronico, hashedPassword, avatar], (err) => {
      if (err) {
        console.error('Error al registrar usuario:', err);
        return res.status(500).json({ message: 'Error al registrar el usuario' });
      }
      res.status(201).json({
        message: 'Usuario registrado exitosamente',
        avatarUrl: avatar,
      });
    });
  } catch (error) {
    console.error('Error en el servidor:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
});


// 📍 OBTENER TODOS LOS USUARIOS (Ruta protegida con paginación y búsqueda)
app.get('/usuarios', verificarToken, (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const search = req.query.search || '';
  const offset = (page - 1) * limit;

  // Construir query base
  let countSql = 'SELECT COUNT(*) as total FROM usuarios';
  let dataSql = 'SELECT * FROM usuarios';
  const params = [];

  // Agregar búsqueda si existe
  if (search) {
    const whereClause = ' WHERE nombre LIKE ? OR correo_electronico LIKE ?';
    countSql += whereClause;
    dataSql += whereClause;
    const searchParam = `%${search}%`;
    params.push(searchParam, searchParam);
  }

  // Agregar paginación
  dataSql += ' LIMIT ? OFFSET ?';
  const dataParams = [...params, limit, offset];

  // Obtener total de registros
  db.query(countSql, params, (err, countResults) => {
    if (err) {
      console.error('Error al contar usuarios:', err);
      return res.status(500).json({ message: 'Error al obtener usuarios' });
    }

    const total = countResults[0].total;
    const totalPages = Math.ceil(total / limit);

    // Obtener datos paginados
    db.query(dataSql, dataParams, (err, results) => {
      if (err) {
        console.error('Error al obtener usuarios:', err);
        return res.status(500).json({ message: 'Error al obtener usuarios' });
      }

      // Filtrar las contraseñas antes de enviar
      const usuariosFiltrados = results.map(usuario => {
        const { password, ...usuarioSinPassword } = usuario;
        return usuarioSinPassword;
      });

      res.json({
        usuarios: usuariosFiltrados,
        pagination: {
          total,
          page,
          limit,
          totalPages
        }
      });
    });
  });
});

// 📍 OBTENER USUARIO POR ID

app.get('/usuarios/:id', (req, res) => {
  const { id } = req.params;
  db.query('SELECT * FROM usuarios WHERE id = ?', [id], (err, result) => {
    if (err) return res.status(500).json({ message: 'Error al obtener usuario' });
    if (result.length === 0) return res.status(404).json({ message: 'Usuario no encontrado' });

    const user = result[0];
    // No enviamos la contraseña
    delete user.password;
    res.json(user);
  });
});

// 📍 ACTUALIZAR USUARIO (Protegida con JWT)
app.put('/usuarios/:id', verificarToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { nombre, correo_electronico, avatar } = req.body;

    // Validar formato de email si se proporciona
    if (correo_electronico && !validarEmail(correo_electronico)) {
      return res.status(400).json({ message: 'Formato de email inválido' });
    }

    // Verificar que el email no esté en uso por otro usuario
    if (correo_electronico) {
      const emailDisponible = await verificarEmailUnico(correo_electronico, db, id);
      if (!emailDisponible) {
        return res.status(409).json({ message: 'El correo electrónico ya está en uso' });
      }
    }

    // Si se proporciona un nuevo avatar, eliminar el antiguo de Cloudinary
    if (avatar) {
      // Obtener el avatar actual del usuario
      db.query('SELECT avatar FROM usuarios WHERE id = ?', [id], async (err, results) => {
        if (err) {
          console.error('Error al obtener usuario:', err);
          return res.status(500).json({ message: 'Error al actualizar usuario' });
        }

        if (results.length > 0 && results[0].avatar) {
          const avatarAntiguo = results[0].avatar;
          // Eliminar imagen antigua de Cloudinary
          const resultadoEliminacion = await eliminarImagenCloudinary(avatarAntiguo);
          if (resultadoEliminacion.success) {
            console.log('Avatar antiguo eliminado:', avatarAntiguo);
          } else {
            console.warn('No se pudo eliminar avatar antiguo:', resultadoEliminacion.message);
          }
        }

        // Actualizar usuario con nuevo avatar
        const sql = 'UPDATE usuarios SET nombre = ?, correo_electronico = ?, avatar = ? WHERE id = ?';
        db.query(sql, [nombre, correo_electronico, avatar, id], (err) => {
          if (err) {
            console.error('Error al actualizar usuario:', err);
            return res.status(500).json({ message: 'Error al actualizar usuario' });
          }
          res.json({ message: 'Usuario actualizado correctamente' });
        });
      });
    } else {
      // Actualizar sin cambiar avatar
      const sql = 'UPDATE usuarios SET nombre = ?, correo_electronico = ? WHERE id = ?';
      db.query(sql, [nombre, correo_electronico, id], (err) => {
        if (err) {
          console.error('Error al actualizar usuario:', err);
          return res.status(500).json({ message: 'Error al actualizar usuario' });
        }
        res.json({ message: 'Usuario actualizado correctamente' });
      });
    }
  } catch (error) {
    console.error('Error en actualización:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
});

// 📍 ELIMINAR USUARIO (Protegida con JWT)
app.delete('/usuarios/:id', verificarToken, (req, res) => {
  const { id } = req.params;
  db.query('DELETE FROM usuarios WHERE id = ?', [id], (err) => {
    if (err) return res.status(500).json({ message: 'Error al eliminar usuario' });
    res.json({ message: 'Usuario eliminado correctamente' });
  });
});

// 🚀 Servidor
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Servidor corriendo en http://localhost:${PORT}`));
