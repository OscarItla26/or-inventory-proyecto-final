
const loginForm = document.getElementById('loginForm');
const loginMessage = document.getElementById('loginMessage');
const loginButton = document.getElementById('loginButton');

loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;

    loginButton.disabled = true;
    loginButton.textContent = 'Verificando...';
    loginMessage.textContent = '';

    try {
        const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ username, password })
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
            loginMessage.textContent = result.message || 'No se pudo iniciar sesión.';
            loginMessage.style.color = '#dc2626';
            return;
        }

        window.location.href = '/';

    } catch (error) {
        console.error('Error al iniciar sesión:', error);
        loginMessage.textContent = 'Error de conexión con el servidor.';
        loginMessage.style.color = '#dc2626';
    } finally {
        loginButton.disabled = false;
        loginButton.textContent = 'Iniciar sesión';
    }
});
