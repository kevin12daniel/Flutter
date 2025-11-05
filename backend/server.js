// server.js
// Cargar variables de entorno lo antes posible
require('dotenv').config();
const express = require('express');
const bcrypt = require('bcryptjs');
const cors = require('cors');
const db = require('./db');
const { generarToken, verificarToken } = require('./middleware/auth');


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

    if (!nombre || !correo_electronico || !password || !verificar_password) {
      return res.status(400).json({ message: 'Todos los campos son obligatorios' });
    }

    if (password !== verificar_password) {
      return res.status(400).json({ message: 'Las contraseñas no coinciden' });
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


// 📍 OBTENER TODOS LOS USUARIOS (Ruta protegida)
app.get('/usuarios', verificarToken, (req, res) => {
  db.query('SELECT * FROM usuarios', (err, results) => {
    if (err) {
      console.error('Error al obtener usuarios:', err);
      return res.status(500).json({ message: 'Error al obtener usuarios' });
    }
    // Filtrar las contraseñas antes de enviar
    const usuariosFiltrados = results.map(usuario => {
      const { password, ...usuarioSinPassword } = usuario;
      return usuarioSinPassword;
    });
    res.json(usuariosFiltrados);
  });
});

// 📍 OBTENER USUARIO POR ID
// 📍 LOGIN
app.post('/login', async (req, res) => {
  try {
    const { correo_electronico, password } = req.body;
    
    if (!correo_electronico || !password) {
      return res.status(400).json({ message: 'Todos los campos son obligatorios' });
    }

    const sql = 'SELECT * FROM usuarios WHERE correo_electronico = ?';
    db.query(sql, [correo_electronico], async (err, results) => {
      if (err) {
        return res.status(500).json({ message: 'Error al iniciar sesión' });
      }
      
      if (results.length === 0) {
        return res.status(401).json({ message: 'Credenciales incorrectas' });
      }

      const user = results[0];
      const validPassword = await bcrypt.compare(password, user.password);
      
      if (!validPassword) {
        return res.status(401).json({ message: 'Credenciales incorrectas' });
      }

      res.json({
        id: user.id,
        nombre: user.nombre,
        correo_electronico: user.correo_electronico,
        avatar: user.avatar
      });
    });
  } catch (error) {
    console.error('Error en el servidor:', error);
    res.status(500).json({ message: 'Error interno del servidor' });
  }
});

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

// 📍 ACTUALIZAR USUARIO
app.put('/usuarios/:id', (req, res) => {
  const { id } = req.params;
  const { nombre, correo_electronico, avatar } = req.body;

  const sql = avatar
    ? 'UPDATE usuarios SET nombre = ?, correo_electronico = ?, avatar = ? WHERE id = ?'
    : 'UPDATE usuarios SET nombre = ?, correo_electronico = ? WHERE id = ?';

  const params = avatar ? [nombre, correo_electronico, avatar, id] : [nombre, correo_electronico, id];

  db.query(sql, params, (err) => {
    if (err) return res.status(500).json({ message: 'Error al actualizar usuario' });
    res.json({ message: 'Usuario actualizado correctamente' });
  });
});

// 📍 ELIMINAR USUARIO
app.delete('/usuarios/:id', (req, res) => {
  const { id } = req.params;
  db.query('DELETE FROM usuarios WHERE id = ?', [id], (err) => {
    if (err) return res.status(500).json({ message: 'Error al eliminar usuario' });
    res.json({ message: 'Usuario eliminado correctamente' });
  });
});

// 🚀 Servidor
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Servidor corriendo en http://localhost:${PORT}`));
