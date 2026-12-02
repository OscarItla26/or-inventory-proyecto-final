require('dotenv').config();

const express = require('express');
const path = require('path');
const session = require('express-session');
const db = require('./src/config/database');

// Importar rutas
const productRoutes = require('./src/routes/productRoutes');
const categoryRoutes = require('./src/routes/categoryRoutes');
const movementRoutes = require('./src/routes/movementRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Configuración de sesiones
app.use(session({
    secret: process.env.SESSION_SECRET || 'or-inventory-secret-academico',
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: false,
        sameSite: 'lax',
        maxAge: 1000 * 60 * 60
    }
}));

// Middleware de autenticación
function requireAuth(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({
            success: false,
            message: 'Debes iniciar sesión para acceder.'
        });
    }

    next();
}

// Ruta principal: mostrar Login o Dashboard
app.get('/', (req, res) => {
    if (!req.session.user) {
        return res.sendFile(
            path.join(__dirname, 'src/public/login.html')
        );
    }

    res.sendFile(
        path.join(__dirname, 'src/public/index.html')
    );
});

// Proteger el acceso directo al dashboard
app.get('/index.html', requireAuth, (req, res) => {
    res.sendFile(
        path.join(__dirname, 'src/public/index.html')
    );
});

// Archivos estáticos
app.use(express.static(path.join(__dirname, 'src/public'), {
    index: false
}));


// Rutas de autenticación
const authRoutes = require('./src/routes/authRoutes');
app.use('/api/auth', authRoutes);

// Rutas protegidas
app.use('/api/products', requireAuth, productRoutes);
app.use('/api/categories', requireAuth, categoryRoutes);
app.use('/api/movements', requireAuth, movementRoutes);

// Comprobar servidor
app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        message: 'Sistema de Gestión de Inventario funcionando correctamente'
    });
});

// Iniciar servidor
app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor iniciado en http://localhost:${PORT}`);
});
