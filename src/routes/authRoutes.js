
const express = require('express');
const bcrypt = require('bcryptjs');

const router = express.Router();

// Credenciales académicas de demostración
const ADMIN_USER = process.env.ADMIN_USER || 'Oscar';
const ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH;

// Iniciar sesión
router.post('/login', async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({
            success: false,
            message: 'Debes completar todos los campos.'
        });
    }

    const validUsername = username === ADMIN_USER;
    const validPassword = await bcrypt.compare(
        password,
        ADMIN_PASSWORD_HASH
    );

    if (!validUsername || !validPassword) {
        return res.status(401).json({
            success: false,
            message: 'Usuario o contraseña incorrectos.'
        });
    }

    req.session.user = {
        username: ADMIN_USER,
        role: 'admin'
    };

    res.json({
        success: true,
        message: 'Inicio de sesión exitoso.',
        user: req.session.user
    });
});

// Consultar sesión activa
router.get('/session', (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({
            success: false,
            message: 'No hay una sesión activa.'
        });
    }

    res.json({
        success: true,
        user: req.session.user
    });
});

// Cerrar sesión
router.post('/logout', (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            return res.status(500).json({
                success: false,
                message: 'No se pudo cerrar la sesión.'
            });
        }

        res.clearCookie('connect.sid');

        res.json({
            success: true,
            message: 'Sesión cerrada correctamente.'
        });
    });
});

module.exports = router;
