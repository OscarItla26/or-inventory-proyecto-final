require('dotenv').config();


const { Builder, By, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const assert = require('assert');
const fs = require('fs');
const path = require('path');

describe('Pruebas automatizadas - Inicio de sesión', function () {
    this.timeout(30000);

    let driver;

    const screenshotDir = path.join(__dirname, '../screenshots');

    before(function () {
        fs.mkdirSync(screenshotDir, { recursive: true });
    });

    beforeEach(async function () {
        const options = new chrome.Options();

        options.setChromeBinaryPath('/usr/bin/chromium');
        options.addArguments('--headless=new');
        options.addArguments('--no-sandbox');
        options.addArguments('--disable-dev-shm-usage');
        options.addArguments('--window-size=1365,900');

        driver = await new Builder()
            .forBrowser('chrome')
            .setChromeOptions(options)
            .build();

        await driver.get('http://localhost:3000');
    });

    afterEach(async function () {
        if (driver) {
            try {
                const testName = this.currentTest.title
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/^-|-$/g, '');

                const screenshot = await driver.takeScreenshot();

                fs.writeFileSync(
                    path.join(screenshotDir, `${testName}.png`),
                    screenshot,
                    'base64'
                );

                console.log(`Captura guardada: ${testName}.png`);
            } finally {
                await driver.quit();
            }
        }
    });

    it('Debe permitir iniciar sesión con credenciales correctas', async function () {
        await driver.findElement(By.id('username')).sendKeys(process.env.ADMIN_USER);
        await driver.findElement(By.id('password')).sendKeys(process.env.ADMIN_PASSWORD);
        await driver.findElement(By.id('loginButton')).click();

        await driver.wait(
            until.elementLocated(By.className('welcome-text')),
            10000
        );

        const dashboard = await driver.findElement(By.className('welcome-text')).getText();

        assert.ok(dashboard.includes('BIENVENIDO'));
    });

    it('Debe rechazar una contraseña incorrecta', async function () {
        await driver.findElement(By.id('username')).sendKeys(process.env.ADMIN_USER);
        await driver.findElement(By.id('password')).sendKeys('Incorrecta123');
        await driver.findElement(By.id('loginButton')).click();

        const message = await driver.wait(
            until.elementLocated(By.id('loginMessage')),
            10000
        );

        await driver.wait(async () => {
            const text = await message.getText();
            return text.length > 0;
        }, 10000);

        assert.ok(
            (await message.getText()).includes('incorrectos')
        );
    });

    it('Debe impedir el envío de campos vacíos', async function () {
        const username = await driver.findElement(By.id('username'));
        const password = await driver.findElement(By.id('password'));

        assert.strictEqual(await username.getAttribute('required'), 'true');
        assert.strictEqual(await password.getAttribute('required'), 'true');

        await driver.findElement(By.id('loginButton')).click();

        const currentUrl = await driver.getCurrentUrl();

        assert.strictEqual(currentUrl, 'http://localhost:3000/');
    });
});
