
const { Builder } = require('selenium-webdriver');

async function main() {
    let driver;

    try {
        driver = await new Builder()
            .forBrowser('chrome')
            .setChromeOptions(
                new (require('selenium-webdriver/chrome').Options)()
                    .addArguments('--headless=new')
                    .addArguments('--no-sandbox')
                    .addArguments('--disable-dev-shm-usage')
                    .setChromeBinaryPath('/usr/bin/chromium')
            )
            .build();

        await driver.get('https://www.google.com');

        console.log('Navegador iniciado correctamente.');
        console.log('Título:', await driver.getTitle());

    } catch (error) {
        console.error('Error al ejecutar Selenium:', error);
        process.exitCode = 1;
    } finally {
        if (driver) {
            await driver.quit();
        }
    }
}

main();
