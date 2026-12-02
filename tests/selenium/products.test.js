require('dotenv').config();

const { Builder, By, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const assert = require('assert');
const fs = require('fs');
const path = require('path');

describe('Pruebas automatizadas - Gestión de productos', function () {
    this.timeout(60000);

    let driver;
    let testCodes = [];

    const screenshotDir = path.join(__dirname, '../screenshots');

    const createTestCode = () => {
        const code = `QA-${Date.now()}-${testCodes.length}`;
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

    const inventoryNav = await driver.findElement(By.id('inventoryNav'));
    await inventoryNav.click();

    const addButton = await driver.findElement(By.id('addProductBtn'));

    await driver.wait(
        until.elementIsVisible(addButton),
        5000
    );
}

    async function createProduct(code, name, price = '1500', quantity = '10') {
    await driver.findElement(By.id('addProductBtn')).click();

    const modal = await driver.wait(
        until.elementLocated(By.id('productModal')),
        5000
    );

    await driver.wait(until.elementIsVisible(modal), 5000);

    const codeInput = await driver.findElement(By.id('productCode'));
    await driver.wait(until.elementIsVisible(codeInput), 5000);

    await codeInput.sendKeys(code);
    await driver.findElement(By.id('productName')).sendKeys(name);
    await driver.findElement(By.id('productPrice')).sendKeys(price);
    await driver.findElement(By.id('productQuantity')).sendKeys(quantity);

    await driver.findElement(By.css('#productForm .save-btn')).click();

    await driver.wait(
        until.elementIsNotVisible(modal),
        10000
    );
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

            const screenshot = await driver.takeScreenshot();

            fs.writeFileSync(
                path.join(screenshotDir, `${testName}.png`),
                screenshot,
                'base64'
            );

            console.log(`Captura guardada: ${testName}.png`);

            // Eliminar los productos creados durante la prueba.
            await driver.executeAsyncScript(
                function (codes, done) {
                    fetch('/api/products')
                        .then(response => response.json())
                        .then(async result => {
                            const products = result.data || [];

                            for (const product of products) {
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

    it('Debe registrar un producto correctamente', async function () {
        const code = createTestCode();

        await createProduct(code, 'Producto Selenium');

        await driver.wait(
            until.elementLocated(productRow(code)),
            10000
        );

        const row = await driver.findElement(productRow(code));

        assert.ok((await row.getText()).includes('Producto Selenium'));
    });

    it('Debe rechazar un código de producto duplicado', async function () {
        const code = createTestCode();

        await createProduct(code, 'Producto Original');

        await driver.wait(
            until.elementLocated(productRow(code)),
            10000
        );

        await driver.findElement(By.id('addProductBtn')).click();

        await driver.findElement(By.id('productCode')).sendKeys(code);
        await driver.findElement(By.id('productName')).sendKeys('Producto Duplicado');
        await driver.findElement(By.id('productPrice')).sendKeys('100');
        await driver.findElement(By.id('productQuantity')).sendKeys('5');

        await driver.findElement(By.css('#productForm .save-btn')).click();

        const message = await driver.wait(
            until.elementLocated(By.id('formMessage')),
            10000
        );

        await driver.wait(async () =>
            (await message.getText()).includes('Ya existe'),
            10000
        );

        assert.ok((await message.getText()).includes('Ya existe'));
    });

    it('Debe permitir registrar un producto con precio y cantidad en cero', async function () {
        const code = createTestCode();

        await createProduct(code, 'Producto Limite', '0', '0');

        await driver.wait(
            until.elementLocated(productRow(code)),
            10000
        );

        const row = await driver.findElement(productRow(code));

        assert.ok((await row.getText()).includes('Producto Limite'));
        assert.ok((await row.getText()).includes('Agotado'));
    });

    it('Debe encontrar un producto mediante el buscador', async function () {
        const code = createTestCode();

        await createProduct(code, 'Producto Busqueda');

        await driver.wait(
            until.elementLocated(productRow(code)),
            10000
        );

        const search = await driver.findElement(By.id('productSearch'));

        await search.sendKeys(code);

        await driver.wait(
            until.elementLocated(productRow(code)),
            5000
        );

        const row = await driver.findElement(productRow(code));

        assert.ok((await row.getText()).includes(code));
    });

    it('Debe mostrar un mensaje cuando no existen resultados de búsqueda', async function () {
        const search = await driver.findElement(By.id('productSearch'));

        await search.sendKeys('CODIGO-INEXISTENTE-SELENIUM');

        const emptyMessage = await driver.wait(
            until.elementLocated(
                By.css('#productsTable .empty-state')
            ),
            5000
        );

        assert.ok(
            (await emptyMessage.getText()).includes('No se encontraron productos')
        );
    });

    it('Debe actualizar los datos de un producto', async function () {
        const code = createTestCode();

        await createProduct(code, 'Producto Antes');

        await driver.wait(
            until.elementLocated(productRow(code)),
            10000
        );

        const row = await driver.findElement(productRow(code));

        await row.findElement(By.css('.edit-btn')).click();

        const nameInput = await driver.findElement(By.id('productName'));

        await nameInput.clear();
        await nameInput.sendKeys('Producto Actualizado');

        await driver.findElement(By.css('#productForm .save-btn')).click();

        await driver.wait(
            until.elementLocated(productRow(code)),
            10000
        );

        await driver.wait(async () => {
            const updatedRow = await driver.findElement(productRow(code));
            return (await updatedRow.getText()).includes('Producto Actualizado');
        }, 10000);

        const updatedRow = await driver.findElement(productRow(code));

        assert.ok((await updatedRow.getText()).includes('Producto Actualizado'));
    });

    it('Debe eliminar un producto cuando se confirma la acción', async function () {
        const code = createTestCode();

        await createProduct(code, 'Producto Para Eliminar');

        await driver.wait(
            until.elementLocated(productRow(code)),
            10000
        );

        const row = await driver.findElement(productRow(code));

        await row.findElement(By.css('.delete-btn')).click();

        await driver.switchTo().alert().accept();

        await driver.wait(
            until.alertIsPresent(),
            5000
        );

        await driver.switchTo().alert().accept();

        await driver.wait(async () => {
            return (await driver.findElements(productRow(code))).length === 0;
        }, 10000);

        assert.strictEqual(
            (await driver.findElements(productRow(code))).length,
            0
        );
    });

    it('Debe conservar el producto cuando se cancela su eliminación', async function () {
        const code = createTestCode();

        await createProduct(code, 'Producto Conservado');

        await driver.wait(
            until.elementLocated(productRow(code)),
            10000
        );

        const row = await driver.findElement(productRow(code));

        await row.findElement(By.css('.delete-btn')).click();

        await driver.switchTo().alert().dismiss();

        await driver.wait(
            until.elementLocated(productRow(code)),
            5000
        );

        assert.ok(
            (await driver.findElement(productRow(code))).isDisplayed()
        );
    });
});
