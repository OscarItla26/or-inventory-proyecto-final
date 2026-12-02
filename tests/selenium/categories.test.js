require('dotenv').config();

const { Builder, By, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const assert = require('assert');
const fs = require('fs');
const path = require('path');

describe('Pruebas automatizadas - Gestión de categorías', function () {
    this.timeout(60000);

    let driver;
    let testCategories = [];

    const screenshotDir = path.join(__dirname, '../screenshots');

    const createCategoryName = () => {
        const name = `Categoria QA ${Date.now()} ${testCategories.length}`;
        testCategories.push(name);
        return name;
    };

    const categoryRow = (name) =>
        By.xpath(`//tr[td[normalize-space()="${name}"]]`);

    async function login() {
        await driver.findElement(By.id('username')).sendKeys(process.env.ADMIN_USER);
        await driver.findElement(By.id('password')).sendKeys(process.env.ADMIN_PASSWORD);
        await driver.findElement(By.id('loginButton')).click();

        await driver.wait(
            until.elementLocated(By.id('productsTable')),
            10000
        );

        await driver.findElement(By.id('categoriesNav')).click();

        await driver.wait(
            until.elementIsVisible(
                await driver.findElement(By.id('addCategoryBtn'))
            ),
            5000
        );
    }

    async function createCategory(name, description = 'Categoria creada por Selenium') {
        await driver.findElement(By.id('addCategoryBtn')).click();

        const modal = await driver.findElement(By.id('categoryModal'));
        await driver.wait(until.elementIsVisible(modal), 5000);

        await driver.findElement(By.id('categoryName')).sendKeys(name);
        await driver.findElement(By.id('categoryDescription')).sendKeys(description);
        await driver.findElement(By.id('saveCategoryBtn')).click();

        await driver.wait(
            until.elementIsNotVisible(modal),
            10000
        );
    }

    before(function () {
        fs.mkdirSync(screenshotDir, { recursive: true });
    });

    beforeEach(async function () {
        testCategories = [];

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

            // Limpiar las categorías creadas por esta prueba.
            await driver.executeAsyncScript(
                function (names, done) {
                    fetch('/api/categories')
                        .then(response => response.json())
                        .then(async result => {
                            for (const category of (result.data || [])) {
                                if (names.includes(category.name)) {
                                    await fetch(`/api/categories/${category.id}`, {
                                        method: 'DELETE'
                                    });
                                }
                            }
                            done();
                        })
                        .catch(() => done());
                },
                testCategories
            );
        } finally {
            await driver.quit();
        }
    });

    it('Debe registrar una categoría correctamente', async function () {
        const name = createCategoryName();

        await createCategory(name);

        await driver.wait(
            until.elementLocated(categoryRow(name)),
            10000
        );

        assert.ok(
            (await driver.findElement(categoryRow(name)).getText()).includes(name)
        );
    });

    it('Debe rechazar una categoría con nombre duplicado', async function () {
        const name = createCategoryName();

        await createCategory(name);

        await driver.findElement(By.id('addCategoryBtn')).click();
        await driver.findElement(By.id('categoryName')).sendKeys(name);
        await driver.findElement(By.id('saveCategoryBtn')).click();

        const message = await driver.findElement(By.id('categoryFormMessage'));

        await driver.wait(
            async () => (await message.getText()).includes('Ya existe'),
            10000
        );

        assert.ok((await message.getText()).includes('Ya existe'));
    });

    it('Debe impedir registrar una categoría con nombre vacío', async function () {
        await driver.findElement(By.id('addCategoryBtn')).click();

        const input = await driver.findElement(By.id('categoryName'));
        await driver.findElement(By.id('saveCategoryBtn')).click();

        assert.strictEqual(await input.getAttribute('required'), 'true');
        assert.strictEqual(await input.getAttribute('value'), '');
    });

    it('Debe actualizar una categoría correctamente', async function () {
        const originalName = createCategoryName();
        const updatedName = `${originalName} Actualizada`;

        await createCategory(originalName);

        const row = await driver.findElement(categoryRow(originalName));
        await row.findElement(By.css('.edit-category-btn')).click();

        const input = await driver.findElement(By.id('categoryName'));
        await input.clear();
        await input.sendKeys(updatedName);

        await driver.findElement(By.id('saveCategoryBtn')).click();

        await driver.wait(
            until.elementLocated(categoryRow(updatedName)),
            10000
        );

        testCategories.push(updatedName);

        assert.ok(
            (await driver.findElement(categoryRow(updatedName)).getText()).includes(updatedName)
        );
    });

    it('Debe eliminar una categoría cuando se confirma la acción', async function () {
        const name = createCategoryName();

        await createCategory(name);

        await driver.wait(
            until.elementLocated(categoryRow(name)),
            10000
        );

        driver.executeScript = driver.executeScript.bind(driver);

        driver.onConfirm = true;
        await driver.executeScript(() => {
            window.confirm = () => true;
        });

        await driver.findElement(categoryRow(name))
            .findElement(By.css('.delete-category-btn'))
            .click();

        await driver.wait(
            until.elementLocated(By.css('#categoriesTable .empty-state')),
            10000
        ).catch(async () => {
            await driver.wait(async () => {
                const rows = await driver.findElements(categoryRow(name));
                return rows.length === 0;
            }, 10000);
        });

        assert.strictEqual(
            (await driver.findElements(categoryRow(name))).length,
            0
        );
    });
});
