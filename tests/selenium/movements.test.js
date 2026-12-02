require('dotenv').config();

const { Builder, By, until, Select } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const assert = require('assert');
const fs = require('fs');
const path = require('path');

describe('Pruebas automatizadas - Gestión de movimientos', function () {
    this.timeout(60000);

    let driver;
    let testCodes = [];

    const screenshotDir = path.join(__dirname, '../screenshots');

    const createTestCode = () => {
        const code = `MOV-QA-${Date.now()}-${testCodes.length}`;
        testCodes.push(code);
        return code;
    };

    const productRow = (code) =>
        By.xpath(`//tr[td[normalize-space()="${code}"]]`);

    async function login() {
        await driver.findElement(By.id('username')).sendKeys(process.env.ADMIN_USER);
        await driver.findElement(By.id('password')).sendKeys(process.env.ADMIN_PASSWORD);
        await driver.findElement(By.id('loginButton')).click();

        await driver.wait(
            until.elementLocated(By.id('productsTable')),
            10000
        );

        await driver.findElement(By.id('inventoryNav')).click();

        await driver.wait(
            until.elementIsVisible(
                await driver.findElement(By.id('addProductBtn'))
            ),
            5000
        );
    }

    async function createProduct(code, quantity = '10') {
        await driver.findElement(By.id('addProductBtn')).click();

        const modal = await driver.findElement(By.id('productModal'));
        await driver.wait(until.elementIsVisible(modal), 5000);

        await driver.findElement(By.id('productCode')).sendKeys(code);
        await driver.findElement(By.id('productName')).sendKeys('Producto de prueba movimientos');
        await driver.findElement(By.id('productPrice')).sendKeys('100');
        await driver.findElement(By.id('productQuantity')).sendKeys(quantity);

        await driver.findElement(By.css('#productForm .save-btn')).click();

        await driver.wait(
            until.elementIsNotVisible(modal),
            10000
        );

        await driver.wait(
            until.elementLocated(productRow(code)),
            10000
        );
    }

    async function openMovements() {
        await driver.findElement(By.id('movementsNav')).click();

        await driver.wait(
            until.elementIsVisible(
                await driver.findElement(By.id('addMovementBtn'))
            ),
            5000
        );
    }

    async function openMovementForm(code, type, quantity, reason) {
        await driver.findElement(By.id('addMovementBtn')).click();

        const modal = await driver.findElement(By.id('movementModal'));
        await driver.wait(until.elementIsVisible(modal), 5000);

        const productSelect = await driver.findElement(By.id('movementProduct'));
        await driver.wait(async () => {
            const options = await productSelect.findElements(By.css('option'));
            return options.length > 1;
        }, 5000);

        const options = await productSelect.findElements(By.css('option'));
        let productValue = null;

        for (const option of options) {
            const value = await option.getAttribute('value');
            const text = await option.getText();

            if (value && text.includes(code)) {
                productValue = value;
                break;
            }
        }

        assert.ok(productValue, `No se encontró el producto ${code}`);

        await new Select(productSelect).selectByValue(productValue);
        await new Select(
            await driver.findElement(By.id('movementType'))
        ).selectByValue(type);

        const quantityInput = await driver.findElement(By.id('movementQuantity'));
        await quantityInput.sendKeys(quantity);

        await driver.findElement(By.id('movementReason')).sendKeys(reason);

        await driver.findElement(
            By.css('#movementForm button[type="submit"]')
        ).click();
    }

    async function getProductStock(code) {
        const modal = await driver.findElement(By.id('movementModal'));

        if (await modal.isDisplayed()) {
            await driver.findElement(By.id('closeMovementModalBtn')).click();
            await driver.wait(until.elementIsNotVisible(modal), 5000);
        }

        await driver.findElement(By.id('inventoryNav')).click();

        const row = await driver.wait(
            until.elementLocated(productRow(code)),
            10000
        );

        const cells = await row.findElements(By.css('td'));
        return Number(await cells[4].getText());
    }

    before(function () {
        fs.mkdirSync(screenshotDir, { recursive: true });
    });

    beforeEach(async function () {
        testCodes = [];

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
        await login();
    });

    afterEach(async function () {
        if (!driver) return;

        try {
            const testName = this.currentTest.title
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '');

            fs.writeFileSync(
                path.join(screenshotDir, `${testName}.png`),
                await driver.takeScreenshot(),
                'base64'
            );

            await driver.executeAsyncScript(
                function (codes, done) {
                    fetch('/api/products')
                        .then(response => response.json())
                        .then(async result => {
                            for (const product of (result.data || [])) {
                                if (codes.includes(product.code)) {
                                    await fetch(`/api/products/${product.id}`, {
                                        method: 'DELETE'
                                    });
                                }
                            }
                            done();
                        })
                        .catch(() => done());
                },
                testCodes
            );
        } finally {
            await driver.quit();
        }
    });

    it('Debe registrar una entrada y aumentar el stock', async function () {
        const code = createTestCode();
        await createProduct(code, '10');
        await openMovements();

        await openMovementForm(code, 'entrada', '5', 'Reposición de inventario');

        const message = await driver.findElement(By.id('movementFormMessage'));

        await driver.wait(
            async () => (await message.getText()).includes('Entrada registrada'),
            10000
        );

        const stock = await getProductStock(code);
        assert.strictEqual(stock, 15);
    });

    it('Debe registrar una salida y disminuir el stock', async function () {
        const code = createTestCode();
        await createProduct(code, '10');
        await openMovements();

        await openMovementForm(code, 'salida', '3', 'Venta de producto');

        const message = await driver.findElement(By.id('movementFormMessage'));

        await driver.wait(
            async () => (await message.getText()).includes('Salida registrada'),
            10000
        );

        const stock = await getProductStock(code);
        assert.strictEqual(stock, 7);
    });

    it('Debe rechazar una salida superior al stock disponible', async function () {
        const code = createTestCode();
        await createProduct(code, '5');
        await openMovements();

        await openMovementForm(code, 'salida', '10', 'Prueba de stock insuficiente');

        const message = await driver.findElement(By.id('movementFormMessage'));

        await driver.wait(
            async () => (await message.getText()).includes('No hay suficiente stock'),
            10000
        );

        assert.ok((await message.getText()).includes('No hay suficiente stock'));

        const stock = await getProductStock(code);
        assert.strictEqual(stock, 5);
    });

    it('Debe impedir registrar una cantidad igual a cero', async function () {
        const code = createTestCode();
        await createProduct(code, '10');
        await openMovements();

        await driver.findElement(By.id('addMovementBtn')).click();

        const modal = await driver.findElement(By.id('movementModal'));
        await driver.wait(until.elementIsVisible(modal), 5000);

        const productSelect = await driver.findElement(By.id('movementProduct'));
        await driver.wait(async () => {
            return (await productSelect.findElements(By.css('option'))).length > 1;
        }, 5000);

        const options = await productSelect.findElements(By.css('option'));
        let productValue = null;

        for (const option of options) {
            const value = await option.getAttribute('value');
            if (value && (await option.getText()).includes(code)) {
                productValue = value;
                break;
            }
        }

        assert.ok(productValue, `No se encontró el producto ${code}`);
        await new Select(productSelect).selectByValue(productValue);
        await new Select(
            await driver.findElement(By.id('movementType'))
        ).selectByValue('entrada');

        const quantityInput = await driver.findElement(By.id('movementQuantity'));
        await quantityInput.sendKeys('0');

        assert.strictEqual(await quantityInput.getAttribute('min'), '1');
        assert.strictEqual(await quantityInput.getAttribute('value'), '0');
        const isValid = await driver.executeScript(
            'return arguments[0].checkValidity();',
            await driver.findElement(By.id('movementForm'))
        );

        const rangeUnderflow = await driver.executeScript(
            'return arguments[0].validity.rangeUnderflow;',
            quantityInput
        );

        assert.strictEqual(isValid, false);
        assert.strictEqual(rangeUnderflow, true);
        assert.strictEqual(await quantityInput.getAttribute('required'), 'true');
    });

    it('Debe impedir registrar una cantidad decimal', async function () {
        const code = createTestCode();
        await createProduct(code, '10');
        await openMovements();

        await driver.findElement(By.id('addMovementBtn')).click();

        const modal = await driver.findElement(By.id('movementModal'));
        await driver.wait(until.elementIsVisible(modal), 5000);

        const productSelect = await driver.findElement(By.id('movementProduct'));
        await driver.wait(async () => {
            return (await productSelect.findElements(By.css('option'))).length > 1;
        }, 5000);

        const options = await productSelect.findElements(By.css('option'));
        let productValue = null;

        for (const option of options) {
            const value = await option.getAttribute('value');
            if (value && (await option.getText()).includes(code)) {
                productValue = value;
                break;
            }
        }

        assert.ok(productValue, `No se encontró el producto ${code}`);
        await new Select(productSelect).selectByValue(productValue);
        await new Select(
            await driver.findElement(By.id('movementType'))
        ).selectByValue('entrada');

        const quantityInput = await driver.findElement(By.id('movementQuantity'));
        await quantityInput.sendKeys('1.5');

        const isValid = await driver.executeScript(
            'return arguments[0].checkValidity();',
            await driver.findElement(By.id('movementForm'))
        );

        const stepMismatch = await driver.executeScript(
            'return arguments[0].validity.stepMismatch;',
            quantityInput
        );

        assert.strictEqual(isValid, false);
        assert.strictEqual(stepMismatch, true);
        assert.strictEqual(await quantityInput.getAttribute('step'), '1');
        assert.strictEqual(await quantityInput.getAttribute('required'), 'true');
    });
});
